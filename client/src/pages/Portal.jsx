import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Cloud, Wand2, ArrowRight, Sun, Moon } from 'lucide-react';
import { publicAPI } from '../api';

export default function Portal() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState({});
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');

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

  useEffect(() => {
    if (settings.accent_color) {
      document.documentElement.style.setProperty('--accent', settings.accent_color);
    }
  }, [settings]);

  return (
    <div className="portal-layout page-enter">
      <header className="portal-header">
        <div className="portal-brand">
          <h1>{settings.site_name || 'sbiroX'}</h1>
        </div>
        <button className="btn-icon" onClick={toggleDark} title="Toggle dark mode">
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </header>

      <main className="portal-main">
        <motion.div className="portal-text" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <h2 className="text-hero">Choose your workspace</h2>
          <p className="text-muted" style={{ fontSize: 'var(--fs-body)' }}>
            Access your secure file vault or jump into the design studio.
          </p>
        </motion.div>

        <motion.div className="portal-cards" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, delay: 0.1 }}>
          
          {/* Cloud Vault Card */}
          <div className="portal-card" onClick={() => navigate('/cloud')}>
            <div className="portal-card-icon" style={{ color: 'var(--accent)', background: 'hsla(252, 60%, 58%, 0.1)' }}>
              <Cloud size={32} />
            </div>
            <h3>sbiroX Cloud</h3>
            <p>Your secure, private file vault. Upload, organize, and share files with precision control.</p>
            <div className="portal-card-arrow"><ArrowRight size={20} /></div>
          </div>

          {/* Sanva Editor Card */}
          <div className="portal-card" onClick={() => navigate('/editor')}>
            <div className="portal-card-icon" style={{ color: 'var(--success)', background: 'hsla(152, 45%, 42%, 0.1)' }}>
              <Wand2 size={32} />
            </div>
            <h3>Sanva Editor</h3>
            <p>Professional image manipulation. Magic background removal, filters, and fine-tuned adjustments.</p>
            <div className="portal-card-arrow"><ArrowRight size={20} /></div>
          </div>

        </motion.div>
      </main>

      <footer className="portal-footer">
        <p className="text-muted">Powered by sbiroX</p>
      </footer>
    </div>
  );
}
