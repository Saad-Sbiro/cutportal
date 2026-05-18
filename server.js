require('dotenv').config();
const express = require('express');
const session = require('express-session');
const path = require('path');
const fs = require('fs');
const { initDB } = require('./db/init');

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure upload and data dirs exist
const uploadsDir = path.join(__dirname, 'uploads');
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

// Body parsing
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Sessions
app.use(session({
    secret: process.env.SESSION_SECRET || 'fallback-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: false,
        maxAge: 1000 * 60 * 60 * 24
    }
}));

// Initialize database then start server
(async () => {
    const db = await initDB();
    app.locals.db = db;

    // Make saveDB available
    const { saveDB } = require('./db/init');
    app.locals.saveDB = saveDB;

    // API Routes
    app.use('/api/auth', require('./routes/auth'));
    app.use('/api/admin', require('./routes/admin'));
    app.use('/api/public', require('./routes/public'));
    app.use('/api/projects', require('./routes/projects'));

    // Serve uploaded files for preview (admin only via session check in route)
    app.use('/uploads', express.static(uploadsDir));

    // In production, serve the built React app
    const clientDist = path.join(__dirname, 'client', 'dist');
    if (fs.existsSync(clientDist)) {
        app.use(express.static(clientDist));
        app.get('*', (req, res) => {
            res.sendFile(path.join(clientDist, 'index.html'));
        });
    }

    // Global error handler
    app.use((err, req, res, next) => {
        console.error('[Error]', err.message);
        res.status(err.status || 500).json({
            error: err.message || 'Internal server error'
        });
    });

    app.listen(PORT, () => {
        console.log(`\n  ☁  Cloud Vault running at http://localhost:${PORT}\n`);
    });
})();
