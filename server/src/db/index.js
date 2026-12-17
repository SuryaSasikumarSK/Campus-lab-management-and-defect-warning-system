/**
 * Tiny database adapter so the same SQL (using ? placeholders) runs on
 * MySQL (default) and SQLite (zero-setup demo mode).
 *
 *   db.all(sql, params)  -> rows[]
 *   db.get(sql, params)  -> row | null
 *   db.run(sql, params)  -> { insertId, changes }
 *   db.tx(async t => {}) -> runs t.all/get/run inside one transaction
 *   t.forUpdate          -> ' FOR UPDATE' on MySQL, '' on SQLite
 */
const fs = require('fs');
const path = require('path');
const config = require('../config');

const TABLES = ['timetable_entries', 'maintenance_records', 'notifications', 'defects', 'bookings', 'equipment', 'laboratories', 'users'];

const clean = (params = []) => params.map((p) => (p === undefined ? null : p));
const splitSql = (sql) =>
  sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);

/**
 * Existing (pre-upgrade) students, faculty and lab staff have no Roll Number / Faculty ID / Staff ID yet.
 * Their current username becomes their ID so nobody is locked out; the administrator can change it
 * from User Management afterwards. Admins sign in with e-mail / username and need no ID.
 */
async function backfillUserCodes(d) {
  await d.run("UPDATE users SET user_code = UPPER(username) WHERE user_code IS NULL AND role <> 'admin'");
}

/* ------------------------------ MySQL ------------------------------ */
class MysqlDb {
  constructor() {
    this.client = 'mysql';
    this.forUpdate = ' FOR UPDATE';
  }

  async init() {
    const mysql = require('mysql2/promise');
    const { host, port, user, password, database } = config.mysql;
    try {
      const boot = await mysql.createConnection({ host, port, user, password });
      await boot.query(
        `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
      await boot.end();
    } catch (err) {
      err.message =
        `Could not connect to MySQL at ${host}:${port} as "${user}" (${err.code || err.message}). ` +
        'Check DB_HOST / DB_USER / DB_PASSWORD in server/.env, or set DB_CLIENT=sqlite for the zero-setup demo mode.';
      throw err;
    }
    this.pool = mysql.createPool({
      host, port, user, password, database,
      waitForConnections: true,
      connectionLimit: 10,
      dateStrings: true,
    });
    const schema = fs.readFileSync(path.join(__dirname, 'schema.mysql.sql'), 'utf8');
    for (const stmt of splitSql(schema)) await this.pool.query(stmt);
    await this.migrate();
  }

  /** Upgrades an existing database in place (safe to run on every start). */
  async migrate() {
    const col = await this.get(
      `SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'user_code'`
    );
    if (!col.n) await this.run('ALTER TABLE users ADD COLUMN user_code VARCHAR(30) NULL AFTER username');
    await backfillUserCodes(this);
    const idx = await this.get(
      `SELECT COUNT(*) AS n FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'users' AND index_name = 'uq_users_role_code'`
    );
    if (!idx.n) await this.run('CREATE UNIQUE INDEX uq_users_role_code ON users (role, user_code)');
  }

  async all(sql, params) {
    const [rows] = await this.pool.query(sql, clean(params));
    return rows;
  }
  async get(sql, params) {
    return (await this.all(sql, params))[0] || null;
  }
  async run(sql, params) {
    const [res] = await this.pool.query(sql, clean(params));
    return { insertId: res.insertId, changes: res.affectedRows };
  }

  async tx(fn) {
    const conn = await this.pool.getConnection();
    const t = {
      forUpdate: this.forUpdate,
      all: async (sql, p) => (await conn.query(sql, clean(p)))[0],
      get: async (sql, p) => (await conn.query(sql, clean(p)))[0][0] || null,
      run: async (sql, p) => {
        const [res] = await conn.query(sql, clean(p));
        return { insertId: res.insertId, changes: res.affectedRows };
      },
    };
    try {
      await conn.beginTransaction();
      const result = await fn(t);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async dropAll() {
    await this.pool.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const t of TABLES) await this.pool.query(`DROP TABLE IF EXISTS ${t}`);
    await this.pool.query('SET FOREIGN_KEY_CHECKS = 1');
    const schema = fs.readFileSync(path.join(__dirname, 'schema.mysql.sql'), 'utf8');
    for (const stmt of splitSql(schema)) await this.pool.query(stmt);
    await this.migrate();
  }
}

/* ------------------------------ SQLite ------------------------------ */
class SqliteDb {
  constructor() {
    this.client = 'sqlite';
    this.forUpdate = '';
    this._last = Promise.resolve();
  }

  async init() {
    let DatabaseSync;
    try {
      ({ DatabaseSync } = require('node:sqlite'));
    } catch {
      throw new Error('SQLite mode needs Node.js 22.5 or newer. Use MySQL (DB_CLIENT=mysql) or upgrade Node.');
    }
    fs.mkdirSync(path.dirname(config.sqliteFile), { recursive: true });
    this.db = new DatabaseSync(config.sqliteFile);
    this.db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    this.db.exec(fs.readFileSync(path.join(__dirname, 'schema.sqlite.sql'), 'utf8'));
    await this.migrate();
  }

  /** Upgrades an existing database in place (safe to run on every start). */
  async migrate() {
    const cols = this._all('PRAGMA table_info(users)');
    if (!cols.some((c) => c.name === 'user_code')) this.db.exec('ALTER TABLE users ADD COLUMN user_code TEXT NULL');
    await backfillUserCodes(this);
    this.db.exec('CREATE UNIQUE INDEX IF NOT EXISTS uq_users_role_code ON users (role, user_code)');
  }

  // One connection, so statements are serialised to keep transactions isolated.
  _lock() {
    const prev = this._last;
    let release;
    const gate = new Promise((r) => (release = r));
    this._last = gate;
    return prev.then(() => release);
  }

  _all(sql, p) { return this.db.prepare(sql).all(...clean(p)).map((r) => ({ ...r })); }
  _get(sql, p) {
    const r = this.db.prepare(sql).get(...clean(p));
    return r ? { ...r } : null;
  }
  _run(sql, p) {
    const r = this.db.prepare(sql).run(...clean(p));
    return { insertId: Number(r.lastInsertRowid), changes: Number(r.changes) };
  }

  async _locked(fn) {
    const release = await this._lock();
    try { return fn(); } finally { release(); }
  }
  all(sql, p) { return this._locked(() => this._all(sql, p)); }
  get(sql, p) { return this._locked(() => this._get(sql, p)); }
  run(sql, p) { return this._locked(() => this._run(sql, p)); }

  async tx(fn) {
    const release = await this._lock();
    const t = {
      forUpdate: '',
      all: async (s, p) => this._all(s, p),
      get: async (s, p) => this._get(s, p),
      run: async (s, p) => this._run(s, p),
    };
    try {
      this.db.exec('BEGIN');
      const result = await fn(t);
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      try { this.db.exec('ROLLBACK'); } catch { /* already rolled back */ }
      throw err;
    } finally {
      release();
    }
  }

  async dropAll() {
    this.db.exec('PRAGMA foreign_keys = OFF');
    for (const t of TABLES) this.db.exec(`DROP TABLE IF EXISTS ${t}`);
    this.db.exec('PRAGMA foreign_keys = ON');
    this.db.exec(fs.readFileSync(path.join(__dirname, 'schema.sqlite.sql'), 'utf8'));
    await this.migrate();
  }
}

const db = config.dbClient === 'sqlite' ? new SqliteDb() : new MysqlDb();
module.exports = db;
