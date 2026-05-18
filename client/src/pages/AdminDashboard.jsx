import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Cloud, Files, FolderOpen, Search, Upload, Trash2, Shield, QrCode,
  Download, LogOut, FileText, Image, Archive, Film, Music, File, Plus, X,
  BarChart3, Settings, Eye, TrendingUp, HardDrive, Lock, Menu
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { adminAPI } from '../api';
import { formatBytes, formatDate, getFileTypeClass } from '../utils/helpers';
import UploadModal from '../components/UploadModal';
import PermissionModal from '../components/PermissionModal';
import FilePreview from '../components/FilePreview';
import QRModal from '../components/QRModal';

const FILE_ICONS = {
  'type-image': Image, 'type-pdf': FileText, 'type-zip': Archive,
  'type-video': Film, 'type-audio': Music, 'type-default': File,
};
const BADGE_MAP = { public: 'badge-public', password: 'badge-password', link: 'badge-link', both: 'badge-both' };

export default function AdminDashboard() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [files, setFiles] = useState([]);
  const [folders, setFolders] = useState([]);
  const [search, setSearch] = useState('');
  const [filterAccess, setFilterAccess] = useState('');
  const [loading, setLoading] = useState(true);
  const [showUpload, setShowUpload] = useState(false);
  const [permFile, setPermFile] = useState(null);
  const [previewFile, setPreviewFile] = useState(null);
  const [qrData, setQrData] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [activeTab, setActiveTab] = useState('files');
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [toast, setToast] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Analytics state
  const [analytics, setAnalytics] = useState(null);
  const [downloadLog, setDownloadLog] = useState([]);

  // Settings state
  const [settings, setSettings] = useState({});
  const [settingsSaving, setSettingsSaving] = useState(false);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 3000); };

  const fetchFiles = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (filterAccess) params.access_level = filterAccess;
      setFiles(await adminAPI.getFiles(params));
    } catch { setFiles([]); }
    finally { setLoading(false); }
  }, [search, filterAccess]);

  const fetchFolders = async () => { try { setFolders(await adminAPI.getFolders()); } catch { setFolders([]); } };
  const fetchAnalytics = async () => {
    try {
      setAnalytics(await adminAPI.getAnalytics());
      setDownloadLog(await adminAPI.getDownloadLog({ limit: 30 }));
    } catch (e) { console.error(e); }
  };
  const fetchSettings = async () => { try { setSettings(await adminAPI.getSettings()); } catch {} };

  useEffect(() => { fetchFiles(); fetchFolders(); fetchSettings(); }, []);
  useEffect(() => { const t = setTimeout(fetchFiles, 300); return () => clearTimeout(t); }, [search, filterAccess]);
  useEffect(() => { if (activeTab === 'analytics') fetchAnalytics(); }, [activeTab]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
      if (e.key === 'u' || e.key === 'U') { e.preventDefault(); setShowUpload(true); }
      if (e.key === 's' || e.key === 'S') { e.preventDefault(); document.querySelector('.search-input input')?.focus(); }
      if (e.key === 'Escape') { setShowUpload(false); setPermFile(null); setPreviewFile(null); setQrData(null); setSidebarOpen(false); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleDelete = async (id) => {
    if (!confirm('Delete this file permanently?')) return;
    try { await adminAPI.deleteFile(id); showToast('File deleted'); fetchFiles(); } catch {}
  };

  const handleBulkPublic = async () => {
    if (selectedIds.size === 0) return;
    try { await adminAPI.bulkPermission([...selectedIds], 'public'); showToast(`${selectedIds.size} files set to public`); setSelectedIds(new Set()); fetchFiles(); } catch {}
  };

  const toggleSelect = (id) => setSelectedIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleSelectAll = () => selectedIds.size === files.length ? setSelectedIds(new Set()) : setSelectedIds(new Set(files.map(f => f.id)));
  const handleLogout = async () => { await logout(); navigate('/login'); };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    try { await adminAPI.createFolder(newFolderName.trim()); setNewFolderName(''); setShowNewFolder(false); fetchFolders(); showToast('Folder created'); } catch {}
  };

  const handleDeleteFolder = async (id) => {
    if (!confirm('Delete folder?')) return;
    try { await adminAPI.deleteFolder(id); fetchFolders(); fetchFiles(); showToast('Folder deleted'); } catch {}
  };

  const handleShowQR = async (file) => {
    if (file.access_level === 'public') {
      setQrData({ url: `${window.location.origin}/api/public/download/${file.id}`, fileName: file.original_name });
    } else if (file.invite_token) {
      try {
        const d = await adminAPI.getInviteLink(file.id);
        setQrData({ url: d.link, fileName: file.original_name });
      } catch { showToast('No invite link available'); }
    } else {
      showToast('Set access to Link or Both first');
    }
  };

  const handleSaveSettings = async () => {
    setSettingsSaving(true);
    try { const updated = await adminAPI.updateSettings(settings); setSettings(updated); showToast('Settings saved'); } catch {}
    finally { setSettingsSaving(false); }
  };

  // Analytics chart helpers
  const maxDailyCount = analytics ? Math.max(...(analytics.dailyDownloads || []).map(d => d.count), 1) : 1;

  const AdminHeader = ({ title, action }) => (
    <div className="admin-header">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button className="btn-icon mobile-menu-btn" onClick={() => setSidebarOpen(true)}><Menu size={20} /></button>
        <h1>{title}</h1>
      </div>
      {action}
    </div>
  );

  return (
    <div className="admin-layout">
      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}
      
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand"><Cloud size={20} /><span>{settings.site_name || 'sbiroX Cloud'}</span></div>
        <ul className="sidebar-nav">
          {[
            { key: 'files', icon: Files, label: 'Files' },
            { key: 'folders', icon: FolderOpen, label: 'Folders' },
            { key: 'analytics', icon: BarChart3, label: 'Analytics' },
            { key: 'settings', icon: Settings, label: 'Settings' },
          ].map(tab => (
            <li key={tab.key}>
              <a href="#" className={activeTab === tab.key ? 'active' : ''} onClick={e => { e.preventDefault(); setActiveTab(tab.key); setSidebarOpen(false); }}>
                <tab.icon size={18} /> {tab.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="sidebar-footer">
          <p className="text-muted" style={{ fontSize: '0.6rem', marginBottom: 8, textAlign: 'center', opacity: 0.4 }}>U upload · S search · Esc close</p>
          <button onClick={handleLogout}><LogOut size={15} /> Sign Out</button>
        </div>
      </aside>

      <main className="admin-content page-enter">
        {/* ─── FILES TAB ─── */}
        {activeTab === 'files' && (
          <>
            <AdminHeader title="Files" action={<button className="btn btn-primary" onClick={() => setShowUpload(true)}><Upload size={16} /> Upload</button>} />
            <div className="admin-toolbar">
              <div className="search-input">
                <Search size={16} />
                <input className="input" placeholder="Search files..." value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 40 }} />
              </div>
              <select className="input" style={{ width: 160 }} value={filterAccess} onChange={e => setFilterAccess(e.target.value)}>
                <option value="">All access</option>
                <option value="public">Public</option>
                <option value="password">Password</option>
                <option value="link">Link</option>
                <option value="both">Both</option>
              </select>
              {selectedIds.size > 0 && <button className="btn btn-sm" onClick={handleBulkPublic}>Make {selectedIds.size} public</button>}
            </div>

            {loading ? (
              <div style={{ textAlign: 'center', padding: 80 }}><div className="spinner" style={{ margin: '0 auto' }} /></div>
            ) : files.length === 0 ? (
              <div className="empty-state"><Upload size={48} /><h3>No files uploaded</h3><p className="text-muted">Press U or click Upload to get started.</p></div>
            ) : (
              <motion.table className="file-table" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
                <thead>
                  <tr>
                    <th style={{ width: 40 }}><input type="checkbox" checked={selectedIds.size === files.length && files.length > 0} onChange={toggleSelectAll} /></th>
                    <th>Name</th>
                    <th>Size</th>
                    <th>Access</th>
                    <th>Downloads</th>
                    <th>Date</th>
                    <th style={{ width: 160 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {files.map(file => {
                    const typeClass = getFileTypeClass(file.mime_type);
                    const IconComp = FILE_ICONS[typeClass] || File;
                    const isImg = (file.mime_type || '').startsWith('image/');
                    return (
                      <tr key={file.id}>
                        <td><input type="checkbox" checked={selectedIds.has(file.id)} onChange={() => toggleSelect(file.id)} /></td>
                        <td>
                          <div className="file-name-cell" style={{ cursor: 'pointer' }} onClick={() => setPreviewFile(file)}>
                            {isImg ? (
                              <img src={`/api/public/preview/${file.id}`} alt="" className="file-thumb" />
                            ) : (
                              <div className="file-icon"><IconComp size={18} /></div>
                            )}
                            <div>
                              <div className="file-name">{file.original_name}</div>
                              {file.description && <div className="file-meta">{file.description}</div>}
                            </div>
                          </div>
                        </td>
                        <td><span className="text-mono">{formatBytes(file.size)}</span></td>
                        <td><span className={`badge ${BADGE_MAP[file.access_level] || ''}`}>{file.access_level}</span></td>
                        <td><span className="text-mono">{file.download_count || 0}</span></td>
                        <td><span className="text-mono">{formatDate(file.created_at)}</span></td>
                        <td>
                          <div className="file-actions">
                            <button className="btn-icon" title="Preview" onClick={() => setPreviewFile(file)}><Eye size={16} /></button>
                            <button className="btn-icon" title="QR Code" onClick={() => handleShowQR(file)}><QrCode size={16} /></button>
                            <button className="btn-icon" title="Permissions" onClick={() => setPermFile(file)}><Shield size={16} /></button>
                            <a className="btn-icon" href={`/api/public/download/${file.id}`} title="Download" download><Download size={16} /></a>
                            <button className="btn-icon" title="Delete" onClick={() => handleDelete(file.id)} style={{ color: 'var(--danger)' }}><Trash2 size={16} /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </motion.table>
            )}
          </>
        )}

        {/* ─── FOLDERS TAB ─── */}
        {activeTab === 'folders' && (
          <>
            <AdminHeader title="Folders" action={<button className="btn btn-primary" onClick={() => setShowNewFolder(true)}><Plus size={16} /> New Folder</button>} />
            {showNewFolder && (
              <div className="card" style={{ marginBottom: 20, display: 'flex', gap: 12, alignItems: 'center' }}>
                <input className="input" placeholder="Folder name..." value={newFolderName} onChange={e => setNewFolderName(e.target.value)} style={{ flex: 1 }} autoFocus onKeyDown={e => e.key === 'Enter' && handleCreateFolder()} />
                <button className="btn btn-primary btn-sm" onClick={handleCreateFolder}>Create</button>
                <button className="btn-icon" onClick={() => setShowNewFolder(false)}><X size={16} /></button>
              </div>
            )}
            {folders.length === 0 ? (
              <div className="empty-state"><FolderOpen size={48} /><h3>No folders</h3><p className="text-muted">Create folders to organize.</p></div>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {folders.map(folder => (
                  <div key={folder.id} className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <FolderOpen size={20} style={{ color: 'var(--accent)' }} />
                      <span className="file-name">{folder.name}</span>
                      <span className="text-muted">{formatDate(folder.created_at)}</span>
                    </div>
                    <button className="btn-icon" onClick={() => handleDeleteFolder(folder.id)} style={{ color: 'var(--danger)' }}><Trash2 size={16} /></button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ─── ANALYTICS TAB ─── */}
        {activeTab === 'analytics' && (
          <>
            <AdminHeader title="Analytics" />
            {analytics ? (
              <>
                {/* Stats Cards */}
                <div className="stats-grid">
                  <div className="stat-card"><div className="stat-icon"><Files size={20} /></div><div><div className="stat-value">{analytics.totalFiles}</div><div className="stat-label">Total Files</div></div></div>
                  <div className="stat-card"><div className="stat-icon" style={{ background: 'hsla(152, 45%, 42%, 0.1)', color: 'var(--success)' }}><Download size={20} /></div><div><div className="stat-value">{analytics.totalDownloads}</div><div className="stat-label">Downloads</div></div></div>
                  <div className="stat-card"><div className="stat-icon" style={{ background: 'hsla(252, 60%, 58%, 0.1)', color: 'var(--accent)' }}><HardDrive size={20} /></div><div><div className="stat-value">{formatBytes(analytics.totalSize)}</div><div className="stat-label">Storage Used</div></div></div>
                  <div className="stat-card"><div className="stat-icon" style={{ background: 'hsla(35, 80%, 50%, 0.1)', color: 'hsl(35, 70%, 40%)' }}><Lock size={20} /></div><div><div className="stat-value">{analytics.privateFiles}</div><div className="stat-label">Private Files</div></div></div>
                </div>

                {/* Download Chart */}
                {analytics.dailyDownloads && analytics.dailyDownloads.length > 0 && (
                  <div className="card" style={{ marginTop: 24 }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-h3)', marginBottom: 20 }}>Downloads — Last 14 Days</h3>
                    <div className="chart-bars">
                      {analytics.dailyDownloads.map((d, i) => (
                        <div key={i} className="chart-bar-col">
                          <div className="chart-bar-wrapper">
                            <div className="chart-bar" style={{ height: `${(d.count / maxDailyCount) * 100}%` }}>
                              <span className="chart-bar-value">{d.count}</span>
                            </div>
                          </div>
                          <span className="chart-bar-label">{new Date(d.day).toLocaleDateString('en', { month: 'short', day: 'numeric' })}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Top Files */}
                {analytics.topFiles && analytics.topFiles.length > 0 && (
                  <div className="card" style={{ marginTop: 16 }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-h3)', marginBottom: 16 }}>Top Downloaded</h3>
                    {analytics.topFiles.filter(f => f.download_count > 0).map((f, i) => (
                      <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span className="text-muted" style={{ width: 20 }}>{i + 1}</span>
                          <span className="file-name">{f.original_name}</span>
                          <span className={`badge ${BADGE_MAP[f.access_level]}`}>{f.access_level}</span>
                        </div>
                        <span className="text-mono">{f.download_count} downloads</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Recent Download Log */}
                {downloadLog.length > 0 && (
                  <div className="card" style={{ marginTop: 16 }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-h3)', marginBottom: 16 }}>Recent Downloads</h3>
                    <table className="file-table">
                      <thead><tr><th>File</th><th>IP</th><th>Time</th></tr></thead>
                      <tbody>
                        {downloadLog.slice(0, 20).map((d, i) => (
                          <tr key={i}>
                            <td><span className="file-name">{d.original_name}</span></td>
                            <td><span className="text-mono">{d.ip}</span></td>
                            <td><span className="text-mono">{formatDate(d.created_at)}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: 80 }}><div className="spinner" style={{ margin: '0 auto' }} /></div>
            )}
          </>
        )}

        {/* ─── SETTINGS TAB ─── */}
        {activeTab === 'settings' && (
          <>
            <AdminHeader title="Settings" />
            <div className="card" style={{ maxWidth: 520 }}>
              <div className="field">
                <label className="label">Site Name</label>
                <input className="input" value={settings.site_name || ''} onChange={e => setSettings(s => ({ ...s, site_name: e.target.value }))} />
              </div>
              <div className="field">
                <label className="label">Tagline</label>
                <input className="input" value={settings.tagline || ''} onChange={e => setSettings(s => ({ ...s, tagline: e.target.value }))} />
              </div>
              <div className="field">
                <label className="label">Accent Color</label>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <input type="color" value={hslToHex(settings.accent_color)} onChange={e => setSettings(s => ({ ...s, accent_color: e.target.value }))} style={{ width: 48, height: 36, border: 'none', cursor: 'pointer', borderRadius: 6 }} />
                  <input className="input" value={settings.accent_color || ''} onChange={e => setSettings(s => ({ ...s, accent_color: e.target.value }))} style={{ flex: 1 }} />
                </div>
              </div>
              <button className="btn btn-primary" onClick={handleSaveSettings} disabled={settingsSaving} style={{ marginTop: 8 }}>
                {settingsSaving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </>
        )}
      </main>

      {/* Modals */}
      {showUpload && <UploadModal onClose={() => setShowUpload(false)} onUpload={() => { fetchFiles(); showToast('Files uploaded'); }} />}
      {permFile && <PermissionModal file={permFile} onClose={() => setPermFile(null)} onUpdate={(u) => { setFiles(prev => prev.map(f => f.id === u.id ? u : f)); showToast('Permissions updated'); setPermFile(null); }} />}
      {previewFile && <FilePreview file={previewFile} onClose={() => setPreviewFile(null)} />}
      {qrData && <QRModal url={qrData.url} fileName={qrData.fileName} onClose={() => setQrData(null)} />}

      {toast && <div className="toast-container"><div className="toast">{toast}</div></div>}
    </div>
  );
}

// Helper: convert HSL string to hex for color input (best effort)
function hslToHex(hsl) {
  if (!hsl) return '#7c5ce0';
  if (hsl.startsWith('#')) return hsl;
  try {
    const el = document.createElement('div');
    el.style.color = hsl;
    document.body.appendChild(el);
    const computed = getComputedStyle(el).color;
    document.body.removeChild(el);
    const [r, g, b] = computed.match(/\d+/g).map(Number);
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  } catch { return '#7c5ce0'; }
}
