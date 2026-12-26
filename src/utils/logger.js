'use strict';

const REDACTED_KEYS = /(password|passwd|pwd|secret|token|authorization|cookie|sid|sessionid|assertion|credential|email|idtoken|accesstoken|refreshtoken|voucher|chap|challenge|linkloginonly|loginurl)/i;

function sanitize(value, depth = 0) {
  if (depth > 4) return '[depth-limit]';
  if (value === null || value === undefined) return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      code: value.code
    };
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => sanitize(item, depth + 1));

  const out = {};
  for (const [key, val] of Object.entries(value)) {
    out[key] = REDACTED_KEYS.test(key) ? '[redacted]' : sanitize(val, depth + 1);
  }
  return out;
}

function emit(level, message, meta) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: message
  };
  if (meta !== undefined) {
    entry.meta = sanitize(meta);
  }
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

const logger = Object.freeze({
  info: (msg, meta) => emit('info', msg, meta),
  warn: (msg, meta) => emit('warn', msg, meta),
  error: (msg, meta) => emit('error', msg, meta)
});

module.exports = logger;
