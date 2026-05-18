import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, X, File, Clock, Hash } from 'lucide-react';
import { formatBytes } from '../utils/helpers';

export default function UploadModal({ onClose, onUpload }) {
  const [files, setFiles] = useState([]);
  const [accessLevel, setAccessLevel] = useState('public');
  const [password, setPassword] = useState('');
  const [description, setDescription] = useState('');
  const [expiryHours, setExpiryHours] = useState('');
  const [maxDownloads, setMaxDownloads] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);

  const handleFiles = (newFiles) => setFiles(prev => [...prev, ...Array.from(newFiles)]);
  const removeFile = (idx) => setFiles(prev => prev.filter((_, i) => i !== idx));

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    // Handle folder drops
    if (e.dataTransfer.items) {
      const items = [...e.dataTransfer.items];
      const filePromises = [];
      for (const item of items) {
        const entry = item.webkitGetAsEntry && item.webkitGetAsEntry();
        if (entry) {
          filePromises.push(traverseEntry(entry));
        }
      }
      Promise.all(filePromises).then(results => {
        const allFiles = results.flat();
        if (allFiles.length > 0) setFiles(prev => [...prev, ...allFiles]);
      });
    } else if (e.dataTransfer.files.length) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const traverseEntry = (entry) => {
    return new Promise((resolve) => {
      if (entry.isFile) {
        entry.file(f => resolve([f]));
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        reader.readEntries(entries => {
          Promise.all(entries.map(e => traverseEntry(e))).then(results => resolve(results.flat()));
        });
      } else {
        resolve([]);
      }
    });
  };

  const handleSubmit = async () => {
    if (files.length === 0) return;
    setUploading(true);
    setProgress(0);
    const formData = new FormData();
    files.forEach(f => formData.append('files', f));
    formData.append('access_level', accessLevel);
    if (description) formData.append('description', description);
    if ((accessLevel === 'password' || accessLevel === 'both') && password) formData.append('password', password);
    if (expiryHours) formData.append('expiry_hours', expiryHours);
    if (maxDownloads) formData.append('max_downloads', maxDownloads);

    try {
      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/admin/files');
        xhr.upload.onprogress = (e) => { if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100)); };
        xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('Upload failed'));
        xhr.onerror = () => reject(new Error('Upload failed'));
        xhr.send(formData);
      });
      onUpload();
      onClose();
    } catch (err) { console.error(err); }
    finally { setUploading(false); }
  };

  return (
    <AnimatePresence>
      <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
        <motion.div className="modal" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.2 }} onClick={e => e.stopPropagation()} style={{ maxWidth: 560 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
            <h3 className="modal-title" style={{ margin: 0 }}>Upload Files</h3>
            <button className="btn-icon" onClick={onClose}><X size={18} /></button>
          </div>

          {/* Drop Zone */}
          <div className={`upload-zone ${dragOver ? 'drag-over' : ''}`} onDragOver={e => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={handleDrop} onClick={() => inputRef.current?.click()}>
            <Upload size={32} />
            <p>Drop files or folders here, or <strong>browse</strong></p>
            <p className="text-muted">Any file type · Max 100MB each</p>
            <input ref={inputRef} type="file" multiple style={{ display: 'none' }} onChange={e => handleFiles(e.target.files)} />
          </div>

          {/* File List */}
          {files.length > 0 && (
            <ul className="upload-file-list">
              {files.map((f, i) => (
                <li key={i}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <File size={14} />
                    <span style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                    <span className="text-muted">{formatBytes(f.size)}</span>
                  </span>
                  <button className="btn-icon" onClick={() => removeFile(i)}><X size={14} /></button>
                </li>
              ))}
            </ul>
          )}

          <div className="field" style={{ marginTop: 20 }}>
            <label className="label">Description</label>
            <input className="input" value={description} onChange={e => setDescription(e.target.value)} placeholder="Optional description..." />
          </div>

          {/* Access Level */}
          <div className="field">
            <label className="label">Access Level</label>
            <div className="permission-options">
              {[
                { value: 'public', label: 'Public', desc: 'Anyone can see and download' },
                { value: 'password', label: 'Password', desc: 'Requires a password' },
                { value: 'link', label: 'Invitation Link', desc: 'Unique link access only' },
                { value: 'both', label: 'Link + Password', desc: 'Both required' },
              ].map(opt => (
                <label key={opt.value} className={`permission-option ${accessLevel === opt.value ? 'selected' : ''}`}>
                  <input type="radio" name="access" value={opt.value} checked={accessLevel === opt.value} onChange={() => setAccessLevel(opt.value)} />
                  <div>
                    <div className="permission-label">{opt.label}</div>
                    <div className="permission-desc">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {(accessLevel === 'password' || accessLevel === 'both') && (
            <div className="field">
              <label className="label">File Password</label>
              <input className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Set a password..." />
            </div>
          )}

          {/* Expiry & Limits */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="field">
              <label className="label"><Clock size={11} /> Expiry</label>
              <select className="input" value={expiryHours} onChange={e => setExpiryHours(e.target.value)}>
                <option value="">No expiry</option>
                <option value="1">1 hour</option>
                <option value="6">6 hours</option>
                <option value="24">24 hours</option>
                <option value="72">3 days</option>
                <option value="168">7 days</option>
                <option value="720">30 days</option>
              </select>
            </div>
            <div className="field">
              <label className="label"><Hash size={11} /> Max downloads</label>
              <input className="input" type="number" min="0" value={maxDownloads} onChange={e => setMaxDownloads(e.target.value)} placeholder="0 = unlimited" />
            </div>
          </div>

          {uploading && (
            <div className="progress-bar">
              <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
            </div>
          )}

          <div className="modal-actions">
            <button className="btn" onClick={onClose} disabled={uploading}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSubmit} disabled={files.length === 0 || uploading}>
              {uploading ? `Uploading ${progress}%` : `Upload ${files.length} file${files.length !== 1 ? 's' : ''}`}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
