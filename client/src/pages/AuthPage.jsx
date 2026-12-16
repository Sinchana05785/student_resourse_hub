import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { DEPARTMENTS, SEMESTERS } from '../utils/resourceMeta';

export default function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'student_register' | 'faculty_register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [semester, setSemester] = useState('Semester 5');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const isRegister = mode !== 'login';
  const isFacultyRegister = mode === 'faculty_register';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const loggedUser = await login(email, password);
        navigate(loggedUser?.role === 'admin' ? '/admin' : '/');
      } else {
        const result = await register({
          name,
          email,
          password,
          role: isFacultyRegister ? 'faculty' : 'student',
          department,
          semester: isFacultyRegister ? 'Faculty' : semester,
        });

        if (result?.pendingApproval) {
          setSuccessMsg(
            result.message ||
              'Faculty registration submitted! Please wait for Administrator approval before signing in.'
          );
          setName('');
          setEmail('');
          setPassword('');
        } else {
          navigate('/');
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function quickStudentLogin() {
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      await login('aarav@studyhub.edu', 'Student@123');
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container">
      <div className="auth-wrapper">
        <div className="auth-card">
          <div className="auth-tabs">
            <button
              type="button"
              className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setMode('login');
                setError('');
                setSuccessMsg('');
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`auth-tab ${mode === 'student_register' ? 'active' : ''}`}
              onClick={() => {
                setMode('student_register');
                setDepartment('CSE');
                setError('');
                setSuccessMsg('');
              }}
            >
              Student Register
            </button>
            <button
              type="button"
              className={`auth-tab ${mode === 'faculty_register' ? 'active' : ''}`}
              onClick={() => {
                setMode('faculty_register');
                setDepartment('CSE');
                setError('');
                setSuccessMsg('');
              }}
            >
              Faculty Register
            </button>
          </div>

          <h1 style={{ margin: '0 0 6px', fontSize: '1.35rem' }}>
            {mode === 'login'
              ? 'Welcome back to Study Hub'
              : isFacultyRegister
                ? 'Faculty Account Registration'
                : 'Create your Student Account'}
          </h1>
          <p style={{ margin: '0 0 18px', fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
            {mode === 'login'
              ? 'Sign in with your Student, Faculty, or Administrator credentials.'
              : isFacultyRegister
                ? 'Register as Faculty. Administrator approval is required only once for your account login — once approved, your published study materials go live immediately.'
                : 'Join your classmates to share notes, PYQs, and exam prep guides.'}
          </p>

          {error && <div className="alert alert-error" style={{ marginBottom: 14 }}>{error}</div>}
          {successMsg && <div className="alert alert-success" style={{ marginBottom: 14 }}>{successMsg}</div>}

          <form className="form-grid" onSubmit={handleSubmit}>
            {isRegister && (
              <div className="field">
                <label htmlFor="auth-name">Full Name</label>
                <input
                  id="auth-name"
                  className="input"
                  placeholder={isFacultyRegister ? 'e.g., Prof. Kavita Rao' : 'e.g., Riya Verma'}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="auth-email">
                {isFacultyRegister ? 'Faculty Email' : 'College Email'}
              </label>
              <input
                id="auth-email"
                type="email"
                className="input"
                placeholder={isFacultyRegister ? 'faculty@studyhub.edu' : 'student@studyhub.edu'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                className="input"
                placeholder={isRegister ? 'At least 6 characters' : 'Enter password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>

            {mode === 'student_register' && (
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="auth-dept">Department</label>
                  <select
                    id="auth-dept"
                    className="select"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="auth-sem">Semester</label>
                  <select
                    id="auth-sem"
                    className="select"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                  >
                    {SEMESTERS.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {isFacultyRegister && (
              <div className="field">
                <label htmlFor="auth-faculty-dept">Department</label>
                <select
                  id="auth-faculty-dept"
                  className="select"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                >
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ marginTop: 4 }}>
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : isFacultyRegister
                    ? 'Submit Faculty Request'
                    : 'Create Student Account'}
            </button>
          </form>

          <div className="demo-box">
            <strong style={{ display: 'block', marginBottom: 6, color: 'var(--ink)' }}>
              Quick Student Demo Access
            </strong>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={submitting}
                onClick={quickStudentLogin}
              >
                Demo Student (Aarav)
              </button>
              <span style={{ fontSize: '0.76rem', color: 'var(--ink-soft)' }}>
                Administrator signs in directly using their credentials above.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
