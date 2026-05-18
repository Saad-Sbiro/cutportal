const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const path = require('path');
const fs = require('fs');
const { requireAdmin } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const { queryAll, queryOne, runQuery } = require('../db/helpers');

const router = express.Router();
router.use(requireAdmin);

// ─── Files ───

router.get('/files', (req, res) => {
    const db = req.app.locals.db;
    const { folder_id, access_level, search } = req.query;
    let query = 'SELECT * FROM files WHERE 1=1';
    const params = [];
    if (folder_id) {
        if (folder_id === 'root') query += ' AND folder_id IS NULL';
        else { query += ' AND folder_id = ?'; params.push(Number(folder_id)); }
    }
    if (access_level) { query += ' AND access_level = ?'; params.push(access_level); }
    if (search) { query += ' AND original_name LIKE ?'; params.push(`%${search}%`); }
    query += ' ORDER BY created_at DESC';
    res.json(queryAll(db, query, params));
});

router.post('/files', upload.array('files', 20), (req, res) => {
    const db = req.app.locals.db;
    const { folder_id, access_level, password, description, expiry_hours, max_downloads } = req.body;
    if (!req.files || req.files.length === 0) return res.status(400).json({ error: 'No files uploaded' });

    const level = access_level || 'public';
    const passwordHash = (level === 'password' || level === 'both') && password ? bcrypt.hashSync(password, 10) : null;

    // Calculate expiry
    let expiryAt = null;
    if (expiry_hours && Number(expiry_hours) > 0) {
        const d = new Date(Date.now() + Number(expiry_hours) * 3600000);
        expiryAt = d.toISOString().replace('T', ' ').substring(0, 19);
    }
    const maxDl = max_downloads ? Number(max_downloads) : 0;

    const inserted = [];
    for (const file of req.files) {
        const inviteToken = (level === 'link' || level === 'both') ? crypto.randomBytes(32).toString('hex') : null;
        const result = runQuery(db,
            `INSERT INTO files (original_name, stored_name, mime_type, size, folder_id, access_level, password_hash, invite_token, description, expiry_at, max_downloads)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [file.originalname, file.filename, file.mimetype, file.size, folder_id ? Number(folder_id) : null, level, passwordHash, inviteToken, description || '', expiryAt, maxDl]
        );
        inserted.push({ id: result.lastInsertRowid, original_name: file.originalname, stored_name: file.filename, access_level: level, invite_token: inviteToken });
    }
    req.app.locals.saveDB();
    res.status(201).json({ success: true, files: inserted });
});

router.patch('/files/:id', (req, res) => {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    const { access_level, password, description, folder_id, original_name, expiry_hours, max_downloads } = req.body;
    const file = queryOne(db, 'SELECT * FROM files WHERE id = ?', [id]);
    if (!file) return res.status(404).json({ error: 'File not found' });

    const updates = [];
    const params = [];

    if (original_name !== undefined) { updates.push('original_name = ?'); params.push(original_name); }
    if (description !== undefined) { updates.push('description = ?'); params.push(description); }
    if (folder_id !== undefined) { updates.push('folder_id = ?'); params.push(folder_id === null ? null : Number(folder_id)); }

    if (expiry_hours !== undefined) {
        if (expiry_hours && Number(expiry_hours) > 0) {
            const d = new Date(Date.now() + Number(expiry_hours) * 3600000);
            updates.push('expiry_at = ?');
            params.push(d.toISOString().replace('T', ' ').substring(0, 19));
        } else {
            updates.push('expiry_at = NULL');
        }
    }
    if (max_downloads !== undefined) { updates.push('max_downloads = ?'); params.push(Number(max_downloads)); }

    if (access_level) {
        updates.push('access_level = ?'); params.push(access_level);
        if (access_level === 'password' || access_level === 'both') {
            if (password) { updates.push('password_hash = ?'); params.push(bcrypt.hashSync(password, 10)); }
        } else { updates.push('password_hash = NULL'); }
        if (access_level === 'link' || access_level === 'both') {
            if (!file.invite_token) { updates.push('invite_token = ?'); params.push(crypto.randomBytes(32).toString('hex')); }
        } else { updates.push('invite_token = NULL'); }
    }

    if (updates.length === 0) return res.status(400).json({ error: 'No updates provided' });
    updates.push("updated_at = datetime('now')");
    params.push(id);
    runQuery(db, `UPDATE files SET ${updates.join(', ')} WHERE id = ?`, params);
    req.app.locals.saveDB();
    res.json(queryOne(db, 'SELECT * FROM files WHERE id = ?', [id]));
});

router.delete('/files/:id', (req, res) => {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    const file = queryOne(db, 'SELECT * FROM files WHERE id = ?', [id]);
    if (!file) return res.status(404).json({ error: 'File not found' });
    const filePath = path.join(__dirname, '..', 'uploads', file.stored_name);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    runQuery(db, 'DELETE FROM files WHERE id = ?', [id]);
    req.app.locals.saveDB();
    res.json({ success: true });
});

router.post('/files/:id/regenerate-token', (req, res) => {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    const file = queryOne(db, 'SELECT * FROM files WHERE id = ?', [id]);
    if (!file) return res.status(404).json({ error: 'File not found' });
    if (file.access_level !== 'link' && file.access_level !== 'both') return res.status(400).json({ error: 'File does not use invitation links' });
    const newToken = crypto.randomBytes(32).toString('hex');
    runQuery(db, "UPDATE files SET invite_token = ?, updated_at = datetime('now') WHERE id = ?", [newToken, id]);
    req.app.locals.saveDB();
    res.json({ invite_token: newToken });
});

router.get('/files/:id/invite-link', (req, res) => {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    const file = queryOne(db, 'SELECT invite_token, access_level FROM files WHERE id = ?', [id]);
    if (!file) return res.status(404).json({ error: 'File not found' });
    if (!file.invite_token) return res.status(400).json({ error: 'No invite link for this file' });
    const link = `${req.protocol}://${req.get('host')}/access/${id}?token=${file.invite_token}`;
    res.json({ link, token: file.invite_token });
});

// Bulk permission
router.post('/files/bulk-permission', (req, res) => {
    const db = req.app.locals.db;
    const { file_ids, access_level, password } = req.body;
    if (!file_ids || !Array.isArray(file_ids) || file_ids.length === 0) return res.status(400).json({ error: 'file_ids array is required' });
    if (!access_level) return res.status(400).json({ error: 'access_level is required' });
    const passwordHash = (access_level === 'password' || access_level === 'both') && password ? bcrypt.hashSync(password, 10) : null;

    for (const id of file_ids) {
        const inviteToken = (access_level === 'link' || access_level === 'both') ? crypto.randomBytes(32).toString('hex') : null;
        if (access_level === 'public') runQuery(db, "UPDATE files SET access_level = 'public', password_hash = NULL, invite_token = NULL, updated_at = datetime('now') WHERE id = ?", [id]);
        else if (access_level === 'password') runQuery(db, "UPDATE files SET access_level = 'password', password_hash = ?, invite_token = NULL, updated_at = datetime('now') WHERE id = ?", [passwordHash, id]);
        else if (access_level === 'link') runQuery(db, "UPDATE files SET access_level = 'link', password_hash = NULL, invite_token = ?, updated_at = datetime('now') WHERE id = ?", [inviteToken, id]);
        else if (access_level === 'both') runQuery(db, "UPDATE files SET access_level = 'both', password_hash = ?, invite_token = ?, updated_at = datetime('now') WHERE id = ?", [passwordHash, inviteToken, id]);
    }
    req.app.locals.saveDB();
    res.json({ success: true, updated: file_ids.length });
});

// ─── Analytics ───

router.get('/analytics/overview', (req, res) => {
    const db = req.app.locals.db;
    const totalFiles = queryOne(db, 'SELECT COUNT(*) as count FROM files') || { count: 0 };
    const totalDownloads = queryOne(db, 'SELECT COUNT(*) as count FROM downloads') || { count: 0 };
    const publicFiles = queryOne(db, "SELECT COUNT(*) as count FROM files WHERE access_level = 'public'") || { count: 0 };
    const privateFiles = queryOne(db, "SELECT COUNT(*) as count FROM files WHERE access_level != 'public'") || { count: 0 };
    const totalSize = queryOne(db, 'SELECT COALESCE(SUM(size), 0) as total FROM files') || { total: 0 };

    // Downloads per day (last 14 days)
    const dailyDownloads = queryAll(db,
        `SELECT date(created_at) as day, COUNT(*) as count FROM downloads
         WHERE created_at >= datetime('now', '-14 days')
         GROUP BY date(created_at) ORDER BY day ASC`
    );

    // Top downloaded files
    const topFiles = queryAll(db,
        `SELECT f.id, f.original_name, f.download_count, f.access_level
         FROM files f ORDER BY f.download_count DESC LIMIT 10`
    );

    res.json({ totalFiles: totalFiles.count, totalDownloads: totalDownloads.count, publicFiles: publicFiles.count, privateFiles: privateFiles.count, totalSize: totalSize.total, dailyDownloads, topFiles });
});

router.get('/analytics/downloads', (req, res) => {
    const db = req.app.locals.db;
    const { file_id, limit } = req.query;
    let query = `SELECT d.*, f.original_name FROM downloads d JOIN files f ON d.file_id = f.id`;
    const params = [];
    if (file_id) { query += ' WHERE d.file_id = ?'; params.push(Number(file_id)); }
    query += ` ORDER BY d.created_at DESC LIMIT ?`;
    params.push(Number(limit) || 50);
    res.json(queryAll(db, query, params));
});

// ─── Settings ───

router.get('/settings', (req, res) => {
    const db = req.app.locals.db;
    const rows = queryAll(db, 'SELECT * FROM settings');
    const settings = {};
    rows.forEach(r => { settings[r.key] = r.value; });
    res.json(settings);
});

router.patch('/settings', (req, res) => {
    const db = req.app.locals.db;
    const updates = req.body;
    for (const [key, value] of Object.entries(updates)) {
        const exists = queryOne(db, 'SELECT key FROM settings WHERE key = ?', [key]);
        if (exists) runQuery(db, 'UPDATE settings SET value = ? WHERE key = ?', [String(value), key]);
        else runQuery(db, 'INSERT INTO settings (key, value) VALUES (?, ?)', [key, String(value)]);
    }
    req.app.locals.saveDB();
    const rows = queryAll(db, 'SELECT * FROM settings');
    const settings = {};
    rows.forEach(r => { settings[r.key] = r.value; });
    res.json(settings);
});

// ─── Folders ───

router.get('/folders', (req, res) => {
    res.json(queryAll(req.app.locals.db, 'SELECT * FROM folders ORDER BY name ASC'));
});

router.post('/folders', (req, res) => {
    const db = req.app.locals.db;
    const { name, parent_id } = req.body;
    if (!name) return res.status(400).json({ error: 'Folder name is required' });
    const result = runQuery(db, 'INSERT INTO folders (name, parent_id) VALUES (?, ?)', [name, parent_id || null]);
    req.app.locals.saveDB();
    res.status(201).json(queryOne(db, 'SELECT * FROM folders WHERE id = ?', [result.lastInsertRowid]));
});

router.patch('/folders/:id', (req, res) => {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    const { name, parent_id } = req.body;
    const folder = queryOne(db, 'SELECT * FROM folders WHERE id = ?', [id]);
    if (!folder) return res.status(404).json({ error: 'Folder not found' });
    if (name) runQuery(db, 'UPDATE folders SET name = ? WHERE id = ?', [name, id]);
    if (parent_id !== undefined) runQuery(db, 'UPDATE folders SET parent_id = ? WHERE id = ?', [parent_id, id]);
    req.app.locals.saveDB();
    res.json(queryOne(db, 'SELECT * FROM folders WHERE id = ?', [id]));
});

router.delete('/folders/:id', (req, res) => {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    const folder = queryOne(db, 'SELECT * FROM folders WHERE id = ?', [id]);
    if (!folder) return res.status(404).json({ error: 'Folder not found' });
    runQuery(db, 'UPDATE files SET folder_id = NULL WHERE folder_id = ?', [id]);
    runQuery(db, 'DELETE FROM folders WHERE id = ?', [id]);
    req.app.locals.saveDB();
    res.json({ success: true });
});

module.exports = router;
