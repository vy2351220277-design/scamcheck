import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { adminApi, aiCollectorApi, AiCollectorRunResult, AiCollectorStatus, AiDataItem } from '../api';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { getErrorMessage } from '../utils/helpers';
import { normalizeAiAnalysis, safeHttpUrl } from '../utils/contentSafety';
import { getAiCollectorErrorMessage, parseAdminAiDataResponse, parseAiCollectorStatusResponse } from '../utils/aiCollectorErrors';
import AiAnalyticsPanel from '../components/admin/AiAnalyticsPanel';

interface Dashboard {
  totalUsers: number;
  totalEntities: number;
  pendingEntities: number;
  totalReports: number;
  pendingReports: number;
  totalComments: number;
  pendingAiData: number;
}

const dashboardLabels: Record<keyof Dashboard, string> = {
  totalUsers: 'Tổng người dùng',
  totalEntities: 'Tổng thông tin',
  pendingEntities: 'Thông tin chờ duyệt',
  totalReports: 'Tổng báo cáo',
  pendingReports: 'Báo cáo chờ duyệt',
  totalComments: 'Tổng bình luận',
  pendingAiData: 'Dữ liệu AI chờ duyệt',
};

export default function AdminPage() {
  const { isAdmin, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [tab, setTab] = useState(location.pathname === '/admin/ai-data' ? 'ai-data' : location.pathname === '/admin/ai-analytics' ? 'ai-analytics' : 'dashboard');
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [entities, setEntities] = useState<Record<string, unknown>[]>([]);
  const [reports, setReports] = useState<Record<string, unknown>[]>([]);
  const [aiData, setAiData] = useState<AiDataItem[]>([]);
  const [aiStatus, setAiStatus] = useState<AiCollectorStatus | null>(null);
  const [aiCounts, setAiCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiStatusError, setAiStatusError] = useState('');
  const [aiFilter, setAiFilter] = useState('');
  const [scanLoading, setScanLoading] = useState(false);
  const [scanResult, setScanResult] = useState<AiCollectorRunResult | null>(null);
  const aiLoadRequestId = useRef(0);
  const scanInFlight = useRef(false);
  const [selectedAiData, setSelectedAiData] = useState<AiDataItem | null>(null);
  const [pendingAction, setPendingAction] = useState<{ id: number; action: 'approve' | 'reject' } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [reviewActionKey, setReviewActionKey] = useState('');
  const [reviewError, setReviewError] = useState('');

  useEffect(() => {
    if (!authLoading && !isAdmin) navigate('/login');
  }, [isAdmin, authLoading, navigate]);

  useEffect(() => {
    setTab(location.pathname === '/admin/ai-data' ? 'ai-data' : location.pathname === '/admin/ai-analytics' ? 'ai-analytics' : 'dashboard');
  }, [location.pathname]);

  useEffect(() => {
    if (!isAdmin) return;
    if (tab === 'dashboard') {
      adminApi.dashboard().then((res) => setDashboard(res.data.data));
    } else if (tab === 'entities') {
      adminApi.getEntities({ status: 'PENDING' }).then((res) => setEntities(res.data.data.items));
    } else if (tab === 'reports') {
      adminApi.getReports({ status: 'PENDING' }).then((res) => setReports(res.data.data.items));
    } else if (tab === 'ai-data') loadAiData();
  }, [tab, isAdmin, aiFilter]);

  const loadAiData = async (filter = aiFilter) => {
    const requestId = ++aiLoadRequestId.current;
    setAiLoading(true);
    setAiError('');
    setAiStatusError('');
    try {
      const params: Record<string, string> = { limit: '50' };
      if (filter) params.status = filter;
      const dataRes = await adminApi.getAiData(params);
      const { items } = parseAdminAiDataResponse(dataRes);
      if (requestId !== aiLoadRequestId.current) return;
      setAiData(items);

      const [pendingRes, approvedRes, rejectedRes, statusRes] = await Promise.allSettled([
        adminApi.getAiData({ status: 'PENDING', limit: '1' }),
        adminApi.getAiData({ status: 'APPROVED', limit: '1' }),
        adminApi.getAiData({ status: 'REJECTED', limit: '1' }),
        aiCollectorApi.getStatus(),
      ]);
      if (requestId !== aiLoadRequestId.current) return;

      const countResults = [pendingRes, approvedRes, rejectedRes];
      const countKeys = ['pending', 'approved', 'rejected'] as const;
      const countErrors: string[] = [];
      countResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          try {
            const count = parseAdminAiDataResponse(result.value).total;
            setAiCounts((previous) => ({ ...previous, [countKeys[index]]: count }));
          } catch (error) {
            countErrors.push(getAiCollectorErrorMessage(error, 'Không đọc được thống kê dữ liệu AI.'));
          }
        } else {
          countErrors.push(getAiCollectorErrorMessage(result.reason, 'Không tải được thống kê dữ liệu AI.'));
        }
      });

      if (statusRes.status === 'fulfilled') {
        try {
          setAiStatus(parseAiCollectorStatusResponse(statusRes.value));
        } catch (error) {
          countErrors.push(getAiCollectorErrorMessage(error, 'Không đọc được trạng thái AI Collector.'));
        }
      } else {
        countErrors.push(getAiCollectorErrorMessage(statusRes.reason, 'Không tải được trạng thái AI Collector.'));
      }
      if (countErrors.length > 0) setAiStatusError(Array.from(new Set(countErrors)).join(' '));
    } catch (error) {
      if (requestId === aiLoadRequestId.current) {
        setAiError(getAiCollectorErrorMessage(error, 'Không thể tải dữ liệu AI.'));
      }
    } finally {
      if (requestId === aiLoadRequestId.current) setAiLoading(false);
    }
  };

  const handleEntityAction = async (id: number, status: string) => {
    if (reviewActionKey) return;
    setReviewActionKey(`entity-${id}-${status}`);
    setReviewError('');
    try {
      await adminApi.updateEntityStatus(id, { status });
      setEntities((prev) => prev.filter((e) => e.id !== id));
    } catch (error) {
      setReviewError(getErrorMessage(error, 'Không thể cập nhật entity'));
    } finally {
      setReviewActionKey('');
    }
  };

  const handleReportAction = async (id: number, status: string) => {
    if (reviewActionKey) return;
    setReviewActionKey(`report-${id}-${status}`);
    setReviewError('');
    try {
      await adminApi.updateReportStatus(id, status);
      setReports((prev) => prev.filter((r) => r.id !== id));
    } catch (error) {
      setReviewError(getErrorMessage(error, 'Không thể cập nhật báo cáo'));
    } finally {
      setReviewActionKey('');
    }
  };

  const confirmAiAction = async () => {
    if (!pendingAction || actionLoading) return;
    const action = pendingAction;
    setActionLoading(true);
    setActionError('');
    setActionMessage('');
    try {
      if (action.action === 'approve') await adminApi.approveAiData(action.id);
      else await adminApi.rejectAiData(action.id);
      setActionMessage(action.action === 'approve' ? 'Đã duyệt dữ liệu AI.' : 'Đã từ chối dữ liệu AI.');
      setPendingAction(null);
      await loadAiData();
    } catch (error) {
      setActionError(getErrorMessage(error, 'Không thể cập nhật dữ liệu AI'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleManualScan = async () => {
    if (!isAdmin || scanInFlight.current) return;
    scanInFlight.current = true;
    setScanLoading(true);
    setAiError('');
    setAiStatusError('');
    setActionMessage('');
    try {
      const response = await aiCollectorApi.run();
      const result = response.data?.data;
      if (!result || !result.stats || !result.summary) {
        throw new Error('API trả về kết quả quét không đúng định dạng.');
      }
      setScanResult(result);
      setActionMessage('Đã hoàn tất quét dữ liệu. Danh sách bên dưới đã được cập nhật.');
      await loadAiData();
    } catch (error) {
      setAiError(getAiCollectorErrorMessage(error, 'Không thể chạy AI Collector.'));
    } finally {
      scanInFlight.current = false;
      setScanLoading(false);
    }
  };

  if (authLoading) return <div className="admin-loading" aria-label="Đang tải trang quản trị"><Skeleton height="42px" width="280px" /><Skeleton height="120px" className="mt-2" /></div>;

  const tabs = [
    { key: 'dashboard', label: 'Tổng quan' },
    { key: 'entities', label: 'Entities chờ duyệt' },
    { key: 'reports', label: 'Báo cáo chờ duyệt' },
    { key: 'ai-data', label: 'Dữ liệu AI' },
    { key: 'ai-analytics', label: 'Phân tích AI' },
  ];
  const visibleAiData = aiData.map((item) => ({
    ...item,
    safeAiAnalysis: normalizeAiAnalysis(item.aiAnalysis),
    safeSourceUrl: safeHttpUrl(item.sourceUrl),
  }));
  const selectedAiAnalysis = normalizeAiAnalysis(selectedAiData?.aiAnalysis);
  const selectedSourceUrl = safeHttpUrl(selectedAiData?.sourceUrl);

  return (
    <main className="admin-page">
      <header className="admin-page-header">
        <div><span className="page-header-eyebrow">Khu vực quản trị</span><h1>Admin Dashboard</h1><p>Kiểm duyệt thông tin và theo dõi trạng thái hệ thống.</p></div>
      </header>

      <nav className="admin-tabs" aria-label="Các khu vực quản trị">
        {tabs.map((t) => (
          <button
            type="button"
            key={t.key}
            className={`admin-tab ${tab === t.key ? 'active' : ''}`}
            aria-current={tab === t.key ? 'page' : undefined}
            onClick={() => { setTab(t.key); navigate(t.key === 'ai-data' ? '/admin/ai-data' : t.key === 'ai-analytics' ? '/admin/ai-analytics' : '/admin'); }}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'dashboard' && dashboard && (
        <section className="admin-section" aria-labelledby="dashboard-title">
          <div className="admin-section-heading"><div><h2 id="dashboard-title">Tổng quan hệ thống</h2><p>Số liệu hiện tại của nội dung và hoạt động kiểm duyệt.</p></div></div>
          <div className="admin-stat-grid">
          {(Object.entries(dashboard) as [keyof Dashboard, number][]).map(([key, value]) => (
            <div key={key} className="card admin-stat-card">
              <strong>{value}</strong>
              <span>{dashboardLabels[key]}</span>
            </div>
          ))}
          </div>
        </section>
      )}

      {tab === 'entities' && (
        <section className="admin-section" aria-labelledby="entities-review-title">
          <div className="admin-section-heading"><div><h2 id="entities-review-title">Thông tin chờ duyệt</h2><p>Kiểm tra nội dung trước khi xác minh hoặc từ chối.</p></div><span className="section-count">{entities.length}</span></div>
          {reviewError && <div className="alert alert-error" role="alert">{reviewError}</div>}
          {entities.length === 0 ? (
            <EmptyState icon="✓" title="Không có thông tin chờ duyệt" description="Hàng đợi kiểm duyệt hiện đã được xử lý." />
          ) : (
            <div className="admin-review-list">{entities.map((e) => (
              <article key={e.id as number} className="card admin-review-card">
                <div className="admin-review-content">
                  <div className="admin-review-meta"><span className={`badge badge-${String(e.type).toLowerCase()}`}>{e.type as string}</span><span className="badge badge-status">Chờ duyệt</span></div>
                  <h3>{e.value as string}</h3>
                  <p className="admin-review-title">{e.title as string}</p>
                  <p className="admin-review-description">{e.description as string}</p>
                </div>
                <div className="admin-review-actions">
                  <button type="button" className="btn btn-success" disabled={Boolean(reviewActionKey)} onClick={() => void handleEntityAction(e.id as number, 'VERIFIED')}>{reviewActionKey === `entity-${e.id}-VERIFIED` ? 'Đang xử lý...' : 'Duyệt'}</button>
                  <button type="button" className="btn btn-secondary-danger" disabled={Boolean(reviewActionKey)} onClick={() => void handleEntityAction(e.id as number, 'REJECTED')}>{reviewActionKey === `entity-${e.id}-REJECTED` ? 'Đang xử lý...' : 'Từ chối'}</button>
                </div>
              </article>
            ))}</div>
          )}
        </section>
      )}

      {tab === 'reports' && (
        <section className="admin-section" aria-labelledby="reports-review-title">
          <div className="admin-section-heading"><div><h2 id="reports-review-title">Báo cáo chờ duyệt</h2><p>Đánh giá báo cáo do cộng đồng gửi lên.</p></div><span className="section-count">{reports.length}</span></div>
          {reviewError && <div className="alert alert-error" role="alert">{reviewError}</div>}
          {reports.length === 0 ? (
            <EmptyState icon="✓" title="Không có báo cáo chờ duyệt" description="Hàng đợi báo cáo hiện đã được xử lý." />
          ) : (
            <div className="admin-review-list">{reports.map((r) => (
              <article key={r.id as number} className="card admin-review-card">
                <div className="admin-review-content">
                  <div className="admin-review-meta"><span className="badge badge-status">Báo cáo chờ duyệt</span></div>
                  <h3>{r.title as string}</h3>
                  <p className="admin-review-description">{r.content as string}</p>
                </div>
                <div className="admin-review-actions">
                  <button type="button" className="btn btn-success" disabled={Boolean(reviewActionKey)} onClick={() => void handleReportAction(r.id as number, 'APPROVED')}>{reviewActionKey === `report-${r.id}-APPROVED` ? 'Đang xử lý...' : 'Duyệt'}</button>
                  <button type="button" className="btn btn-secondary-danger" disabled={Boolean(reviewActionKey)} onClick={() => void handleReportAction(r.id as number, 'REJECTED')}>{reviewActionKey === `report-${r.id}-REJECTED` ? 'Đang xử lý...' : 'Từ chối'}</button>
                </div>
              </article>
            ))}</div>
          )}
        </section>
      )}

      {tab === 'ai-data' && (
        <section className="ai-admin-page">
          <div className="ai-admin-heading">
            <div><h2>AI Collector</h2><p className="text-muted">Duyệt dữ liệu thu thập trước khi công khai.</p></div>
            <div className="ai-collector-actions"><button type="button" className="btn btn-primary" onClick={() => void handleManualScan()} disabled={scanLoading || aiLoading || Boolean(aiStatus?.isRunning)}>{scanLoading || aiStatus?.isRunning ? 'Đang quét...' : 'Quét dữ liệu ngay'}</button><button type="button" className="btn btn-outline" onClick={() => void loadAiData()} disabled={aiLoading || scanLoading}>Làm mới</button></div>
          </div>
          {aiStatus && <div className={`collector-mode-callout collector-mode-${aiStatus.mode.toLowerCase()}`}><div><span className="collector-mode-label">Chế độ Collector</span><strong>{aiStatus.mode}</strong></div><p>{aiStatus.mode === 'MOCK' ? 'Collector hiện đang chạy với dữ liệu mô phỏng.' : 'Collector đang sử dụng các nguồn website công khai.'}</p><small>Nguồn cấu hình: {aiStatus.configuredSource}</small></div>}
          {aiStatus && <div className="ai-stat-grid">
            {[
              ['Lần chạy gần nhất', aiStatus.lastRun ? new Date(aiStatus.lastRun).toLocaleString('vi-VN') : 'Chưa chạy'],
              ['Lần chạy tiếp theo', aiStatus.nextRun ? new Date(aiStatus.nextRun).toLocaleString('vi-VN') : 'Chưa đặt lịch'],
              ['Trạng thái Collector', aiStatus.isRunning ? 'Đang chạy' : 'Đã dừng'],
              ['Đã thu thập', aiStatus.collectedCount], ['Dữ liệu trùng', aiStatus.duplicateCount],
              ['Chờ duyệt', aiCounts.pending], ['Đã duyệt', aiCounts.approved], ['Đã từ chối', aiCounts.rejected],
            ].map(([label, value]) => <div className="ai-stat card" key={label as string}><span>{label}</span><strong>{String(value)}</strong></div>)}
          </div>}
          <div className="ai-toolbar card">
            <label htmlFor="ai-status-filter">Trạng thái</label>
            <select id="ai-status-filter" value={aiFilter} onChange={(event) => setAiFilter(event.target.value)}>
              <option value="">Tất cả</option><option value="PENDING">PENDING</option><option value="APPROVED">APPROVED</option><option value="REJECTED">REJECTED</option>
            </select>
          </div>
          {actionMessage && <div className="alert alert-success">{actionMessage}</div>}
          {aiError && <div className="alert alert-error" role="alert">{aiError}<button type="button" className="btn btn-outline" onClick={() => void loadAiData()} disabled={aiLoading}>Thử lại</button></div>}
          {aiStatusError && <div className="alert alert-error" role="alert">{aiStatusError}<button type="button" className="btn btn-outline" onClick={() => void loadAiData()} disabled={aiLoading}>Thử lại</button></div>}
          {aiLoading && <div className="ai-data-list"><div className="card"><Skeleton height="28px" /><Skeleton height="80px" className="mt-1" /></div><div className="card"><Skeleton height="28px" /><Skeleton height="80px" className="mt-1" /></div></div>}
          {scanResult && <section className="collector-run-result card" aria-labelledby="collector-result-title"><div className="admin-section-heading"><div><h3 id="collector-result-title">Kết quả lần quét gần nhất</h3><p>Collector đã hoàn tất và đồng bộ lại dữ liệu kiểm duyệt.</p></div><span className={`badge ${scanResult.stats.mode === 'LIVE' ? 'badge-low' : 'badge-status'}`}>{scanResult.stats.mode}</span></div><div className="collector-result-grid">{[
            ['Nguồn', scanResult.summary.sourceCount],
            ['Thu thập', scanResult.summary.collectedCount],
            ['Trích xuất', scanResult.summary.extractedCount],
            ['Liên quan', scanResult.summary.relevantCount],
            ['Trang tải được', scanResult.summary.pagesSucceeded],
            ['Trang lỗi', scanResult.summary.pagesFailed],
            ['Độ tin cậy thấp', scanResult.summary.lowConfidenceCount],
            ['Mới chờ duyệt', scanResult.summary.savedCount],
            ['Trùng lặp', scanResult.summary.duplicateCount],
            ['Lỗi bản ghi', scanResult.summary.errorCount],
            ['Bỏ qua', scanResult.summary.skippedCount],
          ].map(([label, value]) => <div key={label as string}><strong>{String(value)}</strong><span>{label}</span></div>)}</div>{(scanResult.summary.failedSources.length > 0 || scanResult.summary.unavailableSources.length > 0) && <div className="collector-source-notes">{scanResult.summary.failedSources.length > 0 && <p><strong>Nguồn lỗi:</strong> {scanResult.summary.failedSources.map((source) => source.source).join(', ')}</p>}{scanResult.summary.unavailableSources.length > 0 && <p><strong>Không có dữ liệu khả dụng:</strong> {scanResult.summary.unavailableSources.map((source) => source.source).join(', ')}</p>}</div>}{scanResult.summary.savedCount === 0 && <p className="collector-no-new">Không có bản ghi mới. Kết quả trên cho biết dữ liệu trùng, không liên quan hoặc nguồn chưa khả dụng.</p>}</section>}
          {!aiLoading && !aiError && visibleAiData.length === 0 && <EmptyState icon="✓" title={aiFilter ? 'Không có dữ liệu AI phù hợp' : 'Chưa có dữ liệu AI'} description={aiFilter ? 'Hãy chọn trạng thái khác hoặc làm mới dữ liệu.' : 'Dữ liệu AI mới sẽ xuất hiện tại đây sau khi được thu thập.'} />}
          {!aiLoading && <div className="ai-data-list">{visibleAiData.map((item) => <article className="card ai-data-card" key={item.id}>
            <div className="ai-data-top"><div><span className={`badge badge-${item.type.toLowerCase()}`}>{item.type}</span><span className={`badge badge-${item.aiScore.toLowerCase()}`}>{item.aiScore}</span><span className="badge badge-status">{item.status}</span></div><time className="text-muted">{new Date(item.collectedAt).toLocaleString('vi-VN')}</time></div>
            <h3>{item.value}</h3><p className="ai-data-content">{item.content}</p>
            {item.safeAiAnalysis && <div className="ai-detail"><p><strong>Scam Type:</strong> {item.safeAiAnalysis.scamType}</p><p><strong>Lý do:</strong> {item.safeAiAnalysis.reasons.length ? item.safeAiAnalysis.reasons.join(' · ') : 'Không đủ ngữ cảnh để xác định'}</p><p><strong>Độ tin cậy của phân tích:</strong> {item.safeAiAnalysis.confidence}%</p></div>}
            <div className="ai-data-meta"><span><strong>Source:</strong> {item.source}</span>{item.safeSourceUrl ? <a href={item.safeSourceUrl} target="_blank" rel="noreferrer">Mở source URL ↗</a> : item.sourceUrl ? <span>{item.sourceUrl}</span> : null}</div>
            <div className="ai-data-actions"><button type="button" className="btn btn-outline" onClick={() => setSelectedAiData(item)} disabled={actionLoading}>Xem</button>{item.status === 'PENDING' && <><button type="button" className="btn btn-success" disabled={actionLoading} onClick={() => setPendingAction({ id: item.id, action: 'approve' })}>Duyệt</button><button type="button" className="btn btn-secondary-danger" disabled={actionLoading} onClick={() => setPendingAction({ id: item.id, action: 'reject' })}>Từ chối</button></>}</div>
          </article>)}</div>}
          <Modal open={Boolean(selectedAiData)} onClose={() => setSelectedAiData(null)} title="Chi tiết dữ liệu AI" size="lg">{selectedAiData && <div className="ai-detail"><p><strong>{selectedAiData.type}</strong> · {selectedAiData.value}</p><p><strong>AI Score:</strong> {selectedAiData.aiScore} · <strong>Status:</strong> {selectedAiData.status}</p><p>{selectedAiData.content}</p>{selectedAiAnalysis && <><p><strong>Scam Type:</strong> {selectedAiAnalysis.scamType}</p><p><strong>Reasons:</strong></p><ul>{selectedAiAnalysis.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul><p><strong>Evidence:</strong></p><ul>{selectedAiAnalysis.evidenceSnippets.map((snippet) => <li key={snippet}>{snippet}</li>)}</ul><p><strong>Độ tin cậy của phân tích:</strong> {selectedAiAnalysis.confidence}%</p></>}<p><strong>Source:</strong> {selectedAiData.source}</p>{selectedSourceUrl ? <a href={selectedSourceUrl} target="_blank" rel="noreferrer">{selectedAiData.sourceUrl}</a> : selectedAiData.sourceUrl ? <span>{selectedAiData.sourceUrl}</span> : null}<p className="text-muted">Collected: {new Date(selectedAiData.collectedAt).toLocaleString('vi-VN')}</p></div>}</Modal>
          <ConfirmDialog open={Boolean(pendingAction)} title={pendingAction?.action === 'approve' ? 'Duyệt dữ liệu AI?' : 'Từ chối dữ liệu AI?'} message={pendingAction?.action === 'approve' ? 'Dữ liệu được duyệt có thể tạo entity và xuất hiện công khai trên Feed/Search.' : 'Dữ liệu bị từ chối sẽ không xuất hiện công khai.'} confirmLabel={actionLoading ? 'Đang xử lý...' : pendingAction?.action === 'approve' ? 'Duyệt' : 'Từ chối'} onConfirm={confirmAiAction} onCancel={() => { if (!actionLoading) setPendingAction(null); }} danger={pendingAction?.action === 'reject'} loading={actionLoading} />
          {actionError && <div className="alert alert-error" role="alert">{actionError}</div>}
        </section>
      )}
      {tab === 'ai-analytics' && <AiAnalyticsPanel />}
    </main>
  );
}
