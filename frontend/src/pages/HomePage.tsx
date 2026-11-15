import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { entitiesApi, ScamEntity, VoteSummary } from '../api';
import EntityCard from '../components/EntityCard';
import { EntityCardSkeleton } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { getErrorMessage } from '../utils/helpers';

export default function HomePage() {
  const [items, setItems] = useState<ScamEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const loadFeed = useCallback(async (pageNum = 1, append = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await entitiesApi.feed({ page: pageNum, limit: 10 });
      const newItems = res.data.data.items;
      setItems((prev) => (append ? [...prev, ...newItems] : newItems));
      setHasMore(res.data.data.pagination.page < res.data.data.pagination.totalPages);
      setPage(pageNum);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadFeed(1); }, [loadFeed]);

  const handleVoteChange = (entityId: number, _voteType: string, summary: VoteSummary | undefined) => {
    setItems((prev) =>
      prev.map((e) => (e.id === entityId ? { ...e, voteSummary: summary } : e))
    );
  };

  return (
    <div className="feed-page">
      <div className="page-header feed-header">
        <div className="page-header-copy">
          <span className="page-header-eyebrow">Cộng đồng cảnh báo</span>
          <h1>Thông tin mới nhất</h1>
          <p>Tra cứu và xem các bản ghi cảnh báo được chia sẻ trên SCAMCHECK.</p>
        </div>
        <Link to="/report" className="btn btn-primary">Đăng cảnh báo</Link>
      </div>

      {items.some((entity) => entity.title.startsWith('[DEMO] ')) && (
        <div className="demo-notice" role="note">
          DỮ LIỆU DEMO — Được tạo để minh họa chức năng hệ thống, không phải cảnh báo đã được xác minh.
        </div>
      )}

      {error && <ErrorState message={error} onRetry={() => loadFeed(1)} />}

      {loading && items.length === 0 && (
        <div className="feed-list">
          {[1, 2, 3].map((i) => <EntityCardSkeleton key={i} />)}
        </div>
      )}

      {!error && !loading && items.length === 0 && (
        <EmptyState
          title="Chưa có cảnh báo nào"
          description="Hãy là người đầu tiên đăng thông tin cảnh báo lừa đảo."
          action={<Link to="/report" className="btn btn-primary">Đăng cảnh báo</Link>}
        />
      )}

      <div className="feed-list">
        {items.map((entity) => (
          <EntityCard
            key={entity.id}
            entity={entity}
            onVoteChange={handleVoteChange}
          />
        ))}
      </div>

      {hasMore && (
        <div className="feed-load-more">
          <button
            className="btn btn-outline"
            onClick={() => loadFeed(page + 1, true)}
            disabled={loading}
          >
            {loading ? 'Đang tải...' : 'Xem thêm'}
          </button>
        </div>
      )}
    </div>
  );
}
