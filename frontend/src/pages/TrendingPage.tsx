import { useState, useEffect, useCallback } from 'react';
import { entitiesApi, ScamEntity } from '../api';
import EntityCard from '../components/EntityCard';
import { EntityCardSkeleton } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { getErrorMessage } from '../utils/helpers';

const SECTIONS = [
  { key: 'votes', icon: '🔥', label: 'Nhiều vote' },
  { key: 'comments', icon: '💬', label: 'Nhiều bình luận' },
  { key: 'reports', icon: '⚠️', label: 'Nhiều báo cáo' },
  { key: 'latest', icon: '🆕', label: 'Mới nhất' },
] as const;

export default function TrendingPage() {
  const [sortBy, setSortBy] = useState<string>('votes');
  const [type, setType] = useState('');
  const [items, setItems] = useState<ScamEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTrending = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await entitiesApi.trending({ sortBy, type: type || undefined, limit: 20 });
      setItems(response.data.data.items);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [sortBy, type]);

  useEffect(() => { void loadTrending(); }, [loadTrending]);

  return (
    <div className="trending-page">
      <h1>🏆 Nổi bật</h1>
      <p className="text-muted mb-2">Thông tin được cộng đồng quan tâm nhiều nhất</p>

      <div className="trending-tabs">
        {SECTIONS.map((s) => (
          <button
            key={s.key}
            className={`trending-tab ${sortBy === s.key ? 'active' : ''}`}
            onClick={() => setSortBy(s.key)}
          >
            {s.icon} {s.label}
          </button>
        ))}
      </div>

      <div className="trending-filters">
        {['', 'PHONE', 'BANK', 'EMAIL'].map((t) => (
          <button
            key={t || 'all'}
            className={`filter-btn ${type === t ? 'active' : ''}`}
            onClick={() => setType(t)}
          >
            {t === '' ? 'Tất cả' : t === 'PHONE' ? '📱 Phone' : t === 'BANK' ? '🏦 Bank' : '📧 Email'}
          </button>
        ))}
      </div>

      {error && <ErrorState message={error} onRetry={() => void loadTrending()} />}

      {loading && (
        <div className="feed-list">
          {[1, 2, 3].map((i) => <EntityCardSkeleton key={i} />)}
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <EmptyState icon="📊" title="Chưa có dữ liệu nổi bật" />
      )}

      <div className="feed-list">
        {items.map((entity) => (
          <EntityCard key={entity.id} entity={entity} />
        ))}
      </div>
    </div>
  );
}
