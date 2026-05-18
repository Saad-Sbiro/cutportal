import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import ReactCrop from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { projectsAPI } from '../api';
import {
  ArrowLeft, Image as ImageIcon, Download, Wand2, SlidersHorizontal,
  Loader2, Undo2, Redo2, Layers, RotateCw, FlipHorizontal, FlipVertical,
  Crop, Type, Pencil, Sun, Moon, ZoomIn, ZoomOut, Maximize2,
  Save, FolderOpen, Share2, Trash2, Copy, X, Link2, Eye, Edit3
} from 'lucide-react';

const DEFAULT_ADJ = { brightness: 100, contrast: 100, saturation: 100, blur: 0, grayscale: 0, sepia: 0, hueRotate: 0, opacity: 100 };

export default function SanvaEditor() {
  const navigate = useNavigate();
  const { token: sharedToken } = useParams();
  const canvasRef = useRef(null);
  const overlayRef = useRef(null);

  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');
  const [image, setImage] = useState(null);
  const [imgElement, setImgElement] = useState(null);
  const [loading, setLoading] = useState(false);
  const [removingBg, setRemovingBg] = useState(false);
  const [adjustments, setAdjustments] = useState({ ...DEFAULT_ADJ });
  const [activeTool, setActiveTool] = useState('adjust');

  // Undo / Redo history
  const [history, setHistory] = useState([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  // Draw state
  const [drawing, setDrawing] = useState(false);
  const [drawColor, setDrawColor] = useState('#ff0000');
  const [drawSize, setDrawSize] = useState(4);

  // Text state
  const [textValue, setTextValue] = useState('');
  const [textColor, setTextColor] = useState('#ffffff');
  const [textSize, setTextSize] = useState(32);
  const [textPos, setTextPos] = useState(null);

  // Crop state
  const [crop, setCrop] = useState();
  const [completedCrop, setCompletedCrop] = useState(null);

  // Zoom & Pan state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const panStart = useRef(null);
  const canvasAreaRef = useRef(null);

  // Project state
  const [projectId, setProjectId] = useState(null);
  const [projectTitle, setProjectTitle] = useState('Untitled');
  const [showProjects, setShowProjects] = useState(false);
  const [projects, setProjects] = useState([]);
  const [showShare, setShowShare] = useState(false);
  const [shareToken, setShareToken] = useState(null);
  const [shareMode, setShareMode] = useState('viewer');
  const [saving, setSaving] = useState(false);
  const [isSharedView, setIsSharedView] = useState(false);
  const [sharedMode, setSharedMode] = useState('viewer');

  // --- Dark mode ---
  const toggleDark = () => {
    const next = !dark;
    setDark(next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', next);
  };
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, []);

  // --- Save snapshot to history ---
  const saveSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const data = canvas.toDataURL();
    setHistory(prev => {
      const trimmed = prev.slice(0, historyIdx + 1);
      const next = [...trimmed, data].slice(-30); // max 30
      return next;
    });
    setHistoryIdx(prev => Math.min(prev + 1, 29));
  }, [historyIdx]);

  // --- Undo ---
  const undo = useCallback(() => {
    if (historyIdx <= 0) return;
    const newIdx = historyIdx - 1;
    const img = new Image();
    img.onload = () => {
      const c = canvasRef.current; const ctx = c.getContext('2d');
      c.width = img.width; c.height = img.height;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0);
      setImgElement(img); setImage(history[newIdx]);
      setHistoryIdx(newIdx);
    };
    img.src = history[newIdx];
  }, [history, historyIdx]);

  // --- Redo ---
  const redo = useCallback(() => {
    if (historyIdx >= history.length - 1) return;
    const newIdx = historyIdx + 1;
    const img = new Image();
    img.onload = () => {
      const c = canvasRef.current; const ctx = c.getContext('2d');
      c.width = img.width; c.height = img.height;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0);
      setImgElement(img); setImage(history[newIdx]);
      setHistoryIdx(newIdx);
    };
    img.src = history[newIdx];
  }, [history, historyIdx]);

  // --- Keyboard shortcuts ---
  useEffect(() => {
    const handler = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
      if (e.key === ' ' && !e.repeat) { e.preventDefault(); setSpaceHeld(true); }
    };
    const keyUp = (e) => { if (e.key === ' ') setSpaceHeld(false); };
    window.addEventListener('keydown', handler);
    window.addEventListener('keyup', keyUp);
    return () => { window.removeEventListener('keydown', handler); window.removeEventListener('keyup', keyUp); };
  }, [undo, redo]);

  // --- File upload ---
  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setLoading(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        setImage(event.target.result); setImgElement(img); setLoading(false);
        setAdjustments({ ...DEFAULT_ADJ });
        setHistory([event.target.result]); setHistoryIdx(0);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  // --- Draw on canvas ---
  useEffect(() => {
    if (!imgElement || !canvasRef.current) return;
    const canvas = canvasRef.current; const ctx = canvas.getContext('2d');
    canvas.width = imgElement.width; canvas.height = imgElement.height;
    ctx.filter = `brightness(${adjustments.brightness}%) contrast(${adjustments.contrast}%) saturate(${adjustments.saturation}%) blur(${adjustments.blur}px) grayscale(${adjustments.grayscale}%) sepia(${adjustments.sepia}%) hue-rotate(${adjustments.hueRotate}deg) opacity(${adjustments.opacity}%)`;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(imgElement, 0, 0, canvas.width, canvas.height);
  }, [imgElement, adjustments, activeTool]);

  // --- Flatten filters into pixels (bake adjustments) ---
  const flattenCanvas = () => {
    const c = canvasRef.current; if (!c) return;
    const dataUrl = c.toDataURL();
    const img = new Image();
    img.onload = () => {
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.filter = 'none';
      ctx.drawImage(img, 0, 0);
      setImgElement(img); setImage(dataUrl);
      setAdjustments({ ...DEFAULT_ADJ });
      saveSnapshot();
    };
    img.src = dataUrl;
  };

  // --- Background removal ---
  const handleRemoveBackground = async () => {
    if (!image || removingBg) return;
    try {
      setRemovingBg(true);
      const { removeBackground } = await import(/* @vite-ignore */
        'https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/dist/index.mjs'
      );
      const blob = await removeBackground(image);
      const url = URL.createObjectURL(blob);
      const newImg = new Image();
      newImg.onload = () => { setImgElement(newImg); setImage(url); setRemovingBg(false); saveSnapshot(); };
      newImg.src = url;
    } catch (err) {
      console.error('Failed to remove background:', err);
      alert('Failed to remove background. Please try a different image.');
      setRemovingBg(false);
    }
  };

  // --- Rotate 90° ---
  const rotate90 = () => {
    const c = canvasRef.current; if (!c) return;
    const ctx = c.getContext('2d');
    const imgData = ctx.getImageData(0, 0, c.width, c.height);
    const tmpCanvas = document.createElement('canvas');
    tmpCanvas.width = c.width; tmpCanvas.height = c.height;
    tmpCanvas.getContext('2d').putImageData(imgData, 0, 0);
    c.width = imgData.height; c.height = imgData.width;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.save(); ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2);
    ctx.drawImage(tmpCanvas, 0, 0); ctx.restore();
    const du = c.toDataURL(); const ni = new Image();
    ni.onload = () => { setImgElement(ni); setImage(du); saveSnapshot(); };
    ni.src = du;
  };

  // --- Flip ---
  const flip = (dir) => {
    const c = canvasRef.current; if (!c) return;
    const ctx = c.getContext('2d');
    const imgData = ctx.getImageData(0, 0, c.width, c.height);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.save();
    if (dir === 'h') { ctx.scale(-1, 1); ctx.drawImage(canvasTmp(imgData, c.width, c.height), -c.width, 0); }
    else { ctx.scale(1, -1); ctx.drawImage(canvasTmp(imgData, c.width, c.height), 0, -c.height); }
    ctx.restore();
    const du = c.toDataURL(); const ni = new Image();
    ni.onload = () => { setImgElement(ni); setImage(du); saveSnapshot(); };
    ni.src = du;
  };

  const canvasTmp = (imgData, w, h) => {
    const t = document.createElement('canvas'); t.width = w; t.height = h;
    t.getContext('2d').putImageData(imgData, 0, 0); return t;
  };

  // --- Crop handlers ---
  const applyCrop = () => {
    if (!completedCrop || !completedCrop.width || !completedCrop.height) return;
    const c = canvasRef.current; const ctx = c.getContext('2d');
    
    // Scale crop coordinates to actual canvas resolution
    const scaleX = c.width / c.clientWidth;
    const scaleY = c.height / c.clientHeight;
    
    const cropX = completedCrop.x * scaleX;
    const cropY = completedCrop.y * scaleY;
    const cropW = completedCrop.width * scaleX;
    const cropH = completedCrop.height * scaleY;

    const cropped = ctx.getImageData(cropX, cropY, cropW, cropH);
    c.width = cropW; c.height = cropH;
    ctx.putImageData(cropped, 0, 0);
    
    const du = c.toDataURL(); const ni = new Image();
    ni.onload = () => { 
      setImgElement(ni); 
      setImage(du); 
      setCrop(undefined); 
      setCompletedCrop(null); 
      setActiveTool('adjust'); 
      saveSnapshot(); 
    };
    ni.src = du;
  };

  // --- Draw handlers ---
  const startDraw = (e) => {
    if (activeTool !== 'draw') return;
    setDrawing(true);
    const c = canvasRef.current; const ctx = c.getContext('2d');
    const rect = c.getBoundingClientRect();
    const sx = c.width / rect.width; const sy = c.height / rect.height;
    ctx.filter = 'none';
    ctx.beginPath();
    ctx.moveTo((e.clientX - rect.left) * sx, (e.clientY - rect.top) * sy);
    ctx.strokeStyle = drawColor; ctx.lineWidth = drawSize; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  };
  const moveDraw = (e) => {
    if (!drawing || activeTool !== 'draw') return;
    const c = canvasRef.current; const ctx = c.getContext('2d');
    const rect = c.getBoundingClientRect();
    const sx = c.width / rect.width; const sy = c.height / rect.height;
    ctx.lineTo((e.clientX - rect.left) * sx, (e.clientY - rect.top) * sy);
    ctx.stroke();
  };
  const endDraw = () => {
    if (drawing) { setDrawing(false); saveSnapshot(); }
  };

  // --- Add text ---
  const handleCanvasClick = (e) => {
    if (activeTool !== 'text' || !textValue.trim()) return;
    const c = canvasRef.current; const ctx = c.getContext('2d');
    const rect = c.getBoundingClientRect();
    const sx = c.width / rect.width; const sy = c.height / rect.height;
    const x = (e.clientX - rect.left) * sx; const y = (e.clientY - rect.top) * sy;
    ctx.filter = 'none';
    ctx.font = `bold ${textSize}px 'Inter', sans-serif`;
    ctx.fillStyle = textColor;
    ctx.fillText(textValue, x, y);
    const du = c.toDataURL(); const ni = new Image();
    ni.onload = () => { setImgElement(ni); setImage(du); saveSnapshot(); };
    ni.src = du;
  };

  // --- Zoom handlers ---
  useEffect(() => {
    const el = canvasAreaRef.current;
    if (!el) return;
    const handleWheel = (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      setZoom(z => Math.min(Math.max(0.1, z + delta), 5));
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);
  const zoomIn = () => setZoom(z => Math.min(z + 0.25, 5));
  const zoomOut = () => setZoom(z => Math.max(z - 0.25, 0.1));
  const zoomFit = () => { setZoom(1); setPan({ x: 0, y: 0 }); };

  // --- Pan handlers ---
  const startPan = (e) => {
    if (!spaceHeld && e.button !== 1) return false;
    e.preventDefault();
    setPanning(true);
    panStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
    return true;
  };
  const movePan = (e) => {
    if (!panning || !panStart.current) return;
    setPan({ x: e.clientX - panStart.current.x, y: e.clientY - panStart.current.y });
  };
  const endPan = () => { setPanning(false); };

  // --- Canvas mouse events ---
  const onMouseDown = (e) => { if (startPan(e)) return; startDraw(e); };
  const onMouseMove = (e) => { if (panning) { movePan(e); return; } moveDraw(e); };
  const onMouseUp = (e) => { if (panning) { endPan(); return; } endDraw(); handleCanvasClick(e); };

  // --- Export ---
  const handleExport = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.download = `${projectTitle || 'sanva-edit'}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  // --- Save project ---
  const handleSave = async () => {
    if (!canvasRef.current) return;
    setSaving(true);
    try {
      const canvas_data = canvasRef.current.toDataURL('image/png');
      const data = { title: projectTitle, canvas_data, adjustments };
      if (projectId) {
        await projectsAPI.update(projectId, data);
      } else {
        const p = await projectsAPI.create(data);
        setProjectId(p.id);
      }
    } catch (e) { console.error(e); }
    finally { setSaving(false); }
  };

  // --- Load project ---
  const loadProject = async (p) => {
    if (!p.canvas_data) return;
    const img = new Image();
    img.onload = () => {
      setImgElement(img); setImage(p.canvas_data);
      setProjectId(p.id); setProjectTitle(p.title);
      if (p.adjustments) {
        try { setAdjustments(typeof p.adjustments === 'string' ? JSON.parse(p.adjustments) : p.adjustments); } catch {}
      }
      if (p.share_token) { setShareToken(p.share_token); setShareMode(p.share_mode || 'viewer'); }
      setHistory([p.canvas_data]); setHistoryIdx(0);
      setShowProjects(false);
    };
    img.src = p.canvas_data;
  };

  // --- Fetch projects list ---
  const fetchProjects = async () => {
    try { setProjects(await projectsAPI.list()); } catch { setProjects([]); }
  };

  // --- Share project ---
  const handleShare = async (mode) => {
    if (!projectId) { await handleSave(); }
    try {
      const result = await projectsAPI.share(projectId, mode);
      setShareToken(result.token); setShareMode(mode);
    } catch (e) { console.error(e); }
  };

  // --- Load shared project on mount ---
  useEffect(() => {
    if (!sharedToken) return;
    setIsSharedView(true);
    projectsAPI.getShared(sharedToken).then(p => {
      setSharedMode(p.share_mode || 'viewer');
      loadProject(p);
    }).catch(() => {});
  }, [sharedToken]);

  // --- Slider helper ---
  const Slider = ({ label, prop, min = 0, max = 200, suffix = '%' }) => (
    <div className="slider-group">
      <div className="slider-header"><label>{label}</label><span>{adjustments[prop]}{suffix}</span></div>
      <input type="range" min={min} max={max} value={adjustments[prop]} onChange={e => setAdjustments(a => ({ ...a, [prop]: Number(e.target.value) }))} className="slider" />
    </div>
  );

  const ToolBtn = ({ tool, icon: Icon, label }) => (
    <button className={`tool-btn ${activeTool === tool ? 'active' : ''}`} onClick={() => setActiveTool(tool)} title={label}>
      <Icon size={18} /><span>{label}</span>
    </button>
  );

  return (
    <div className="editor-layout page-enter">
      <header className="editor-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button className="btn-icon" onClick={() => navigate('/')}><ArrowLeft size={20} /></button>
          <div className="portal-brand" style={{ margin: 0 }}><h1>Sanva</h1></div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {image && !isSharedView && (
            <>
              <button className="btn-icon" onClick={undo} disabled={historyIdx <= 0} title="Undo (Ctrl+Z)"><Undo2 size={18} /></button>
              <button className="btn-icon" onClick={redo} disabled={historyIdx >= history.length - 1} title="Redo (Ctrl+Y)"><Redo2 size={18} /></button>
              <div style={{ width: 1, height: 24, background: 'var(--border)', margin: '0 4px' }} />
              <button className="btn-icon" onClick={zoomOut} title="Zoom Out"><ZoomOut size={18} /></button>
              <span className="text-mono" style={{ fontSize: '0.75rem', minWidth: 40, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
              <button className="btn-icon" onClick={zoomIn} title="Zoom In"><ZoomIn size={18} /></button>
              <button className="btn-icon" onClick={zoomFit} title="Fit to screen"><Maximize2 size={18} /></button>
              <div style={{ width: 1, height: 24, background: 'var(--border)', margin: '0 4px' }} />
              <button className="btn" onClick={flattenCanvas}>Apply</button>
              <button className="btn" onClick={handleSave} disabled={saving}><Save size={16} /> {saving ? '...' : 'Save'}</button>
              <button className="btn-icon" onClick={() => { fetchProjects(); setShowProjects(true); }} title="My Projects"><FolderOpen size={18} /></button>
              <button className="btn-icon" onClick={() => setShowShare(true)} title="Share"><Share2 size={18} /></button>
              <button className="btn btn-primary" onClick={handleExport}><Download size={16} /> Export</button>
            </>
          )}
          {image && isSharedView && (
            <>
              <button className="btn-icon" onClick={undo} disabled={historyIdx <= 0 || sharedMode === 'viewer'}><Undo2 size={18} /></button>
              <button className="btn-icon" onClick={redo} disabled={historyIdx >= history.length - 1 || sharedMode === 'viewer'}><Redo2 size={18} /></button>
              <div style={{ width: 1, height: 24, background: 'var(--border)', margin: '0 4px' }} />
              <span className="badge" style={{ fontSize: '0.7rem' }}>{sharedMode === 'editor' ? '✏️ Editor' : '👁 Viewer'}</span>
              <button className="btn btn-primary" onClick={handleExport}><Download size={16} /> Export</button>
            </>
          )}
          <button className="btn-icon" onClick={toggleDark} title="Toggle dark mode" style={{ marginLeft: 8 }}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      {/* Project title bar */}
      {image && !isSharedView && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '6px 24px', borderBottom: '1px solid var(--border)', background: 'hsla(220, 15%, 50%, 0.02)' }}>
          <input value={projectTitle} onChange={e => setProjectTitle(e.target.value)} placeholder="Project name..." style={{ textAlign: 'center', border: 'none', background: 'transparent', fontSize: '0.85rem', fontWeight: 600, outline: 'none', color: 'var(--ink)', width: 250 }} />
        </div>
      )}

      <div className="editor-workspace">
        <aside className="editor-sidebar">
          {!image ? (
            <div className="editor-empty-tools"><ImageIcon size={32} style={{ opacity: 0.3, marginBottom: 12 }} /><p className="text-muted">Upload an image to start editing</p></div>
          ) : (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="editor-tools-container">
              {/* Tool switcher */}
              <div className="tool-switcher">
                <ToolBtn tool="adjust" icon={SlidersHorizontal} label="Adjust" />
                <ToolBtn tool="crop" icon={Crop} label="Crop" />
                <ToolBtn tool="draw" icon={Pencil} label="Draw" />
                <ToolBtn tool="text" icon={Type} label="Text" />
                <ToolBtn tool="magic" icon={Wand2} label="AI" />
              </div>

              {/* Adjust panel */}
              {activeTool === 'adjust' && (
                <div className="tool-panel">
                  <div className="tool-section">
                    <h3 className="tool-section-title"><SlidersHorizontal size={14} /> Adjustments</h3>
                    <Slider label="Brightness" prop="brightness" />
                    <Slider label="Contrast" prop="contrast" />
                    <Slider label="Saturation" prop="saturation" />
                    <Slider label="Blur" prop="blur" max={20} suffix="px" />
                    <Slider label="Hue Rotate" prop="hueRotate" max={360} suffix="°" />
                    <Slider label="Opacity" prop="opacity" max={100} />
                  </div>
                  <div className="tool-section">
                    <h3 className="tool-section-title"><Layers size={14} /> Filters</h3>
                    <Slider label="Grayscale" prop="grayscale" max={100} />
                    <Slider label="Sepia" prop="sepia" max={100} />
                  </div>
                  <div className="tool-section">
                    <h3 className="tool-section-title"><RotateCw size={14} /> Transform</h3>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-sm" onClick={rotate90} style={{ flex: 1 }}><RotateCw size={14} /> Rotate 90°</button>
                      <button className="btn btn-sm" onClick={() => flip('h')} style={{ flex: 1 }}><FlipHorizontal size={14} /> Flip H</button>
                      <button className="btn btn-sm" onClick={() => flip('v')} style={{ flex: 1 }}><FlipVertical size={14} /> Flip V</button>
                    </div>
                  </div>
                </div>
              )}

              {/* Crop panel */}
              {activeTool === 'crop' && (
                <div className="tool-panel">
                  <p className="text-muted" style={{ fontSize: '0.8rem', marginBottom: 12 }}>Drag handles to select crop area.</p>
                  {completedCrop && completedCrop.width > 0 && (
                    <button className="btn btn-primary" style={{ width: '100%' }} onClick={applyCrop}>Apply Crop</button>
                  )}
                </div>
              )}

              {/* Draw panel */}
              {activeTool === 'draw' && (
                <div className="tool-panel">
                  <div className="tool-section">
                    <h3 className="tool-section-title"><Pencil size={14} /> Brush</h3>
                    <div className="slider-group">
                      <div className="slider-header"><label>Size</label><span>{drawSize}px</span></div>
                      <input type="range" min="1" max="50" value={drawSize} onChange={e => setDrawSize(Number(e.target.value))} className="slider" />
                    </div>
                    <div className="slider-group">
                      <div className="slider-header"><label>Color</label></div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                        {['#ff0000', '#ff6b00', '#ffd600', '#00e676', '#00b0ff', '#7c4dff', '#ffffff', '#000000'].map(c => (
                          <div key={c} onClick={() => setDrawColor(c)} style={{ width: 28, height: 28, borderRadius: 6, background: c, border: drawColor === c ? '3px solid var(--accent)' : '2px solid var(--border)', cursor: 'pointer' }} />
                        ))}
                        <input type="color" value={drawColor} onChange={e => setDrawColor(e.target.value)} style={{ width: 28, height: 28, border: 'none', cursor: 'pointer', borderRadius: 6, padding: 0 }} />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Text panel */}
              {activeTool === 'text' && (
                <div className="tool-panel">
                  <div className="tool-section">
                    <h3 className="tool-section-title"><Type size={14} /> Text Overlay</h3>
                    <input className="input" placeholder="Type your text..." value={textValue} onChange={e => setTextValue(e.target.value)} style={{ marginBottom: 12 }} />
                    <div className="slider-group">
                      <div className="slider-header"><label>Font Size</label><span>{textSize}px</span></div>
                      <input type="range" min="12" max="200" value={textSize} onChange={e => setTextSize(Number(e.target.value))} className="slider" />
                    </div>
                    <div className="slider-group">
                      <div className="slider-header"><label>Color</label></div>
                      <input type="color" value={textColor} onChange={e => setTextColor(e.target.value)} style={{ width: '100%', height: 32, border: 'none', cursor: 'pointer', borderRadius: 6 }} />
                    </div>
                    <p className="text-muted" style={{ fontSize: '0.75rem', marginTop: 8 }}>Click on the image to place text</p>
                  </div>
                </div>
              )}

              {/* AI Magic panel */}
              {activeTool === 'magic' && (
                <div className="tool-panel">
                  <div className="tool-section">
                    <h3 className="tool-section-title"><Wand2 size={14} /> AI Magic</h3>
                    <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', background: 'linear-gradient(135deg, var(--accent), var(--success))', border: 'none' }} onClick={handleRemoveBackground} disabled={removingBg}>
                      {removingBg ? <><Loader2 size={16} className="spinner-icon" /> Processing...</> : 'Remove Background'}
                    </button>
                    {removingBg && <p className="text-muted" style={{ fontSize: '0.7rem', marginTop: 8, textAlign: 'center' }}>Downloading AI model on first run...</p>}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </aside>

        <main className="editor-canvas-area" ref={canvasAreaRef}>
          {!image && !loading && (
            <div className="upload-zone" style={{ maxWidth: 400, margin: '0 auto' }}>
              <input type="file" id="editor-upload" accept="image/*" onChange={handleFileUpload} style={{ display: 'none' }} />
              <label htmlFor="editor-upload" style={{ cursor: 'pointer', display: 'block' }}><ImageIcon size={48} /><h3>Upload Image</h3><p>Drag and drop or click to browse</p></label>
            </div>
          )}
          {loading && <div className="spinner" style={{ width: 40, height: 40 }} />}
          <div style={{
            position: 'relative', display: image ? 'block' : 'none',
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: panning ? 'none' : 'transform 0.15s ease'
          }}>
            {activeTool === 'crop' ? (
              <ReactCrop crop={crop} onChange={c => setCrop(c)} onComplete={c => setCompletedCrop(c)} style={{ display: 'block' }}>
                <canvas ref={canvasRef} className="editor-canvas"
                  style={{ display: 'block' }}
                />
              </ReactCrop>
            ) : (
              <canvas ref={canvasRef} className="editor-canvas"
                onMouseDown={onMouseDown} onMouseMove={onMouseMove} onMouseUp={onMouseUp}
                onMouseLeave={() => { endPan(); endDraw(); }}
                style={{ cursor: spaceHeld || panning ? 'grab' : activeTool === 'draw' ? 'crosshair' : activeTool === 'text' ? 'text' : 'default' }}
              />
            )}
          </div>
        </main>
      </div>

      {/* Projects Modal */}
      {showProjects && (
        <div className="modal-backdrop" onClick={() => setShowProjects(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 640, width: '90vw' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-h2)' }}>My Projects</h2>
              <button className="btn-icon" onClick={() => setShowProjects(false)}><X size={20} /></button>
            </div>
            {projects.length === 0 ? (
              <div className="empty-state" style={{ padding: 40 }}><FolderOpen size={40} /><h3>No saved projects</h3><p className="text-muted">Save your current work to see it here.</p></div>
            ) : (
              <div className="projects-grid">
                {projects.map(p => (
                  <div key={p.id} className="project-card">
                    <div className="project-card-title">{p.title}</div>
                    <div className="project-card-date">{new Date(p.updated_at).toLocaleDateString()}</div>
                    <div className="project-card-actions">
                      <button className="btn btn-sm" onClick={() => projectsAPI.get(p.id).then(loadProject)}>Open</button>
                      <button className="btn-icon" style={{ color: 'var(--danger)' }} onClick={async () => { await projectsAPI.remove(p.id); fetchProjects(); }}><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Share Modal */}
      {showShare && (
        <div className="modal-backdrop" onClick={() => setShowShare(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480, width: '90vw' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-h2)' }}>Share Project</h2>
              <button className="btn-icon" onClick={() => setShowShare(false)}><X size={20} /></button>
            </div>
            <p className="text-muted" style={{ marginBottom: 16 }}>Choose who can edit and who can only view.</p>
            <div className="share-mode-toggle">
              <button className={shareMode === 'viewer' ? 'active' : ''} onClick={() => handleShare('viewer')}><Eye size={16} style={{ marginRight: 6 }} />Viewer</button>
              <button className={shareMode === 'editor' ? 'active' : ''} onClick={() => handleShare('editor')}><Edit3 size={16} style={{ marginRight: 6 }} />Editor</button>
            </div>
            {shareToken && (
              <div className="share-section">
                <label className="label">Share Link</label>
                <div className="share-link-box">
                  <input className="input" readOnly value={`${window.location.origin}/editor/${shareToken}`} />
                  <button className="btn btn-sm" onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/editor/${shareToken}`); }}><Copy size={14} /> Copy</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
