import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { commentsApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatRelativeTime, getErrorMessage } from '../utils/helpers';
import ImageUpload, { PreviewFile, uploadEvidenceFiles } from './ImageUpload';
import ImageGallery from './ImageGallery';
import Modal from './ui/Modal';

interface Reply {
  id: number;
  content: string;
  createdAt: string;
  user: { id: number; username: string };
}

interface Comment {
  id: number;
  content: string;
  createdAt: string;
  user: { id: number; username: string };
  replies: Reply[];
  evidence?: { id: number; imagePath: string; description?: string | null }[];
}

interface CommentSectionProps {
  entityId: number;
  comments: Comment[];
  onRefresh: () => void;
}

export default function CommentSection({ entityId, comments, onRefresh }: CommentSectionProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [content, setContent] = useState('');
  const [files, setFiles] = useState<PreviewFile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [reportId, setReportId] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Vui lòng đăng nhập', 'info');
      navigate('/login');
      return;
    }
    setSubmitting(true);
    try {
      const res = await commentsApi.create(entityId, content);
      const commentId = res.data.data.id;
      if (files.length) {
        await uploadEvidenceFiles(entityId, files, { commentId });
      }
      setContent('');
      setFiles([]);
      showToast('Bình luận thành công', 'success');
      onRefresh();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReply = async (commentId: number) => {
    if (!user) return navigate('/login');
    try {
      await commentsApi.reply(commentId, replyContent);
      setReplyTo(null);
      setReplyContent('');
      showToast('Trả lời thành công', 'success');
      onRefresh();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const handleReport = async () => {
    if (!reportId || !reportReason.trim()) return;
    try {
      await commentsApi.report(reportId, reportReason);
      setReportId(null);
      setReportReason('');
      showToast('Đã gửi báo cáo bình luận', 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  return (
    <div className="comment-section" id="comments">
      <div className="comment-section-heading">
        <div>
          <span className="section-eyebrow">Thảo luận cộng đồng</span>
          <h2 id="comments-title">Bình luận</h2>
        </div>
        <span className="section-count">{comments.length}</span>
      </div>

      {user ? (
        <form onSubmit={handleSubmit} className="comment-form comment-composer">
          <label htmlFor="comment-content">Chia sẻ thông tin của bạn</label>
          <textarea
            id="comment-content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Chia sẻ thông tin hoặc kinh nghiệm..."
            required
          />
          <ImageUpload files={files} onChange={setFiles} maxFiles={3} />
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Đang gửi...' : 'Gửi bình luận'}
          </button>
        </form>
      ) : (
        <p className="text-muted comment-login-hint">
          <a href="/login">Đăng nhập</a> để bình luận
        </p>
      )}

      <div className="comment-list">
        {comments.length === 0 && (
          <div className="comment-empty">
            <strong>Chưa có bình luận</strong>
            <span>Hãy là người đầu tiên chia sẻ thông tin hữu ích.</span>
          </div>
        )}
        {comments.map((comment) => (
          <div key={comment.id} className="comment-item">
            <div className="comment-header">
              <span className="comment-avatar">{comment.user.username[0].toUpperCase()}</span>
              <div>
                <strong>{comment.user.username}</strong>
                {comment.user.username.startsWith('demo_') && <span className="badge badge-demo">DEMO</span>}
                <time className="text-muted">{formatRelativeTime(comment.createdAt)}</time>
              </div>
            </div>
            <p className="comment-content">{comment.content}</p>
            {comment.evidence && comment.evidence.length > 0 && (
              <ImageGallery images={comment.evidence} />
            )}
            <div className="comment-actions">
              {user && (
                <button type="button" className="comment-action-btn" onClick={() => setReplyTo(comment.id)}>
                  Trả lời
                </button>
              )}
              {user && (
                <button type="button" className="comment-action-btn" onClick={() => setReportId(comment.id)}>
                  Báo cáo
                </button>
              )}
            </div>

            {replyTo === comment.id && (
              <div className="comment-reply-form">
                <input
                  value={replyContent}
                  onChange={(e) => setReplyContent(e.target.value)}
                  placeholder="Viết trả lời..."
                  aria-label="Nội dung trả lời"
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={() => handleReply(comment.id)}>Gửi</button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setReplyTo(null)}>Hủy</button>
              </div>
            )}

            {comment.replies.map((reply) => (
              <div key={reply.id} className="comment-reply">
                <span className="comment-avatar small">{reply.user.username[0].toUpperCase()}</span>
                <div>
                  <strong>{reply.user.username}</strong>
                  {reply.user.username.startsWith('demo_') && <span className="badge badge-demo">DEMO</span>}
                  <time className="text-muted"> · {formatRelativeTime(reply.createdAt)}</time>
                  <p>{reply.content}</p>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      <Modal
        open={reportId !== null}
        onClose={() => { setReportId(null); setReportReason(''); }}
        title="Báo cáo bình luận"
        size="sm"
      >
        <textarea
          value={reportReason}
          onChange={(e) => setReportReason(e.target.value)}
          placeholder="Nhập lý do báo cáo..."
          rows={4}
          className="comment-report-input"
          aria-label="Lý do báo cáo bình luận"
        />
        <div className="confirm-actions">
          <button type="button" className="btn btn-outline" onClick={() => { setReportId(null); setReportReason(''); }}>Hủy</button>
          <button type="button" className="btn btn-danger" onClick={handleReport} disabled={reportReason.trim().length < 5}>
            Gửi báo cáo
          </button>
        </div>
      </Modal>
    </div>
  );
}
