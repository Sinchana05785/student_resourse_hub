import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import UploadModal from './components/UploadModal';
import ExplorePage from './pages/ExplorePage';
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import AdminPage from './pages/AdminPage';

function ProtectedRoute({ children, requireAdmin = false }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="container">
        <div className="empty-state">Checking session...</div>
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  if (requireAdmin && user.role !== 'admin') return <Navigate to="/" replace />;
  return children;
}

function AppShell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);

  function handleOpenUpload() {
    if (!user) {
      navigate('/auth');
      return;
    }
    setUploadOpen(true);
  }

  function triggerRefresh() {
    setRefreshSignal((s) => s + 1);
  }

  return (
    <div className="app-shell">
      <Navbar onOpenUpload={handleOpenUpload} />

      <main className="main-content">
        <Routes>
          <Route
            path="/"
            element={
              <ExplorePage refreshSignal={refreshSignal} onOpenUpload={handleOpenUpload} />
            }
          />
          <Route path="/auth" element={user ? <Navigate to="/" replace /> : <AuthPage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage
                  refreshSignal={refreshSignal}
                  onOpenUpload={handleOpenUpload}
                  onResourceChanged={triggerRefresh}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute requireAdmin>
                <AdminPage onResourceChanged={triggerRefresh} />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <footer className="footer">
        <div
          className="container"
          style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}
        >
          <span>Study Resource Sharing Hub — Collaborative College Learning Platform</span>
          <span>Built with React.js, Node.js, Express.js, MongoDB, JWT &amp; Multer</span>
        </div>
      </footer>

      <UploadModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onSaved={triggerRefresh}
      />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </BrowserRouter>
  );
}
