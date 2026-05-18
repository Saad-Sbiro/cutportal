const initSqlJs = require('sql.js');
const bcrypt = require('bcrypt');
const path = require('path');
const fs = require('fs');

let db = null;

async function initDB() {
    const SQL = await initSqlJs();
    const dbPath = path.join(__dirname, '..', 'data', 'cloud.db');

    if (fs.existsSync(dbPath)) {
        const buffer = fs.readFileSync(dbPath);
        db = new SQL.Database(buffer);
    } else {
        db = new SQL.Database();
    }

    db.run(`
        CREATE TABLE IF NOT EXISTS admin (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            username   TEXT    NOT NULL UNIQUE,
            password   TEXT    NOT NULL
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS folders (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            name        TEXT    NOT NULL,
            parent_id   INTEGER REFERENCES folders(id) ON DELETE CASCADE,
            created_at  TEXT    DEFAULT (datetime('now'))
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS files (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            original_name   TEXT    NOT NULL,
            stored_name     TEXT    NOT NULL,
            mime_type       TEXT,
            size            INTEGER,
            folder_id       INTEGER REFERENCES folders(id) ON DELETE SET NULL,
            access_level    TEXT    NOT NULL DEFAULT 'public',
            password_hash   TEXT,
            invite_token    TEXT    UNIQUE,
            description     TEXT    DEFAULT '',
            expiry_at       TEXT,
            max_downloads   INTEGER DEFAULT 0,
            download_count  INTEGER DEFAULT 0,
            created_at      TEXT    DEFAULT (datetime('now')),
            updated_at      TEXT    DEFAULT (datetime('now'))
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS downloads (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            file_id     INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
            ip          TEXT,
            user_agent  TEXT,
            created_at  TEXT DEFAULT (datetime('now'))
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS settings (
            key   TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS projects (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            title        TEXT    NOT NULL DEFAULT 'Untitled',
            canvas_data  TEXT,
            adjustments  TEXT,
            share_token  TEXT    UNIQUE,
            share_mode   TEXT    DEFAULT 'viewer',
            created_at   TEXT    DEFAULT (datetime('now')),
            updated_at   TEXT    DEFAULT (datetime('now'))
        )
    `);

    // Seed default settings
    const settingsExist = db.exec('SELECT key FROM settings LIMIT 1');
    if (settingsExist.length === 0) {
        db.run("INSERT INTO settings (key, value) VALUES ('site_name', 'sbiroX Cloud')");
        db.run("INSERT INTO settings (key, value) VALUES ('tagline', 'Private file vault by sbiroX')");
        db.run("INSERT INTO settings (key, value) VALUES ('accent_color', 'hsl(252, 60%, 58%)')");
        db.run("INSERT INTO settings (key, value) VALUES ('dark_mode', 'false')");
        console.log('  ✓ Default settings created');
    }

    // Migrate: add new columns to existing files table if missing
    try { db.run('SELECT expiry_at FROM files LIMIT 1'); } catch {
        try { db.run('ALTER TABLE files ADD COLUMN expiry_at TEXT'); } catch {}
    }
    try { db.run('SELECT max_downloads FROM files LIMIT 1'); } catch {
        try { db.run('ALTER TABLE files ADD COLUMN max_downloads INTEGER DEFAULT 0'); } catch {}
    }
    try { db.run('SELECT download_count FROM files LIMIT 1'); } catch {
        try { db.run('ALTER TABLE files ADD COLUMN download_count INTEGER DEFAULT 0'); } catch {}
    }

    // Seed admin user
    const result = db.exec('SELECT id FROM admin LIMIT 1');
    if (result.length === 0) {
        const username = process.env.ADMIN_USERNAME || 'admin';
        const password = process.env.ADMIN_PASSWORD || 'admin123';
        const hash = bcrypt.hashSync(password, 10);
        db.run('INSERT INTO admin (username, password) VALUES (?, ?)', [username, hash]);
        console.log(`  ✓ Admin user created: ${username}`);
    }

    saveDB();
    return db;
}

function saveDB() {
    if (!db) return;
    const dbPath = path.join(__dirname, '..', 'data', 'cloud.db');
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
}

function getDB() {
    return db;
}

module.exports = { initDB, saveDB, getDB };
