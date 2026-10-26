import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { entitiesApi, VoteSummary } from '../api';
import { getErrorMessage } from '../utils/helpers';

interface VoteButtonsProps {
  entityId: number;
  userVote?: string | null;
  voteSummary?: VoteSummary;
  onVoteChange?: (voteType: string, summary: VoteSummary) => void;
  compact?: boolean;
}

export default function VoteButtons({
  entityId,
  userVote: initialVote,
  voteSummary: initialSummary,
  onVoteChange,
  compact,
}: VoteButtonsProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [userVote, setUserVote] = useState(initialVote);
  const [summary, setSummary] = useState(initialSummary);
  const [loading, setLoading] = useState(false);

  const handleVote = async (voteType: string) => {
    if (!user) {
      showToast('Vui lòng đăng nhập để bình chọn', 'info');
      navigate('/login');
      return;
    }
    setLoading(true);
    try {
      const res = await entitiesApi.vote(entityId, voteType);
      const newSummary = res.data.data.voteSummary;
      setUserVote(voteType);
      setSummary(newSummary);
      onVoteChange?.(voteType, newSummary);
      showToast('Đã cập nhật bình chọn', 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  const buttons = [
    { type: 'SCAM', label: 'Lừa đảo', cls: 'vote-btn-scam' },
    { type: 'SAFE', label: 'An toàn', cls: 'vote-btn-safe' },
    { type: 'UNKNOWN', label: 'Chưa biết', cls: 'vote-btn-unknown' },
  ];

  return (
    <div className={`vote-buttons ${compact ? 'vote-buttons-compact' : ''}`}>
      {buttons.map((b) => (
        <button
          key={b.type}
          className={`vote-btn ${b.cls} ${userVote === b.type ? 'active' : ''}`}
          onClick={() => handleVote(b.type)}
          disabled={loading}
          aria-pressed={userVote === b.type}
        >
          {b.label}
        </button>
      ))}
      {summary && !compact && (
        <span className="text-muted vote-buttons-hint">
          {userVote ? 'Bạn có thể thay đổi bình chọn' : 'Chọn một trong các mức độ'}
        </span>
      )}
    </div>
  );
}
