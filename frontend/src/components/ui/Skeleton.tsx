interface SkeletonProps {
  width?: string;
  height?: string;
  className?: string;
}

export function Skeleton({ width = '100%', height = '1rem', className = '' }: SkeletonProps) {
  return (
    <div className={`skeleton ${className}`} style={{ width, height }} aria-hidden="true" />
  );
}

export function EntityCardSkeleton() {
  return (
    <div className="entity-card skeleton-card">
      <Skeleton width="80px" height="24px" />
      <Skeleton width="60%" height="28px" className="mt-1" />
      <Skeleton width="40%" height="20px" className="mt-1" />
      <Skeleton height="60px" className="mt-1" />
      <Skeleton width="100%" height="8px" className="mt-2" />
      <div className="skeleton-actions">
        <Skeleton width="100px" height="36px" />
        <Skeleton width="100px" height="36px" />
        <Skeleton width="100px" height="36px" />
      </div>
    </div>
  );
}
