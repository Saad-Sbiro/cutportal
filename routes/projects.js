const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { requireAdmin } = require('../middleware/auth');

// List all projects
router.get('/', (req, res) => {
  const db = req.app.locals.db;
  const rows = db.exec('SELECT id, title, share_token, share_mode, created_at, updated_at FROM projects ORDER BY updated_at DESC');
  if (!rows.length) return res.json([]);
  const cols = rows[0].columns;
  res.json(rows[0].values.map(r => Object.fromEntries(cols.map((c, i) => [c, r[i]]))));
});

// Get single project
router.get('/:id', (req, res) => {
  const db = req.app.locals.db;
  const rows = db.exec('SELECT * FROM projects WHERE id = ?', [req.params.id]);
  if (!rows.length || !rows[0].values.length) return res.status(404).json({ error: 'Not found' });
  const cols = rows[0].columns;
  const project = Object.fromEntries(cols.map((c, i) => [c, rows[0].values[0][i]]));
  res.json(project);
});

// Create project
router.post('/', (req, res) => {
  const db = req.app.locals.db;
  const { title, canvas_data, adjustments } = req.body;
  db.run('INSERT INTO projects (title, canvas_data, adjustments) VALUES (?, ?, ?)', [
    title || 'Untitled', canvas_data || null, adjustments ? JSON.stringify(adjustments) : null
  ]);
  req.app.locals.saveDB();
  const rows = db.exec('SELECT * FROM projects WHERE id = last_insert_rowid()');
  const cols = rows[0].columns;
  const project = Object.fromEntries(cols.map((c, i) => [c, rows[0].values[0][i]]));
  res.status(201).json(project);
});

// Update project
router.patch('/:id', (req, res) => {
  const db = req.app.locals.db;
  const { title, canvas_data, adjustments } = req.body;
  const existing = db.exec('SELECT id FROM projects WHERE id = ?', [req.params.id]);
  if (!existing.length || !existing[0].values.length) return res.status(404).json({ error: 'Not found' });

  if (title !== undefined) db.run('UPDATE projects SET title = ? WHERE id = ?', [title, req.params.id]);
  if (canvas_data !== undefined) db.run('UPDATE projects SET canvas_data = ? WHERE id = ?', [canvas_data, req.params.id]);
  if (adjustments !== undefined) db.run('UPDATE projects SET adjustments = ? WHERE id = ?', [JSON.stringify(adjustments), req.params.id]);
  db.run("UPDATE projects SET updated_at = datetime('now') WHERE id = ?", [req.params.id]);
  req.app.locals.saveDB();

  const rows = db.exec('SELECT * FROM projects WHERE id = ?', [req.params.id]);
  const cols = rows[0].columns;
  res.json(Object.fromEntries(cols.map((c, i) => [c, rows[0].values[0][i]])));
});

// Delete project
router.delete('/:id', (req, res) => {
  const db = req.app.locals.db;
  db.run('DELETE FROM projects WHERE id = ?', [req.params.id]);
  req.app.locals.saveDB();
  res.json({ success: true });
});

// Share project — generate token (admin)
router.post('/:id/share', requireAdmin, (req, res) => {
  const db = req.app.locals.db;
  const { mode } = req.body; // 'viewer' or 'editor'
  const token = crypto.randomBytes(16).toString('hex');
  db.run('UPDATE projects SET share_token = ?, share_mode = ? WHERE id = ?', [
    token, mode === 'editor' ? 'editor' : 'viewer', req.params.id
  ]);
  req.app.locals.saveDB();
  res.json({ token, mode: mode === 'editor' ? 'editor' : 'viewer' });
});

// Public: load shared project by token
router.get('/shared/:token', (req, res) => {
  const db = req.app.locals.db;
  const rows = db.exec('SELECT * FROM projects WHERE share_token = ?', [req.params.token]);
  if (!rows.length || !rows[0].values.length) return res.status(404).json({ error: 'Project not found' });
  const cols = rows[0].columns;
  const project = Object.fromEntries(cols.map((c, i) => [c, rows[0].values[0][i]]));
  res.json(project);
});

module.exports = router;
