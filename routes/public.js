const express = require('express');
const bcrypt = require('bcrypt');
const path = require('path');
const fs = require('fs');
const { queryAll, queryOne, runQuery } = require('../db/helpers');

const router = express.Router();

// Public settings (non-admin)
router.get('/settings', (req, res) => {
    const db = req.app.locals.db;
    const rows = queryAll(db, 'SELECT * FROM settings');
    const settings = {};
    rows.forEach(r => { settings[r.key] = r.value; });
    res.json(settings);
});

// Check if file is expired
function isExpired(file) {
    if (!file.expiry_at) return false;
    return new Date(file.expiry_at + 'Z') < new Date();
}

function isMaxDownloadsReached(file) {
    if (!file.max_downloads || file.max_downloads <= 0) return false;
    return file.download_count >= file.max_downloads;
}

// GET /api/public/files
router.get('/files', (req, res) => {
    const db = req.app.locals.db;
    const { search } = req.query;
    let query = "SELECT id, original_name, mime_type, size, description, created_at FROM files WHERE access_level = 'public'";
    const params = [];
    if (search) { query += ' AND original_name LIKE ?'; params.push(`%${search}%`); }
    query += ' ORDER BY created_at DESC';
    const files = queryAll(db, query, params).filter(f => {
        const full = queryOne(db, 'SELECT expiry_at, max_downloads, download_count FROM files WHERE id = ?', [f.id]);
        return !isExpired(full) && !isMaxDownloadsReached(full);
    });
    res.json(files);
});

// GET /api/public/files/:id
router.get('/files/:id', (req, res) => {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    const file = queryOne(db, 'SELECT * FROM files WHERE id = ?', [id]);
    if (!file) return res.status(404).json({ error: 'File not found' });

    if (isExpired(file)) return res.status(410).json({ error: 'This link has expired' });
    if (isMaxDownloadsReached(file)) return res.status(410).json({ error: 'Download limit reached' });

    if (file.access_level === 'public') {
        return res.json({ id: file.id, original_name: file.original_name, mime_type: file.mime_type, size: file.size, description: file.description, access_level: file.access_level, created_at: file.created_at });
    }
    res.json({
        id: file.id, original_name: file.original_name, access_level: file.access_level,
        needs_password: file.access_level === 'password' || file.access_level === 'both',
        needs_token: file.access_level === 'link' || file.access_level === 'both'
    });
});

// Serve file for preview (images, PDFs etc)
router.get('/preview/:id', (req, res) => {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    const { token } = req.query;
    const file = queryOne(db, 'SELECT * FROM files WHERE id = ?', [id]);
    if (!file) return res.status(404).json({ error: 'File not found' });
    if (isExpired(file) || isMaxDownloadsReached(file)) return res.status(410).json({ error: 'Expired' });

    // Public files can always be previewed
    const allowed = file.access_level === 'public'
        || (req.session && req.session.accessGranted && req.session.accessGranted[id])
        || (req.session && req.session.adminId)
        || (token && file.invite_token === token && file.access_level === 'link');

    if (!allowed) return res.status(403).json({ error: 'Access denied' });

    const filePath = path.join(__dirname, '..', 'uploads', file.stored_name);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found on disk' });
    res.setHeader('Content-Type', file.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', 'inline');
    fs.createReadStream(filePath).pipe(res);
});

// GET /api/public/download/:id
router.get('/download/:id', (req, res) => {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    const { token } = req.query;
    const file = queryOne(db, 'SELECT * FROM files WHERE id = ?', [id]);
    if (!file) return res.status(404).json({ error: 'File not found' });

    if (isExpired(file)) return res.status(410).json({ error: 'This link has expired' });
    if (isMaxDownloadsReached(file)) return res.status(410).json({ error: 'Download limit reached' });

    // Admin always allowed
    if (req.session && req.session.adminId) {
        trackDownload(db, file, req);
        return sendFile(res, file);
    }

    if (file.access_level === 'public') { trackDownload(db, file, req); return sendFile(res, file); }
    if (req.session && req.session.accessGranted && req.session.accessGranted[id]) { trackDownload(db, file, req); return sendFile(res, file); }
    if (token && file.invite_token === token) {
        if (file.access_level === 'link') { trackDownload(db, file, req); return sendFile(res, file); }
        if (file.access_level === 'both') return res.status(403).json({ error: 'Password verification also required' });
    }
    return res.status(403).json({ error: 'Access denied' });
});

// POST /api/public/access/:id
router.post('/access/:id', (req, res) => {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    const { password, token } = req.body;
    const file = queryOne(db, 'SELECT * FROM files WHERE id = ?', [id]);
    if (!file) return res.status(404).json({ error: 'File not found' });
    if (isExpired(file)) return res.status(410).json({ error: 'This link has expired' });

    if (file.access_level === 'link') {
        if (token && file.invite_token === token) {
            if (!req.session.accessGranted) req.session.accessGranted = {};
            req.session.accessGranted[id] = true;
            return res.json({ success: true });
        }
        return res.status(403).json({ error: 'Invalid invitation link' });
    }
    if (file.access_level === 'password') {
        if (!password) return res.status(400).json({ error: 'Password required' });
        if (!bcrypt.compareSync(password, file.password_hash)) return res.status(403).json({ error: 'Incorrect password' });
        if (!req.session.accessGranted) req.session.accessGranted = {};
        req.session.accessGranted[id] = true;
        return res.json({ success: true });
    }
    if (file.access_level === 'both') {
        if (!token || file.invite_token !== token) return res.status(403).json({ error: 'Invalid invitation link' });
        if (!password) return res.status(400).json({ error: 'Password required' });
        if (!bcrypt.compareSync(password, file.password_hash)) return res.status(403).json({ error: 'Incorrect password' });
        if (!req.session.accessGranted) req.session.accessGranted = {};
        req.session.accessGranted[id] = true;
        return res.json({ success: true });
    }
    return res.status(403).json({ error: 'Access denied' });
});

// GET /api/public/invite/:token
router.get('/invite/:token', (req, res) => {
    const db = req.app.locals.db;
    const { token } = req.params;
    const file = queryOne(db, 'SELECT * FROM files WHERE invite_token = ?', [token]);
    if (!file) return res.status(404).json({ error: 'Invalid or expired invitation link' });
    if (isExpired(file) || isMaxDownloadsReached(file)) return res.status(410).json({ error: 'This link has expired' });

    if (file.access_level === 'link') {
        if (!req.session.accessGranted) req.session.accessGranted = {};
        req.session.accessGranted[file.id] = true;
        return res.json({ success: true, file: { id: file.id, original_name: file.original_name, mime_type: file.mime_type, size: file.size, description: file.description } });
    }
    if (file.access_level === 'both') {
        return res.json({ success: false, needs_password: true, file: { id: file.id, original_name: file.original_name, access_level: file.access_level } });
    }
    return res.status(403).json({ error: 'Access denied' });
});

function trackDownload(db, file, req) {
    const ip = req.ip || req.connection.remoteAddress || '';
    const ua = req.get('user-agent') || '';
    runQuery(db, 'INSERT INTO downloads (file_id, ip, user_agent) VALUES (?, ?, ?)', [file.id, ip, ua]);
    runQuery(db, 'UPDATE files SET download_count = download_count + 1 WHERE id = ?', [file.id]);
    const { saveDB } = require('../db/init');
    saveDB();
}

function sendFile(res, file) {
    const filePath = path.join(__dirname, '..', 'uploads', file.stored_name);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found on disk' });
    res.download(filePath, file.original_name);
}

module.exports = router;
