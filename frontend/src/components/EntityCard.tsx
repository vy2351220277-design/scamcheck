import { Link } from 'react-router-dom';
import { ScamEntity } from '../api';
import { TYPE_LABELS, STATUS_LABELS, formatRelativeTime } from '../utils/helpers';
import VoteBar from './VoteBar';
import VoteButtons from './VoteButtons';
import { safeHttpUrl } from '../utils/contentSafety';
import ImageGallery from './ImageGallery';

interface EntityCardProps {
  entity: ScamEntity;
  onVoteChange?: (entityId: number, voteType: string, summary: ScamEntity['voteSummary']) => void;
  showVoteButtons?: boolean;
}

export default function EntityCard({ entity, onVoteChange, showVoteButtons = true }: EntityCardProps) {
  const evidence = (entity as ScamEntity & { evidence?: { id: number; imagePath: string }[] }).evidence || [];
  const sources = (entity as ScamEntity & { sources?: { sourceType: string; sourceUrl?: string | null }[] }).sources || [];
  const primarySourceUrl = safeHttpUrl(sources[0]?.sourceUrl);
  const isDemo = entity.title.startsWith('[DEMO] ');
  const displayTitle = isDemo ? entity.title.slice('[DEMO] '.length) : entity.title;

  return (
    <article className="entity-card">
      <div className="entity-card-header">
        <div className="entity-card-meta">
          <span className={`badge badge-${entity.type.toLowerCase()}`}>
            {TYPE_LABELS[entity.type]}
          </span>
          {isDemo && <span className="badge badge-demo">DEMO</span>}
          <span className={`badge badge-${entity.severity.toLowerCase()}`}>Rủi ro {entity.severity}</span>
          <span className="badge badge-status">{isDemo ? 'Chưa xác minh' : STATUS_LABELS[entity.status] || entity.status}</span>
        </div>
        <time className="text-muted entity-time">{formatRelativeTime(entity.createdAt)}</time>
      </div>

      <Link to={`/entity/${entity.id}`} className="entity-card-link">
        <h3 className="entity-value">{entity.value}</h3>
        <p className="entity-title">{displayTitle}</p>
        <p className="entity-desc">{entity.description}</p>
      </Link>

      {evidence.length > 0 && (
        <div className="entity-evidence">
          <span className="entity-evidence-label">Bằng chứng</span>
          <ImageGallery images={evidence} maxPreview={3} />
        </div>
      )}

      {entity.voteSummary && <VoteBar summary={entity.voteSummary} />}

      {showVoteButtons && (
        <VoteButtons
          entityId={entity.id}
          userVote={entity.userVote}
          voteSummary={entity.voteSummary}
          onVoteChange={(vt, s) => onVoteChange?.(entity.id, vt, s)}
          compact
        />
      )}

      <div className="entity-card-footer">
        <Link to={`/entity/${entity.id}#comments`} className="entity-comments-link">
          {entity._count?.comments ?? 0} bình luận
        </Link>
        {entity.reporter && (
          <span className="entity-author text-muted">
            Đăng bởi {entity.reporter.fullName || entity.reporter.username}
            {entity.reporter.username.startsWith('demo_') && ' · DEMO'}
          </span>
        )}
        {sources.length > 0 && (
          <span className="entity-source text-muted">
            Nguồn: {sources[0].sourceType}
            {primarySourceUrl && (
              <a href={primarySourceUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                {' '}↗
              </a>
            )}
          </span>
        )}
        <Link to={`/entity/${entity.id}`} className="entity-detail-link">
          Xem chi tiết →
        </Link>
      </div>
    </article>
  );
}
