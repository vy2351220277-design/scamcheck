interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export default function ErrorState({ title = 'Đã xảy ra lỗi', message = 'Không thể tải dữ liệu', onRetry }: ErrorStateProps) {
  return (
    <div className="error-state" role="alert">
      <div className="error-state-icon" aria-hidden="true">!</div>
      <h3>{title}</h3>
      <p className="text-muted">{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-outline state-action" onClick={onRetry}>
          Thử lại
        </button>
      )}
    </div>
  );
}
