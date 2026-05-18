import { motion, AnimatePresence } from 'framer-motion';
import { X, Download } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

export default function QRModal({ url, fileName, onClose }) {
  const handleDownloadQR = () => {
    const svg = document.querySelector('.qr-code-container svg');
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, 512, 512);
      ctx.drawImage(img, 0, 0, 512, 512);
      const a = document.createElement('a');
      a.download = `qr-${fileName}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
    };
    img.src = 'data:image/svg+xml;base64,' + btoa(svgData);
  };

  return (
    <AnimatePresence>
      <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
        <motion.div
          className="modal"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.2 }}
          onClick={e => e.stopPropagation()}
          style={{ textAlign: 'center' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
            <h3 className="modal-title" style={{ margin: 0 }}>QR Code</h3>
            <button className="btn-icon" onClick={onClose}><X size={18} /></button>
          </div>

          <p className="text-muted" style={{ marginBottom: 20 }}>{fileName}</p>

          <div className="qr-code-container" style={{ display: 'flex', justifyContent: 'center', marginBottom: 24 }}>
            <QRCodeSVG
              value={url}
              size={220}
              level="M"
              bgColor="transparent"
              fgColor="var(--ink)"
              style={{ padding: 16, background: 'white', borderRadius: 12, border: '1px solid var(--border)' }}
            />
          </div>

          <p className="text-mono" style={{ wordBreak: 'break-all', marginBottom: 20, fontSize: '0.7rem' }}>{url}</p>

          <div className="modal-actions" style={{ justifyContent: 'center' }}>
            <button className="btn" onClick={handleDownloadQR}>
              <Download size={14} /> Save QR Image
            </button>
            <button className="btn btn-primary" onClick={() => { navigator.clipboard.writeText(url); }}>
              Copy Link
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
