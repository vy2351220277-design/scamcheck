import { Outlet } from 'react-router-dom';
import Header from './Header';
import './Layout.css';

export default function Layout() {
  return (
    <div className="layout">
      <Header />
      <main className="main">
        <div className="container">
          <Outlet />
        </div>
      </main>
      <footer className="footer">
        <div className="container text-center text-muted">
          SCAMCHECK &copy; 2026 — Xây dựng trang thông tin cảnh báo lừa đảo
        </div>
      </footer>
    </div>
  );
}
