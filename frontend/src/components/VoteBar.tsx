import { VoteSummary } from '../api';

interface VoteBarProps {
  summary: VoteSummary;
  showLabels?: boolean;
}

export default function VoteBar({ summary, showLabels = true }: VoteBarProps) {
  const total = summary.total || 0;
  const scamPct = summary.scamPercent ?? (total ? Math.round((summary.scam / total) * 100) : 0);
  const safePct = summary.safePercent ?? (total ? Math.round((summary.safe / total) * 100) : 0);
  const unknownPct = summary.unknownPercent ?? (total ? Math.round((summary.unknown / total) * 100) : 0);

  if (total === 0) {
    return <p className="text-muted vote-empty">Chưa có lượt bình chọn</p>;
  }

  return (
    <div className="vote-bar">
      {showLabels && (
        <div className="vote-labels">
          <span className="vote-label-scam">Lừa đảo {scamPct}%</span>
          <span className="vote-label-safe">An toàn {safePct}%</span>
          <span className="vote-label-unknown">Chưa biết {unknownPct}%</span>
        </div>
      )}
      <div className="vote-bar-track">
        {scamPct > 0 && <div className="vote-segment vote-scam" style={{ width: `${scamPct}%` }} />}
        {safePct > 0 && <div className="vote-segment vote-safe" style={{ width: `${safePct}%` }} />}
        {unknownPct > 0 && <div className="vote-segment vote-unknown" style={{ width: `${unknownPct}%` }} />}
      </div>
      <p className="vote-total">{total} lượt bình chọn</p>
    </div>
  );
}
