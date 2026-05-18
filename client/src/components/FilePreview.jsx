import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Download, FileText } from 'lucide-react';
import { publicAPI } from '../api';

function TextPreview({ url }) {
  const [content, setContent] = useState('Loading...');

  useEffect(() => {
    fetch(url)
      .then(r => r.text())
      .then(t => setContent(t.substring(0, 50000)))
      .catch(() => setContent('Failed to load preview.'));
  }, [url]);

  return <pre className="preview-code">{content}</pre>;
}

export default function FilePreview({ file, token, onClose }) {
  const previewUrl = publicAPI.previewUrl(file.id, token);
  const downloadUrl = publicAPI.downloadUrl(file.id, token);
  const mime = file.mime_type || '';

  const isImage = mime.startsWith('image/');
  const isPdf = mime === 'application/pdf';
  const isVideo = mime.startsWith('video/');
  const isAudio = mime.startsWith('audio/');
  const isText = mime.startsWith('text/') || mime.includes('json') || mime.includes('xml') || mime.includes('javascript');

  return (
    <AnimatePresence>
      <motion.div
        className="overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ padding: 24 }}
      >
        <motion.div
          className="preview-modal"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.2 }}
          onClick={e => e.stopPropagation()}
        >
          <div className="preview-header">
            <div className="preview-title">
              <FileText size={16} />
              <span>{file.original_name}</span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <a href={downloadUrl} className="btn btn-sm" download>
                <Download size={14} /> Download
              </a>
              <button className="btn-icon" onClick={onClose}><X size={18} /></button>
            </div>
          </div>

          <div className="preview-body">
            {isImage && <img src={previewUrl} alt={file.original_name} className="preview-image" />}
            {isPdf && <iframe src={previewUrl} className="preview-iframe" title={file.original_name} />}
            {isVideo && <video controls className="preview-video" src={previewUrl} />}
            {isAudio && (
              <div className="preview-audio-wrapper">
                <div className="preview-audio-icon">♪</div>
                <p className="file-name" style={{ marginBottom: 16 }}>{file.original_name}</p>
                <audio controls src={previewUrl} style={{ width: '100%' }} />
              </div>
            )}
            {isText && <TextPreview url={previewUrl} />}
            {!isImage && !isPdf && !isVideo && !isAudio && !isText && (
              <div className="preview-unsupported">
                <FileText size={48} strokeWidth={1} />
                <p>Preview not available for this file type.</p>
                <a href={downloadUrl} className="btn btn-primary" download>
                  <Download size={16} /> Download File
                </a>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
