'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const logger = require('../utils/logger');

let dbInstance = null;

const MIGRATIONS = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        sid TEXT PRIMARY KEY,
        sess TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

      CREATE TABLE IF NOT EXISTS csm_sequences (
        year INTEGER PRIMARY KEY,
        last_value INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS csm_submissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        control_no TEXT NOT NULL UNIQUE,
        control_year INTEGER NOT NULL,
        client_type TEXT NOT NULL,
        college TEXT,
        client_type_other TEXT,
        age INTEGER NOT NULL,
        sex TEXT NOT NULL,
        visit_date TEXT NOT NULL,
        office_visited TEXT NOT NULL,
        service_availed TEXT NOT NULL,
        cc1 TEXT NOT NULL,
        cc2 TEXT,
        cc3 TEXT,
        sqd0 TEXT NOT NULL,
        sqd1 TEXT NOT NULL,
        sqd2 TEXT NOT NULL,
        sqd3 TEXT NOT NULL,
        sqd4 TEXT NOT NULL,
        sqd5 TEXT NOT NULL,
        sqd6 TEXT NOT NULL,
        sqd7 TEXT NOT NULL,
        sqd8 TEXT NOT NULL,
        suggestions TEXT,
        email TEXT,
        identity_ref TEXT,
        client_ip_hash TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_csm_created_at ON csm_submissions(created_at);

      CREATE TABLE IF NOT EXISTS audit_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_type TEXT NOT NULL,
        outcome TEXT NOT NULL,
        summary TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `
  },
  {
    version: 2,
    name: 'semester_csm_completions',
    sql: `
      CREATE TABLE IF NOT EXISTS csm_completions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        semester_id TEXT NOT NULL,
        submission_id INTEGER NOT NULL REFERENCES csm_submissions(id) ON DELETE RESTRICT,
        control_no TEXT NOT NULL,
        completed_at TEXT NOT NULL,
        UNIQUE(user_id, semester_id)
      );
      CREATE INDEX IF NOT EXISTS idx_csm_completions_user_sem
        ON csm_completions(user_id, semester_id);
    `
  }
];

function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set(
    db.prepare('SELECT version FROM schema_migrations').all().map((row) => row.version)
  );

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(migration.sql);
      db.prepare(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
      ).run(migration.version, migration.name, new Date().toISOString());
      db.exec('COMMIT;');
      logger.info('database_migration_applied', { version: migration.version, name: migration.name });
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }

  return db;
}

function getDatabase(dbPath) {
  if (!dbInstance) {
    dbInstance = openDatabase(dbPath);
  }
  return dbInstance;
}

function closeDatabase() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = {
  openDatabase,
  getDatabase,
  closeDatabase
};
