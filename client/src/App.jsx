import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Portal from './pages/Portal';
import PublicBrowser from './pages/PublicBrowser';
import AdminDashboard from './pages/AdminDashboard';
import Login from './pages/Login';
import AccessGate from './pages/AccessGate';
import SanvaEditor from './pages/SanvaEditor';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}><div className="spinner" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Portal />} />
      <Route path="/cloud" element={<PublicBrowser />} />
      <Route path="/editor" element={<SanvaEditor />} />
      <Route path="/editor/:token" element={<SanvaEditor />} />
      <Route path="/login" element={<Login />} />
      <Route path="/admin" element={<ProtectedRoute><AdminDashboard /></ProtectedRoute>} />
      <Route path="/access/:id" element={<AccessGate />} />
    </Routes>
  );
}
