import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { entitiesApi, ScamEntity } from '../api';
import { detectEntityType } from '../utils/helpers';

interface HeaderSearchProps {
  onClose?: () => void;
  showClearButton?: boolean;
  placeholder?: string;
}

export default function HeaderSearch({ onClose, showClearButton = false, placeholder = 'Tìm SĐT, STK, email...' }: HeaderSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ScamEntity[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    requestIdRef.current += 1;
  }, []);

  const doSearch = (q: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const requestId = ++requestIdRef.current;
    if (q.trim().length < 2) {
      setResults([]);
      setLoading(false);
      setOpen(false);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const type = detectEntityType(q) || undefined;
        const res = await entitiesApi.search(q.trim(), type);
        if (requestId !== requestIdRef.current) return;
        setResults(res.data.data.items);
        setOpen(true);
      } catch {
        if (requestId !== requestIdRef.current) return;
        setResults([]);
      } finally {
        if (requestId === requestIdRef.current) setLoading(false);
      }
    }, 300);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim().length < 2) return;
    onClose?.();
    navigate(`/search?q=${encodeURIComponent(query.trim())}`);
    setOpen(false);
  };

  const handleClear = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    requestIdRef.current += 1;
    setQuery('');
    setResults([]);
    setLoading(false);
    setOpen(false);
  };

  return (
    <div className="header-search" ref={ref}>
      <form className={showClearButton && query ? 'has-clear' : ''} onSubmit={handleSubmit}>
        <input
          type="search"
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            doSearch(e.target.value);
          }}
          onFocus={() => query.length >= 2 && setOpen(true)}
        />
        {showClearButton && query && (
          <button type="button" className="header-search-clear" onClick={handleClear} aria-label="Xóa nội dung tìm kiếm">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        )}
        <button type="submit" className="header-search-btn" aria-label="Tìm kiếm">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </svg>
        </button>
      </form>

      {open && (
        <div className="search-dropdown">
          {loading && <p className="search-dropdown-msg">Đang tìm...</p>}
          {!loading && results.length === 0 && query.length >= 2 && (
            <p className="search-dropdown-msg">Chưa có thông tin cảnh báo.</p>
          )}
          {results.map((r) => (
            <button
              key={r.id}
              className="search-result-item"
              onClick={() => {
                navigate(`/entity/${r.id}`);
                setOpen(false);
                onClose?.();
              }}
            >
              <span className="search-result-value">{r.value}</span>
              <span className="search-result-meta">
                {r.type} · {r.voteSummary?.total ?? 0} vote · {r.status}
              </span>
            </button>
          ))}
          {!loading && results.length > 0 && (
            <button
              className="search-see-all"
              onClick={() => {
                navigate(`/search?q=${encodeURIComponent(query)}`);
                setOpen(false);
                onClose?.();
              }}
            >
              Xem tất cả kết quả →
            </button>
          )}
        </div>
      )}
    </div>
  );
}
