import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminAiAnalytics, adminApi } from '../../api';
import EmptyState from '../ui/EmptyState';
import ErrorState from '../ui/ErrorState';
import { Skeleton } from '../ui/Skeleton';
import { formatAnalyticsPercentage, safePercentage, timelineBarHeight } from '../../utils/adminAnalytics';
import { getErrorMessage } from '../../utils/helpers';

const entityLabels: Record<string, string> = { PHONE: 'Số điện thoại', BANK: 'Tài khoản ngân hàng', EMAIL: 'Email' };
const scamLabels: Record<string, string> = {
  PHISHING: 'Phishing',
  BANK_IMPERSONATION: 'Giả danh ngân hàng',
  POLICE_IMPERSONATION: 'Giả danh công an',
  INVESTMENT_SCAM: 'Lừa đảo đầu tư',
  JOB_SCAM: 'Lừa đảo tuyển dụng',
  SHOPPING_SCAM: 'Lừa đảo mua bán',
  PRIZE_SCAM: 'Trúng thưởng giả',
  ROMANCE_SCAM: 'Lừa đảo tình cảm',
  SMS_SCAM: 'Tin nhắn lừa đảo',
  OTHER: 'Khác',
};
const riskLabels: Record<string, string> = { LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao', VERY_HIGH: 'Rất cao' };

function DistributionBars({ items }: { items: Array<{ key: string; label: string; count: number; percentage: number }> }) {
  return (
    <div className="analytics-bars">
      {items.map((item) => (
        <div className="analytics-bar-row" key={item.key}>
          <div className="analytics-bar-meta"><span>{item.label}</span><strong>{item.count}</strong></div>
          <div className="analytics-bar-track" aria-label={`${item.label}: ${item.count}, ${formatAnalyticsPercentage(item.percentage)}`}>
            <span style={{ width: `${safePercentage(item.percentage)}%` }} />
          </div>
          <small>{formatAnalyticsPercentage(item.percentage)}</small>
        </div>
      ))}
    </div>
  );
}

function formatDateTime(value: string | null) {
  return value ? new Date(value).toLocaleString('vi-VN') : 'Chưa có';
}

export default function AiAnalyticsPanel() {
  const [days, setDays] = useState<7 | 30>(7);
  const [data, setData] = useState<AdminAiAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await adminApi.analytics(days);
      setData(response.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể tải phân tích AI'));
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => { void load(); }, [load]);

  const timelineMaximum = useMemo(
    () => Math.max(0, ...(data?.timeline.points.map((point) => point.created) || [])),
    [data]
  );

  if (loading && !data) {
    return <section className="analytics-loading" aria-label="Đang tải phân tích AI"><Skeleton height="110px" /><div className="analytics-chart-grid"><Skeleton height="280px" /><Skeleton height="280px" /></div></section>;
  }
  if (error && !data) return <ErrorState title="Không thể tải phân tích AI" message={error} onRetry={() => void load()} />;
  if (!data) return null;

  const summaryCards = [
    ['Tổng dữ liệu AI', data.summary.totalStored],
    ['Chờ duyệt', data.summary.pending],
    ['Đã duyệt', data.summary.approved],
    ['Đã từ chối', data.summary.rejected],
    ['Tỷ lệ đã duyệt trên tổng dữ liệu', formatAnalyticsPercentage(data.summary.approvedShareOfTotal)],
    ['Tỷ lệ chấp nhận sau kiểm duyệt', formatAnalyticsPercentage(data.summary.processedApprovalRate)],
  ];
  const scamItems = [
    ...data.scamTypes.map((item) => ({ key: item.type, label: scamLabels[item.type] || item.type, count: item.count, percentage: item.percentage })),
    {
      key: 'UNCLASSIFIED',
      label: 'Chưa phân loại',
      count: data.unclassifiedScamTypeCount,
      percentage: data.summary.totalStored ? (data.unclassifiedScamTypeCount / data.summary.totalStored) * 100 : 0,
    },
  ];

  return (
    <section className="ai-analytics-page" aria-labelledby="ai-analytics-title">
      <div className="ai-admin-heading">
        <div><h2 id="ai-analytics-title">Phân tích AI</h2><p className="text-muted">Số liệu hiện tại trong database và trạng thái collector của process đang chạy.</p></div>
        <button type="button" className="btn btn-outline" onClick={() => void load()} disabled={loading}>{loading ? 'Đang tải...' : 'Làm mới'}</button>
      </div>

      {error && <div className="alert alert-error">{error}<button type="button" className="btn btn-outline" onClick={() => void load()}>Thử lại</button></div>}
      {data.summary.totalStored === 0 && <EmptyState icon="○" title="Chưa có dữ liệu AI" description="Dashboard sẽ tự cập nhật khi collector ghi nhận dữ liệu phù hợp." />}

      <div className="analytics-summary-grid">
        {summaryCards.map(([label, value]) => <article className="card analytics-summary-card" key={label as string}><span>{label}</span><strong>{String(value)}</strong></article>)}
      </div>

      <div className="analytics-chart-grid">
        <article className="card analytics-panel">
          <div className="analytics-panel-heading"><div><h3>Loại dữ liệu</h3><p>Database current state</p></div></div>
          <DistributionBars items={data.entityTypes.map((item) => ({ key: item.type, label: entityLabels[item.type] || item.type, count: item.count, percentage: item.percentage }))} />
        </article>
        <article className="card analytics-panel">
          <div className="analytics-panel-heading"><div><h3>Mức độ cảnh báo</h3><p>Chỉ VERIFIED ScamEntity · tính bằng Risk Score hiện tại</p></div></div>
          <DistributionBars items={data.riskLevels.map((item) => ({ key: item.level, label: riskLabels[item.level] || item.level, count: item.count, percentage: item.percentage }))} />
        </article>
        <article className="card analytics-panel analytics-panel-wide">
          <div className="analytics-panel-heading"><div><h3>Loại cảnh báo</h3><p>Từ AI analysis hiện có; dữ liệu null hoặc không hợp lệ được tách riêng.</p></div></div>
          <DistributionBars items={scamItems} />
        </article>
      </div>

      <article className="card analytics-panel analytics-panel-wide">
        <div className="analytics-panel-heading">
          <div><h3>Dữ liệu AI được ghi nhận theo ngày</h3><p>Theo createdAt ({data.timeline.timezone}) · trạng thái là trạng thái hiện tại của dữ liệu được tạo trong ngày.</p></div>
          <div className="analytics-range" aria-label="Khoảng thời gian">
            {([7, 30] as const).map((value) => <button type="button" key={value} className={days === value ? 'active' : ''} aria-pressed={days === value} onClick={() => setDays(value)} disabled={loading}>{value} ngày</button>)}
          </div>
        </div>
        <div className="analytics-timeline-scroll">
          <div className="analytics-timeline" style={{ gridTemplateColumns: `repeat(${data.timeline.points.length}, minmax(42px, 1fr))` }}>
            {data.timeline.points.map((point) => (
              <div className="analytics-timeline-day" key={point.date} title={`Tạo: ${point.created}; hiện tại PENDING: ${point.currentPending}, APPROVED: ${point.currentApproved}, REJECTED: ${point.currentRejected}`}>
                <strong>{point.created}</strong>
                <div className="analytics-timeline-track"><span style={{ height: `${timelineBarHeight(point.created, timelineMaximum)}%` }} /></div>
                <time dateTime={point.date}>{new Date(`${point.date}T00:00:00Z`).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}</time>
              </div>
            ))}
          </div>
        </div>
      </article>

      <article className="card analytics-panel analytics-panel-wide">
        <div className="analytics-panel-heading"><div><h3>AI records hiện tại theo nguồn</h3><p>Mỗi provider được tính một lần trên mỗi stored record; đây không phải crawler history.</p></div></div>
        {data.sources.length === 0 ? <p className="text-muted">Chưa có dữ liệu nguồn.</p> : <div className="analytics-table-scroll"><table className="analytics-source-table"><thead><tr><th>Nguồn</th><th>Tổng</th><th>Pending</th><th>Approved</th><th>Rejected</th><th>Đã duyệt / tổng</th><th>Chấp nhận sau kiểm duyệt</th></tr></thead><tbody>{data.sources.map((source) => <tr key={source.source}><th scope="row">{source.source}</th><td>{source.total}</td><td>{source.pending}</td><td>{source.approved}</td><td>{source.rejected}</td><td>{formatAnalyticsPercentage(source.approvedShareOfTotal)}</td><td>{formatAnalyticsPercentage(source.processedApprovalRate)}</td></tr>)}</tbody></table></div>}
      </article>

      <article className="card analytics-panel analytics-panel-wide">
        <div className="analytics-panel-heading"><div><h3>Collector runtime</h3><p>Phiên chạy hiện tại · dữ liệu này không được lưu thành lịch sử.</p></div><span className={`badge ${data.collector.mode === 'LIVE' ? 'badge-low' : 'badge-status'}`}>{data.collector.mode}</span></div>
        <div className="analytics-runtime-grid">
          <div><span>Nguồn cấu hình</span><strong>{data.collector.configuredSource}</strong></div>
          <div><span>Trạng thái</span><strong>{data.collector.isRunning ? 'Đang chạy' : 'Idle'}</strong></div>
          <div><span>Scheduler</span><strong>{data.collector.schedulerEnabled ? 'Đang bật' : 'Đang tắt'}</strong></div>
          <div><span>Lần chạy gần nhất</span><strong>{formatDateTime(data.collector.lastRun)}</strong></div>
          <div><span>Lần chạy tiếp theo</span><strong>{data.collector.schedulerEnabled ? formatDateTime(data.collector.nextRun) : 'Scheduler đang tắt'}</strong></div>
        </div>
        {data.collector.lastRunSummary ? <div className="analytics-last-run"><h4>Lần chạy gần nhất</h4><div className="collector-result-grid">{[
          ['Nguồn', data.collector.lastRunSummary.sources], ['Thu thập', data.collector.lastRunSummary.collected], ['Trích xuất', data.collector.lastRunSummary.extracted], ['Liên quan', data.collector.lastRunSummary.relevant], ['Đã lưu', data.collector.lastRunSummary.saved], ['Trùng lặp', data.collector.lastRunSummary.duplicates], ['Bỏ qua', data.collector.lastRunSummary.skipped],
        ].map(([label, value]) => <div key={label as string}><strong>{String(value)}</strong><span>{label}</span></div>)}</div>{data.collector.lastRunSummary.failedSources.length > 0 && <p><strong>Nguồn lỗi:</strong> {data.collector.lastRunSummary.failedSources.join(', ')}</p>}{data.collector.lastRunSummary.unavailableSources.length > 0 && <p><strong>Nguồn không có dữ liệu:</strong> {data.collector.lastRunSummary.unavailableSources.join(', ')}</p>}</div> : <p className="analytics-no-run">Collector chưa chạy trong process hiện tại.</p>}
      </article>

      <div className="analytics-limitations" role="note">Số liệu lịch sử collector chỉ khả dụng cho phiên chạy hiện tại. Duplicate và trạng thái source không được persist qua restart.</div>
    </section>
  );
}
