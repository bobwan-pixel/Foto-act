const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const dataDir = path.join(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, 'juarez.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS users (
  discord_user_id TEXT PRIMARY KEY, ucp TEXT, ic_name TEXT,
  approved_role_granted_at TEXT, approved_by TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS ic_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, ucp TEXT NOT NULL,
  ic_name TEXT NOT NULL, result TEXT NOT NULL, reason TEXT, checked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  override_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_ic_checks_user ON ic_checks(user_id, id DESC);
CREATE TABLE IF NOT EXISTS stats_sessions (
  session_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, thread_id TEXT NOT NULL,
  screenshot_message_id TEXT, parsed_data_json TEXT NOT NULL, status TEXT NOT NULL,
  warning_count INTEGER NOT NULL DEFAULT 0, warning_cursor INTEGER NOT NULL DEFAULT 1,
  table_message_id TEXT, result_message_id TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, published_at TEXT, closed_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_active_user_session
ON stats_sessions(user_id) WHERE status NOT IN ('PUBLISHED','CLOSED');
CREATE TABLE IF NOT EXISTS warning_details (
  session_id TEXT NOT NULL, warning_number INTEGER NOT NULL, warning_type TEXT,
  action_taken TEXT, completed_at TEXT,
  PRIMARY KEY(session_id, warning_number),
  FOREIGN KEY(session_id) REFERENCES stats_sessions(session_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT NOT NULL, action TEXT NOT NULL,
  target_id TEXT, details_json TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

const getSetting = db.prepare('SELECT value FROM settings WHERE key = ?');
const setSetting = db.prepare(`INSERT INTO settings(key,value,updated_at) VALUES(?,?,CURRENT_TIMESTAMP)
ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=CURRENT_TIMESTAMP`);

function setting(key, fallback = null) {
  return getSetting.get(key)?.value ?? fallback;
}
function saveSetting(key, value) { setSetting.run(key, String(value)); }
function audit(actorId, action, targetId = null, details = {}) {
  db.prepare('INSERT INTO audit_logs(actor_id,action,target_id,details_json) VALUES(?,?,?,?)')
    .run(actorId, action, targetId, JSON.stringify(details));
}
function getSession(id) { return db.prepare('SELECT * FROM stats_sessions WHERE session_id=?').get(id); }
function updateSession(id, patch) {
  const allowed = ['parsed_data_json','status','warning_cursor','table_message_id','result_message_id','published_at','closed_at','updated_at'];
  const entries = Object.entries(patch).filter(([key]) => allowed.includes(key));
  if (!entries.length) return;
  const sql = entries.map(([key]) => `${key}=?`).join(',');
  db.prepare(`UPDATE stats_sessions SET ${sql}, updated_at=CURRENT_TIMESTAMP WHERE session_id=?`)
    .run(...entries.map(([,value]) => value), id);
}
module.exports = { db, setting, saveSetting, audit, getSession, updateSession };