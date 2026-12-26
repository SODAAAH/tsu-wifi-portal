'use strict';

const session = require('express-session');

/**
 * Minimal persistent session store backed by Node 24 built-in node:sqlite.
 * Suitable for local development and single-node deployments.
 * Multi-node production deployments should replace this with an approved Redis/PostgreSQL store.
 */
class SqliteSessionStore extends session.Store {
  constructor(db, options = {}) {
    super();
    this.db = db;
    this.defaultTtlMs = options.ttlMs || 30 * 60 * 1000;
    this.cleanupTimer = setInterval(() => this.pruneExpired(), options.cleanupIntervalMs || 15 * 60 * 1000);
    if (typeof this.cleanupTimer.unref === 'function') {
      this.cleanupTimer.unref();
    }
  }

  pruneExpired() {
    try {
      this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
    } catch {
      // Non-fatal background cleanup failure
    }
  }

  getExpiry(sess) {
    if (sess && sess.cookie && sess.cookie.expires) {
      const parsed = new Date(sess.cookie.expires).getTime();
      if (Number.isFinite(parsed)) return parsed;
    }
    return Date.now() + this.defaultTtlMs;
  }

  get(sid, callback) {
    try {
      const row = this.db.prepare('SELECT sess, expires_at FROM sessions WHERE sid = ?').get(sid);
      if (!row) return callback(null, null);
      if (row.expires_at <= Date.now()) {
        this.destroy(sid, () => callback(null, null));
        return;
      }
      return callback(null, JSON.parse(row.sess));
    } catch (err) {
      return callback(err);
    }
  }

  set(sid, sess, callback) {
    try {
      const expiresAt = this.getExpiry(sess);
      this.db.prepare(
        `INSERT INTO sessions (sid, sess, expires_at)
         VALUES (?, ?, ?)
         ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expires_at = excluded.expires_at`
      ).run(sid, JSON.stringify(sess), expiresAt);
      if (callback) callback(null);
    } catch (err) {
      if (callback) callback(err);
    }
  }

  touch(sid, sess, callback) {
    try {
      const expiresAt = this.getExpiry(sess);
      this.db.prepare('UPDATE sessions SET expires_at = ? WHERE sid = ?').run(expiresAt, sid);
      if (callback) callback(null);
    } catch (err) {
      if (callback) callback(err);
    }
  }

  destroy(sid, callback) {
    try {
      this.db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
      if (callback) callback(null);
    } catch (err) {
      if (callback) callback(err);
    }
  }

  close() {
    clearInterval(this.cleanupTimer);
  }
}

module.exports = { SqliteSessionStore };
