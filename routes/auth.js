const express = require('express');
const bcrypt = require('bcrypt');
const { queryOne } = require('../db/helpers');
const router = express.Router();

// POST /api/auth/login
router.post('/login', (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required' });
    }

    const db = req.app.locals.db;
    const admin = queryOne(db, 'SELECT * FROM admin WHERE username = ?', [username]);

    if (!admin || !bcrypt.compareSync(password, admin.password)) {
        return res.status(401).json({ error: 'Invalid credentials' });
    }

    req.session.adminId = admin.id;
    req.session.adminUsername = admin.username;

    res.json({ success: true, username: admin.username });
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) return res.status(500).json({ error: 'Logout failed' });
        res.clearCookie('connect.sid');
        res.json({ success: true });
    });
});

// GET /api/auth/me
router.get('/me', (req, res) => {
    if (req.session && req.session.adminId) {
        return res.json({
            authenticated: true,
            username: req.session.adminUsername
        });
    }
    res.json({ authenticated: false });
});

module.exports = router;
