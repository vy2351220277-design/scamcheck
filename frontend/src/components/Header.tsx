import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { NotificationItem, notificationsApi } from '../api';
import { formatRelativeTime } from '../utils/helpers';
import HeaderSearch from './HeaderSearch';
import ConfirmDialog from './ui/ConfirmDialog';
import './Header.css';

const NOTIFICATION_REFRESH_MS = 60_000;

export default function Header() {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const response = await notificationsApi.get({ limit: 20 });
      setUnreadCount(response.data.data.unreadCount);
      setNotifications(response.data.data.items);
    } catch {
      // Header refresh is best-effort; page-level requests still surface errors.
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      setNotifications([]);
      setNotifOpen(false);
      return;
    }

    void loadNotifications();
    const intervalId = window.setInterval(() => void loadNotifications(), NOTIFICATION_REFRESH_MS);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void loadNotifications();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadNotifications, user]);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const handleBellClick = () => {
    const nextOpen = !notifOpen;
    setNotifOpen(nextOpen);
    if (nextOpen) void loadNotifications();
  };

  const handleNotificationClick = async (notification: NotificationItem) => {
    if (!notification.isRead) {
      try {
        await notificationsApi.markRead(notification.id);
        setNotifications((items) => items.map((item) => (
          item.id === notification.id ? { ...item, isRead: true } : item
        )));
        setUnreadCount((count) => Math.max(0, count - 1));
      } catch {
        await loadNotifications();
      }
    }
    setNotifOpen(false);
    if (notification.entityId) navigate(`/entity/${notification.entityId}`);
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      setNotifications((items) => items.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch {
      await loadNotifications();
    }
  };

  const avatarLetter = (user?.username || user?.email || '?')[0].toUpperCase();

  return (
    <header className="header">
      <div className="container header-inner">
        <Link to="/" className="logo" onClick={() => setMenuOpen(false)}>
          <span className="logo-icon" aria-hidden="true"><img src="/shield.svg" alt="" /></span>
          <span className="logo-text">SCAMCHECK</span>
        </Link>

        <div className="header-search-wrap header-search-wrap-mobile">
          <HeaderSearch onClose={() => setMenuOpen(false)} showClearButton placeholder="Tìm SĐT, STK, email..." />
        </div>

        <button type="button" className="mobile-menu-btn" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'} aria-expanded={menuOpen}>
          {menuOpen ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          )}
        </button>

        <div className={`header-center ${menuOpen ? 'open' : ''}`}>
          <nav className="nav">
            <NavLink to="/" end onClick={() => setMenuOpen(false)}>Trang chủ</NavLink>
            <NavLink to="/report" onClick={() => setMenuOpen(false)}>Đăng thông tin</NavLink>
            <NavLink to="/trending" onClick={() => setMenuOpen(false)}>Nổi bật</NavLink>
            {user && <NavLink to="/watchlist" onClick={() => setMenuOpen(false)}>Theo dõi</NavLink>}
            {isAdmin && <NavLink to="/admin" onClick={() => setMenuOpen(false)}>Admin Dashboard</NavLink>}
          </nav>
          <div className="header-search-wrap header-search-wrap-desktop">
            <HeaderSearch onClose={() => setMenuOpen(false)} />
          </div>
        </div>

        <div className={`header-auth ${menuOpen ? 'open' : ''}`}>
          {user ? (
            <>
              <div className="notif-wrap">
                <button type="button" className="notif-btn" onClick={handleBellClick} aria-label="Thông báo" aria-expanded={notifOpen}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" /></svg>
                  {unreadCount > 0 && <span className="notif-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
                </button>
                {notifOpen && (
                  <div className="notif-dropdown">
                    <div className="notif-heading">
                      <strong>Thông báo</strong>
                      {unreadCount > 0 && (
                        <button type="button" onClick={() => void handleMarkAllRead()}>Đánh dấu tất cả đã đọc</button>
                      )}
                    </div>
                    <div className="notif-list">
                      {notifications.length === 0 ? (
                        <p className="notif-empty">Không có thông báo</p>
                      ) : notifications.map((notification) => (
                        <button
                          type="button"
                          key={notification.id}
                          className={`notif-item ${notification.isRead ? '' : 'unread'}`}
                          onClick={() => void handleNotificationClick(notification)}
                        >
                          <strong>{notification.title}</strong>
                          <p>{notification.message}</p>
                          <time dateTime={notification.createdAt}>{formatRelativeTime(notification.createdAt)}</time>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="user-menu">
                <span className="user-avatar">{avatarLetter}</span>
                <span className="user-name">{user.username}</span>
              </div>
              <button className="btn btn-outline btn-sm" onClick={() => setConfirmLogout(true)}>Đăng xuất</button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-outline btn-sm" onClick={() => setMenuOpen(false)}>Đăng nhập</Link>
              <Link to="/register" className="btn btn-primary btn-sm" onClick={() => setMenuOpen(false)}>Đăng ký</Link>
            </>
          )}
        </div>
        <ConfirmDialog
          open={confirmLogout}
          title="Đăng xuất"
          message="Bạn có chắc muốn đăng xuất khỏi SCAMCHECK?"
          confirmLabel="Đăng xuất"
          onConfirm={() => { setConfirmLogout(false); void handleLogout(); }}
          onCancel={() => setConfirmLogout(false)}
        />
      </div>
    </header>
  );
}
