import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', username: '', password: '', fullName: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register(form);
      navigate('/');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Đăng ký thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-heading">
        <span className="page-header-eyebrow">Tham gia cộng đồng</span>
        <h1>Đăng ký</h1>
        <p>Tạo tài khoản để chia sẻ và theo dõi thông tin cảnh báo.</p>
      </div>
      <div className="card auth-card">
        {error && <div className="alert alert-error" role="alert" id="register-error">{error}</div>}
        <form onSubmit={handleSubmit} className="auth-form" aria-describedby={error ? 'register-error' : undefined}>
          <div className="form-group">
            <label htmlFor="register-email">Email</label>
            <input id="register-email" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </div>
          <div className="form-group">
            <label htmlFor="register-username">Tên người dùng</label>
            <input id="register-username" type="text" autoComplete="username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
          </div>
          <div className="form-group">
            <label htmlFor="register-full-name">Họ tên <span className="form-optional">Không bắt buộc</span></label>
            <input id="register-full-name" type="text" autoComplete="name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </div>
          <div className="form-group">
            <label htmlFor="register-password">Mật khẩu</label>
            <input id="register-password" type="password" autoComplete="new-password" aria-describedby="password-help" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={6} />
            <p className="form-help" id="password-help">Tối thiểu 6 ký tự.</p>
          </div>
          <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
            {loading ? 'Đang đăng ký...' : 'Đăng ký'}
          </button>
        </form>
        <p className="text-center mt-2 text-muted">
          Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
        </p>
      </div>
    </main>
  );
}
