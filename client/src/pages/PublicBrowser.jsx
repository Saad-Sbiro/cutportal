import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search, Download, FileText, Image, Archive, Film, Music, File, Cloud, Moon, Sun, Eye } from 'lucide-react';
import { publicAPI } from '../api';
import { formatBytes, formatDate, getFileTypeClass } from '../utils/helpers';
import FilePreview from '../components/FilePreview';

const FILE_ICONS = {
  'type-image': Image, 'type-pdf': FileText, 'type-zip': Archive,
  'type-video': Film, 'type-audio': Music, 'type-default': File,
};

export default function PublicBrowser() {
  const [files, setFiles] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState({});
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');
  const [previewFile, setPreviewFile] = useState(null);
  const navigate = useNavigate();
  const clickCount = useRef(0);
  const clickTimer = useRef(null);

  const handleTitleClick = () => {
    const now = Date.now();
    if (clickCount.current === 0) clickTimer.current = now;
    clickCount.current++;
    if (clickCount.current >= 5 && now - clickTimer.current <= 1500) { clickCount.current = 0; navigate('/login'); return; }
    if (now - clickTimer.current > 1500) { clickCount.current = 1; clickTimer.current = now; }
  };

  const toggleDark = () => {
    const next = !dark;
    setDark(next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', next);
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    publicAPI.getSettings().then(setSettings).catch(() => {});
  }, []);

  const fetchFiles = async (q) => {
    setLoading(true);
    try { setFiles(await publicAPI.getFiles(q)); } catch { setFiles([]); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchFiles(); }, []);
  useEffect(() => { const t = setTimeout(() => fetchFiles(search), 300); return () => clearTimeout(t); }, [search]);

  // Apply accent color from settings
  useEffect(() => {
    if (settings.accent_color) {
      document.documentElement.style.setProperty('--accent', settings.accent_color);
    }
  }, [settings]);

  const siteName = settings.site_name || 'sbiroX Cloud';
  const tagline = settings.tagline || 'Private file vault by sbiroX';

  return (
    <div className="public-layout page-enter">
      {/* Hero */}
      <motion.div className="public-hero" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: 'easeOut' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h1 className="text-hero" onClick={handleTitleClick} style={{ cursor: 'default', userSelect: 'none', margin: 0 }}>
            {siteName}
          </h1>
          {/* Dark mode toggle */}
          <button className="btn-icon" onClick={toggleDark} title="Toggle dark mode" style={{ opacity: 0.5 }}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
        <p className="text-muted" style={{ fontSize: 'var(--fs-body)', marginBottom: 8 }}>{tagline}</p>
        <div className="public-stats">
          <span><Cloud size={15} /> {files.length} public file{files.length !== 1 ? 's' : ''}</span>
        </div>
      </motion.div>

      {/* Search */}
      <div className="admin-toolbar" style={{ marginBottom: 32 }}>
        <div className="search-input" style={{ maxWidth: '100%' }}>
          <Search size={16} />
          <input className="input" type="text" placeholder="Search files..." value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 40 }} />
        </div>
      </div>

      {/* File Grid */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: 80 }}><div className="spinner" style={{ margin: '0 auto' }} /></div>
      ) : files.length === 0 ? (
        <div className="empty-state">
          <Cloud size={48} />
          <h3>No files yet</h3>
          <p className="text-muted">{search ? 'No files match your search.' : 'Public files will appear here.'}</p>
        </div>
      ) : (
        <motion.div className="file-grid" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}>
          {files.map(file => {
            const typeClass = getFileTypeClass(file.mime_type);
            const IconComp = FILE_ICONS[typeClass] || File;
            const isImage = (file.mime_type || '').startsWith('image/');
            return (
              <motion.div key={file.id} className="file-card" variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }} transition={{ duration: 0.25, ease: 'easeOut' }}>
                {/* Image thumbnail */}
                {isImage && (
                  <div className="file-card-thumb" onClick={() => setPreviewFile(file)} style={{ cursor: 'pointer' }}>
                    <img src={publicAPI.previewUrl(file.id)} alt={file.original_name} loading="lazy" />
                  </div>
                )}
                <div className="file-card-header">
                  {!isImage && (
                    <div className={`file-card-icon ${typeClass}`}>
                      <IconComp size={22} />
                    </div>
                  )}
                  <div style={{ flex: 1 }}>
                    <div className="file-card-title">{file.original_name}</div>
                    {file.description && <p className="text-muted" style={{ marginTop: 4 }}>{file.description}</p>}
                  </div>
                </div>
                <div className="file-card-meta">
                  <span>{formatBytes(file.size)} · {formatDate(file.created_at)}</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button className="btn-icon" onClick={() => setPreviewFile(file)} title="Preview"><Eye size={14} /></button>
                    <a href={publicAPI.downloadUrl(file.id)} className="btn btn-sm" download><Download size={14} /> Download</a>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      {/* Footer */}
      <footer style={{ textAlign: 'center', padding: '48px 0 24px', opacity: 0.3 }}>
        <p className="text-muted">Powered by sbiroX</p>
      </footer>

      {/* Preview Modal */}
      {previewFile && <FilePreview file={previewFile} onClose={() => setPreviewFile(null)} />}
    </div>
  );
}
