import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { entitiesApi, ScamEntity } from '../api';
import EntityCard from '../components/EntityCard';
import EmptyState from '../components/ui/EmptyState';
import ErrorState from '../components/ui/ErrorState';
import { EntityCardSkeleton } from '../components/ui/Skeleton';
import { detectEntityType, getErrorMessage } from '../utils/helpers';

export default function SearchPage() {
  const [searchParams] = useSearchParams();
  const query = (searchParams.get('q') || '').trim();
  const [results, setResults] = useState<ScamEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadResults = useCallback(async (signal?: AbortSignal) => {
    if (query.length < 2) return;
    setLoading(true);
    setError('');
    try {
      const detectedType = detectEntityType(query) || undefined;
      const response = await entitiesApi.search(query, detectedType, undefined, { signal });
      setResults(response.data.data.items);
    } catch (err) {
      if (signal?.aborted) return;
      setError(getErrorMessage(err, 'Không thể tải kết quả tìm kiếm'));
      setResults([]);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    void loadResults(controller.signal);
    return () => controller.abort();
  }, [loadResults]);

  if (query.length < 2) return <Navigate to="/" replace />;

  return (
    <main className="search-results-page">
      <header className="page-header">
        <div className="page-header-copy">
          <span className="page-header-eyebrow">Kết quả tra cứu</span>
          <h1>“{query}”</h1>
          {!loading && !error && <p>{results.length} kết quả phù hợp. Dùng ô tìm kiếm trên header để tra cứu nội dung khác.</p>}
        </div>
      </header>
      {error && <ErrorState message={error} onRetry={() => void loadResults()} />}
      {loading && !error && <div className="search-results" aria-label="Đang tải kết quả tìm kiếm"><EntityCardSkeleton /><EntityCardSkeleton /></div>}
      {!loading && !error && results.length === 0 && <EmptyState icon="?" title="Chưa có thông tin cảnh báo" description="Không tìm thấy dữ liệu phù hợp với nội dung bạn vừa tra cứu." action={<Link to="/report" className="btn btn-primary">Đăng cảnh báo mới</Link>} />}
      {!loading && !error && results.length > 0 && <div className="search-results">{results.map((entity) => <EntityCard key={entity.id} entity={entity} showVoteButtons={false} />)}</div>}
    </main>
  );
}
