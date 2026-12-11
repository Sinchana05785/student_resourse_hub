import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import UploadModal from './components/UploadModal';
import ExplorePage from './pages/ExplorePage';
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import AdminPage from './pages/AdminPage';
import PyqPage from './pages/PyqPage';
import ExamPrepPage from './pages/ExamPrepPage';
import LeaderboardPage from './pages/LeaderboardPage';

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
  const [defaultResourceType, setDefaultResourceType] = useState('pdf_notes');
  const [refreshSignal, setRefreshSignal] = useState(0);

  function handleOpenUpload(type = 'pdf_notes') {
    if (!user) {
      navigate('/auth');
      return;
    }
    setDefaultResourceType(typeof type === 'string' ? type : 'pdf_notes');
    setUploadOpen(true);
  }

  function triggerRefresh() {
    setRefreshSignal((s) => s + 1);
  }

  return (
    <div className="app-shell">
      <Navbar onOpenUpload={() => handleOpenUpload('pdf_notes')} refreshSignal={refreshSignal} />

      <main className="main-content">
        <Routes>
          <Route
            path="/"
            element={
              <ExplorePage refreshSignal={refreshSignal} onOpenUpload={handleOpenUpload} />
            }
          />
          <Route
            path="/pyqs"
            element={<PyqPage refreshSignal={refreshSignal} onOpenUpload={handleOpenUpload} />}
          />
          <Route
            path="/exam-prep"
            element={<ExamPrepPage refreshSignal={refreshSignal} />}
          />
          <Route
            path="/leaderboard"
            element={<LeaderboardPage refreshSignal={refreshSignal} />}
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
        defaultResourceType={defaultResourceType}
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
