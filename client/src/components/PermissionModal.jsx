import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Copy, RefreshCw, Check, Clock, Hash } from 'lucide-react';
import { adminAPI } from '../api';

export default function PermissionModal({ file, onClose, onUpdate }) {
  const [accessLevel, setAccessLevel] = useState(file.access_level);
  const [password, setPassword] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [expiryHours, setExpiryHours] = useState('');
  const [maxDownloads, setMaxDownloads] = useState(file.max_downloads || 0);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if ((file.access_level === 'link' || file.access_level === 'both') && file.invite_token) {
      adminAPI.getInviteLink(file.id).then(d => setInviteLink(d.link)).catch(() => {});
    }
  }, [file]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const data = { access_level: accessLevel };
      if ((accessLevel === 'password' || accessLevel === 'both') && password) data.password = password;
      if (expiryHours) data.expiry_hours = Number(expiryHours);
      else data.expiry_hours = 0;
      data.max_downloads = maxDownloads;

      const updated = await adminAPI.updateFile(file.id, data);
      if (updated.invite_token) {
        const linkData = await adminAPI.getInviteLink(file.id);
        setInviteLink(linkData.link);
      } else {
        setInviteLink('');
      }
      onUpdate(updated);
    } catch (err) { console.error(err); }
    finally { setSaving(false); }
  };

  const handleRegenerate = async () => {
    try {
      await adminAPI.regenerateToken(file.id);
      const linkData = await adminAPI.getInviteLink(file.id);
      setInviteLink(linkData.link);
    } catch (err) { console.error(err); }
  };

  const copyLink = () => {
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AnimatePresence>
      <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
        <motion.div className="modal" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.2 }} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
            <h3 className="modal-title" style={{ margin: 0 }}>Permissions</h3>
            <button className="btn-icon" onClick={onClose}><X size={18} /></button>
          </div>

          <p className="text-muted" style={{ marginBottom: 20 }}>{file.original_name}</p>

          {/* Access Level */}
          <div className="field">
            <label className="label">Access Level</label>
            <div className="permission-options">
              {[
                { value: 'public', label: 'Public', desc: 'Anyone can see and download' },
                { value: 'password', label: 'Password', desc: 'Requires a password to access' },
                { value: 'link', label: 'Invitation Link', desc: 'Only accessible via unique link' },
                { value: 'both', label: 'Link + Password', desc: 'Needs both link and password' },
              ].map(opt => (
                <label key={opt.value} className={`permission-option ${accessLevel === opt.value ? 'selected' : ''}`}>
                  <input type="radio" name="perm" value={opt.value} checked={accessLevel === opt.value} onChange={() => setAccessLevel(opt.value)} />
                  <div>
                    <div className="permission-label">{opt.label}</div>
                    <div className="permission-desc">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Password */}
          {(accessLevel === 'password' || accessLevel === 'both') && (
            <div className="field">
              <label className="label">New Password</label>
              <input className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Leave empty to keep current" />
            </div>
          )}

          {/* Invite Link */}
          {inviteLink && (accessLevel === 'link' || accessLevel === 'both') && (
            <div className="field">
              <label className="label">Invitation Link</label>
              <div className="copy-link-row">
                <input className="input" readOnly value={inviteLink} />
                <button className="btn btn-sm" onClick={copyLink}>{copied ? <Check size={14} /> : <Copy size={14} />}</button>
                <button className="btn btn-sm" onClick={handleRegenerate} title="Regenerate"><RefreshCw size={14} /></button>
              </div>
            </div>
          )}

          {/* Expiry */}
          <div className="field" style={{ marginTop: 8 }}>
            <label className="label"><Clock size={12} style={{ marginRight: 4 }} /> Link Expiry</label>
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

          {/* Max Downloads */}
          <div className="field">
            <label className="label"><Hash size={12} style={{ marginRight: 4 }} /> Max Downloads</label>
            <input className="input" type="number" min="0" value={maxDownloads} onChange={e => setMaxDownloads(Number(e.target.value))} placeholder="0 = unlimited" />
            <p className="text-muted" style={{ marginTop: 4 }}>Current: {file.download_count || 0} downloads</p>
          </div>

          <div className="modal-actions">
            <button className="btn" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
