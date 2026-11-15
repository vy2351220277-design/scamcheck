import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  commentsApi,
  entitiesApi,
  evidenceApi,
  EvidenceItem,
  reportsApi,
  ScamEntity,
} from '../api';
import CommentSection from '../components/CommentSection';
import ImageGallery from '../components/ImageGallery';
import ErrorState from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import VoteBar from '../components/VoteBar';
import VoteButtons from '../components/VoteButtons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatRelativeTime, getErrorMessage, STATUS_LABELS, TYPE_LABELS } from '../utils/helpers';
import { normalizeAiAnalysis, safeHttpUrl } from '../utils/contentSafety';

interface Report {
  id: number;
  title: string;
  content: string;
  createdAt: string;
  user: { username: string };
}

interface Comment {
  id: number;
  content: string;
  createdAt: string;
  user: { id: number; username: string };
  replies: { id: number; content: string; createdAt: string; user: { id: number; username: string } }[];
  evidence?: EvidenceItem[];
}

const riskLevelLabels = {
  LOW: 'Mức cảnh báo thấp',
  MEDIUM: 'Đáng chú ý',
  HIGH: 'Mức cảnh báo cao',
  VERY_HIGH: 'Mức cảnh báo rất cao',
};

export default function EntityPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [entity, setEntity] = useState<ScamEntity | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [evidence, setEvidence] = useState<EvidenceItem[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [followBusy, setFollowBusy] = useState(false);

  const loadData = async () => {
    const entityId = parseInt(id!, 10);
    try {
      const [entityRes, commentsRes, evidenceRes, reportsRes] = await Promise.all([
        entitiesApi.getById(entityId),
        commentsApi.getByEntity(entityId),
        evidenceApi.getByEntity(entityId),
        reportsApi.getByEntity(entityId),
      ]);
      setEntity(entityRes.data.data);
      setComments(commentsRes.data.data.items);
      setEvidence(evidenceRes.data.data);
      setReports(reportsRes.data.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Không tìm thấy thông tin'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadData(); }, [id]);

  const handleFollowToggle = async () => {
    if (!entity) return;
    if (!user) {
      navigate('/login');
      return;
    }

    setFollowBusy(true);
    try {
      if (entity.isFollowed) {
        await entitiesApi.unfollow(entity.id);
        setEntity({ ...entity, isFollowed: false });
        showToast('Đã bỏ theo dõi', 'success');
      } else {
        await entitiesApi.follow(entity.id);
        setEntity({ ...entity, isFollowed: true });
        showToast('Đang theo dõi thông tin này', 'success');
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể cập nhật theo dõi'), 'error');
    } finally {
      setFollowBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="entity-detail entity-detail-loading">
        <Skeleton height="180px" />
        <div className="entity-overview-grid">
          <Skeleton height="260px" />
          <Skeleton height="260px" />
        </div>
        <Skeleton height="220px" />
      </div>
    );
  }

  if (error || !entity) {
    return <ErrorState message={error || 'Không tìm thấy'} onRetry={loadData} />;
  }

  const sources = entity.sources || [];
  const aiAnalysis = normalizeAiAnalysis(entity.aiAnalysis);
  const riskBreakdown = entity.riskBreakdown;
  const riskLabels = riskBreakdown ? [
    ['Phân tích AI', riskBreakdown.aiAnalysis, 30],
    ['Cộng đồng', riskBreakdown.community, 25],
    ['Báo cáo', riskBreakdown.reports, 15],
    ['Nguồn', riskBreakdown.sources, 15],
    ['Bằng chứng', riskBreakdown.evidence, 10],
    ['Xác minh', riskBreakdown.verification, 5],
  ] as const : [];
  const riskClass = entity.riskLevel?.toLowerCase().replace('_', '-') || 'low';
  const isDemo = entity.title.startsWith('[DEMO] ');
  const displayTitle = isDemo ? entity.title.slice('[DEMO] '.length) : entity.title;

  return (
    <article className="entity-detail">
      {isDemo && (
        <div className="demo-notice" role="note">
          DỮ LIỆU DEMO — Được tạo để minh họa chức năng hệ thống, không phải cảnh báo đã được xác minh.
        </div>
      )}
      <header className="entity-summary">
        <div className="entity-summary-content">
          <div className="entity-summary-meta">
            <span className={`badge badge-${entity.type.toLowerCase()}`}>{TYPE_LABELS[entity.type]}</span>
            {isDemo && <span className="badge badge-demo">DEMO</span>}
            <span className="badge badge-status">{isDemo ? 'Chưa xác minh' : STATUS_LABELS[entity.status]}</span>
            <span className={`badge badge-${entity.severity.toLowerCase()}`}>Rủi ro {entity.severity}</span>
            {entity.riskLevel && <span className={`risk-level-label risk-${riskClass}`}>{riskLevelLabels[entity.riskLevel]}</span>}
          </div>
          <div className="entity-summary-identity">
            <p className="entity-summary-type">{isDemo ? 'Bản ghi giả lập hệ thống' : 'Thông tin được cộng đồng cảnh báo'}</p>
            <h1 className="entity-detail-value">{entity.value}</h1>
            <h2 className="entity-detail-title">{displayTitle}</h2>
          </div>
          <p className="entity-detail-desc">{entity.description}</p>
          <time className="entity-summary-time" dateTime={entity.createdAt}>Cập nhật {formatRelativeTime(entity.createdAt)}</time>
        </div>
        <button
          type="button"
          className={`btn entity-follow-btn ${entity.isFollowed ? 'btn-outline' : 'btn-primary'}`}
          disabled={followBusy}
          aria-pressed={Boolean(entity.isFollowed)}
          onClick={() => void handleFollowToggle()}
        >
          {followBusy ? 'Đang xử lý...' : entity.isFollowed ? 'Bỏ theo dõi' : 'Theo dõi'}
        </button>
      </header>

      <section className="entity-overview-grid" aria-label="Tổng quan cảnh báo">
        {entity.riskScore !== undefined && entity.riskLevel && (
          <div className="overview-panel risk-panel">
            <div className="section-heading">
              <div><span className="section-eyebrow">Đánh giá tổng hợp</span><h2>Điểm cảnh báo</h2></div>
              <span className={`risk-level-label risk-${riskClass}`}>{riskLevelLabels[entity.riskLevel]}</span>
            </div>
            <div className="risk-score-row">
              <div className={`risk-score risk-${riskClass}`}>
                <strong>{entity.riskScore}</strong><span>/100</span>
              </div>
              <p>Được tổng hợp từ phân tích nội dung, cộng đồng, báo cáo, nguồn tham khảo và trạng thái xác minh.</p>
            </div>
            {riskLabels.length > 0 && (
              <div className="risk-breakdown" aria-label="Chi tiết điểm cảnh báo">
                {riskLabels.map(([label, value, maximum]) => {
                  const percentage = Math.min(100, Math.max(0, (value / maximum) * 100));
                  return (
                    <div className="risk-breakdown-item" key={label}>
                      <div className="risk-breakdown-label"><span>{label}</span><strong>{Number.isInteger(value) ? value : value.toFixed(1)}/{maximum}</strong></div>
                      <div className="risk-breakdown-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={maximum} aria-valuenow={value}>
                        <span style={{ width: `${percentage}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="overview-panel community-panel">
          <div className="section-heading">
            <div><span className="section-eyebrow">Đánh giá cộng đồng</span><h2>Bình chọn</h2></div>
            {entity.voteSummary && <span className="section-count">{entity.voteSummary.total} lượt</span>}
          </div>
          <p className="section-description">Chia sẻ nhận định của bạn dựa trên thông tin và bằng chứng đang hiển thị.</p>
          {entity.voteSummary && <VoteBar summary={entity.voteSummary} />}
          <VoteButtons
            entityId={entity.id}
            userVote={entity.userVote}
            voteSummary={entity.voteSummary}
            onVoteChange={(_voteType, summary) => {
              setEntity((current) => current ? { ...current, voteSummary: summary } : current);
              void loadData();
            }}
          />
        </div>
      </section>

      {aiAnalysis && (
        <section className="entity-section ai-analysis-section" aria-labelledby="ai-analysis-title">
          <div className="section-heading section-heading-main">
            <div><span className="section-eyebrow">Phân tích nội dung</span><h2 id="ai-analysis-title">Phân tích AI</h2></div>
          </div>
          <div className="ai-disclaimer">Kết quả này hỗ trợ nhận diện dấu hiệu đáng chú ý, không phải kết luận chắc chắn về cá nhân hoặc thông tin đang được kiểm tra.</div>
          <div className="ai-summary-grid">
            <div className="ai-summary-item"><span>Loại cảnh báo</span><strong>{aiAnalysis.scamType}</strong></div>
            <div className="ai-summary-item"><span>Độ tin cậy phân tích nội dung</span><strong>{aiAnalysis.confidence}%</strong></div>
          </div>
          <div className="ai-analysis-content">
            <div>
              <h3>Lý do nhận diện</h3>
              {aiAnalysis.reasons.length > 0 ? (
                <ul className="ai-reason-list">{aiAnalysis.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
              ) : <p className="text-muted">Chưa đủ ngữ cảnh để xác định lý do.</p>}
            </div>
            {aiAnalysis.evidenceSnippets.length > 0 && (
              <div>
                <h3>Đoạn nội dung liên quan</h3>
                <div className="ai-snippet-list">{aiAnalysis.evidenceSnippets.map((snippet) => <blockquote key={snippet}>{snippet}</blockquote>)}</div>
              </div>
            )}
          </div>
        </section>
      )}

      {(evidence.length > 0 || reports.length > 0) && (
        <div className="entity-evidence-reports-grid">
          {evidence.length > 0 && (
            <section className="entity-section evidence-section" aria-labelledby="evidence-title">
              <div className="section-heading"><div><span className="section-eyebrow">Tài liệu công khai</span><h2 id="evidence-title">Bằng chứng</h2></div><span className="section-count">{evidence.length}</span></div>
              <ImageGallery images={evidence} />
            </section>
          )}
          {reports.length > 0 && (
            <section className="entity-section reports-section" aria-labelledby="reports-title">
              <div className="section-heading"><div><span className="section-eyebrow">Từ cộng đồng</span><h2 id="reports-title">Báo cáo đã duyệt</h2></div><span className="section-count">{reports.length}</span></div>
              <div className="report-list">
                {reports.map((report) => (
                  <article key={report.id} className="report-item">
                    <h3>{report.title}</h3>
                    <p>{report.content}</p>
                    <footer>
                      <span>
                        {report.user.username}
                        {report.user.username.startsWith('demo_') && ' · DEMO'}
                      </span>
                      <time dateTime={report.createdAt}>{formatRelativeTime(report.createdAt)}</time>
                    </footer>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {entity.timeline && (
        <section className="entity-section entity-timeline-section" aria-labelledby="timeline-title">
          <div className="section-heading section-heading-main"><div><span className="section-eyebrow">Theo thời gian</span><h2 id="timeline-title">Lịch sử cảnh báo</h2></div></div>
          {entity.timeline.length === 0 ? <p className="text-muted">Chưa có sự kiện nào.</p> : (
            <ol className="entity-timeline">
              {entity.timeline.map((event, index) => (
                <li className="entity-timeline-item" key={`${event.type}-${event.timestamp}-${index}`}>
                  <span className="entity-timeline-marker" aria-hidden="true"><span /></span>
                  <div className="entity-timeline-content">
                    <time dateTime={event.timestamp}>{new Date(event.timestamp).toLocaleString('vi-VN')}</time>
                    <h3>{event.title}</h3>
                    {event.description && <p>{event.description}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {entity.relatedEntities && (
        <section className="entity-section related-entities-section" aria-labelledby="related-title">
          <div className="section-heading section-heading-main"><div><span className="section-eyebrow">Đối chiếu dữ liệu</span><h2 id="related-title">Thông tin liên quan</h2></div></div>
          {entity.relatedEntities.length === 0 ? <p className="text-muted">Chưa có thông tin liên quan được xác nhận.</p> : (
            <div className="related-entities-list">
              {entity.relatedEntities.map((related) => (
                <Link className="related-entity-card" to={`/entity/${related.entity.id}`} key={related.entity.id}>
                  <div className="related-entity-meta"><span className={`badge badge-${related.entity.type.toLowerCase()}`}>{TYPE_LABELS[related.entity.type]}</span><span className={`badge badge-${related.entity.severity.toLowerCase()}`}>Rủi ro {related.entity.severity}</span></div>
                  <strong>{related.entity.value}</strong>
                  <span>{related.entity.title}</span>
                  <small>{related.relationLabel}</small>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {sources.length > 0 && (
        <section className="entity-section sources-section" aria-labelledby="sources-title">
          <div className="section-heading section-heading-main"><div><span className="section-eyebrow">Tham khảo</span><h2 id="sources-title">Nguồn thông tin</h2></div><span className="section-count">{sources.length}</span></div>
          <ul className="source-list">
            {sources.map((source) => {
              const externalUrl = safeHttpUrl(source.sourceUrl);
              return (
                <li key={source.id} className="source-item">
                  <div className="source-item-heading"><span className="badge badge-status">{source.sourceType}</span>{externalUrl && <span className="source-public-label">Nguồn công khai</span>}</div>
                  {source.description && <p>{source.description}</p>}
                  {source.sourceUrl && (externalUrl ? (
                    <a className="source-url" href={externalUrl} target="_blank" rel="noopener noreferrer">{source.sourceUrl}<span aria-hidden="true"> ↗</span></a>
                  ) : <span className="source-url source-url-muted">{source.sourceUrl}</span>)}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="entity-section comments-section" aria-labelledby="comments-title">
        <CommentSection entityId={entity.id} comments={comments} onRefresh={loadData} />
      </section>

      <footer className="entity-actions">
        <Link to="/report" className="btn btn-outline">Đăng cảnh báo tương tự</Link>
      </footer>
    </article>
  );
}
