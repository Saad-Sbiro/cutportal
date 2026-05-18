import { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lock, Link2, ArrowRight, Download, CheckCircle } from 'lucide-react';
import { publicAPI } from '../api';

export default function AccessGate() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [fileInfo, setFileInfo] = useState(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [granted, setGranted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const init = async () => {
      try {
        // First check if this is an invite link
        if (token) {
          const res = await publicAPI.verifyInvite(token);
          setFileInfo(res.file);
          if (res.success) {
            setGranted(true);
          } else if (res.needs_password) {
            setNeedsPassword(true);
          }
        } else {
          // No token — fetch file info
          const file = await publicAPI.getFile(id);
          setFileInfo(file);
          if (file.access_level === 'public') {
            setGranted(true);
          } else if (file.needs_password) {
            setNeedsPassword(true);
          } else {
            setError('This file requires an invitation link to access.');
          }
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [id, token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await publicAPI.verifyAccess(id, { password, token });
      setGranted(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="gate-layout">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="gate-layout">
      <motion.div
        className="gate-card"
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
      >
        {granted ? (
          <>
            <div className="gate-icon" style={{ background: 'hsla(152, 45%, 42%, 0.08)', color: 'var(--success)' }}>
              <CheckCircle size={24} />
            </div>
            <h2>Access Granted</h2>
            <p className="text-muted" style={{ marginBottom: 24 }}>
              {fileInfo?.original_name || 'File'}
            </p>
            <a
              href={publicAPI.downloadUrl(id, token)}
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center' }}
              download
            >
              <Download size={16} /> Download File
            </a>
          </>
        ) : (
          <>
            <div className="gate-icon">
              {needsPassword ? <Lock size={24} /> : <Link2 size={24} />}
            </div>
            <h2>{fileInfo?.original_name || 'Protected File'}</h2>
            <p className="text-muted">
              {needsPassword
                ? 'Enter the password to access this file.'
                : 'This file requires an invitation link.'}
            </p>

            {needsPassword && (
              <form onSubmit={handleSubmit}>
                <div className="field" style={{ textAlign: 'left' }}>
                  <label className="label" htmlFor="gate-password">Password</label>
                  <input
                    id="gate-password"
                    className="input"
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoFocus
                    required
                  />
                </div>
                {error && <p className="gate-error">{error}</p>}
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                  style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
                >
                  {submitting ? <div className="spinner" /> : <><span>Verify</span><ArrowRight size={16} /></>}
                </button>
              </form>
            )}

            {!needsPassword && error && <p className="gate-error">{error}</p>}
          </>
        )}
      </motion.div>
    </div>
  );
}
