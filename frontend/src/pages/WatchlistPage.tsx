import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { entitiesApi, watchlistApi, WatchlistItem } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage, STATUS_LABELS, TYPE_LABELS } from '../utils/helpers';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';

const riskLevelLabels = {
  LOW: 'Thấp',
  MEDIUM: 'Đáng chú ý',
  HIGH: 'Cao',
  VERY_HIGH: 'Rất cao',
};

export default function WatchlistPage() {
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [removingId, setRemovingId] = useState<number | null>(null);

  const loadWatchlist = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const response = await watchlistApi.get({ limit: 50 });
      setItems(response.data.data.items);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể tải danh sách theo dõi'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) void loadWatchlist();
    else if (!authLoading) setLoading(false);
  }, [authLoading, loadWatchlist, user]);

  const handleUnfollow = async (entityId: number) => {
    setRemovingId(entityId);
    try {
      await entitiesApi.unfollow(entityId);
      setItems((current) => current.filter((item) => item.entity.id !== entityId));
      showToast('Đã bỏ theo dõi', 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể bỏ theo dõi'), 'error');
    } finally {
      setRemovingId(null);
    }
  };

  if (authLoading) return <Skeleton height="180px" />;
  if (!user) return <Navigate to="/login" replace />;
  if (loading) return <div className="watchlist-loading" aria-label="Đang tải danh sách theo dõi"><Skeleton height="38px" width="260px" /><div className="watchlist-grid"><Skeleton height="260px" /><Skeleton height="260px" /></div></div>;
  if (error) return <ErrorState message={error} onRetry={loadWatchlist} />;

  return (
    <section className="watchlist-page">
      <div className="watchlist-heading">
        <div>
          <h1>Danh sách theo dõi</h1>
          <p className="text-muted">Các thông tin bạn muốn nhận cập nhật quan trọng.</p>
        </div>
        <span className="badge badge-status">{items.length} thông tin</span>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon="+"
          title="Chưa có thông tin đang theo dõi"
          description="Tìm kiếm hoặc mở trang chi tiết, sau đó chọn Theo dõi để nhận các cập nhật quan trọng."
          action={<Link className="btn btn-primary" to="/">Tra cứu trên trang chủ</Link>}
        />
      ) : (
        <div className="watchlist-grid">
          {items.map(({ id, entity }) => (
            <article className="card watchlist-card" key={id}>
              <Link className="watchlist-card-link" to={`/entity/${entity.id}`} aria-label={`Mở chi tiết ${entity.value}`}>
                <div className="entity-badges">
                  <span className={`badge badge-${entity.type.toLowerCase()}`}>{TYPE_LABELS[entity.type]}</span>
                  <span className={`badge badge-${entity.severity.toLowerCase()}`}>Rủi ro {entity.severity}</span>
                  <span className="badge badge-status">{STATUS_LABELS[entity.status]}</span>
                </div>
                <div className="watchlist-entity-copy">
                  <strong>{entity.value}</strong>
                  <span>{entity.title}</span>
                </div>
                <div className="watchlist-risk">
                  <span>Điểm cảnh báo</span>
                  <strong>{entity.riskScore ?? 0}<small>/100</small></strong>
                  {entity.riskLevel && <span className={`risk-level-label risk-${entity.riskLevel.toLowerCase().replace('_', '-')}`}>{riskLevelLabels[entity.riskLevel]}</span>}
                </div>
              </Link>
              <div className="watchlist-actions">
                <Link className="btn btn-outline" to={`/entity/${entity.id}`}>Xem chi tiết</Link>
                <button
                  type="button"
                  className="btn btn-secondary-danger"
                  disabled={removingId === entity.id}
                  onClick={() => void handleUnfollow(entity.id)}
                >
                  {removingId === entity.id ? 'Đang xử lý...' : 'Bỏ theo dõi'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
