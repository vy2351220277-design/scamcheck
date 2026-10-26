import { useState, useEffect } from 'react';

interface LightboxProps {
  images: { imagePath: string; description?: string | null }[];
  initialIndex?: number;
  onClose: () => void;
}

export default function Lightbox({ images, initialIndex = 0, onClose }: LightboxProps) {
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(images.length - 1, i + 1));
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [images.length, onClose]);

  const img = images[index];

  return (
    <div className="lightbox-overlay" onClick={onClose}>
      <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
        <button className="lightbox-close" onClick={onClose}>×</button>
        {images.length > 1 && (
          <>
            <button
              className="lightbox-nav lightbox-prev"
              disabled={index === 0}
              onClick={() => setIndex((i) => i - 1)}
            >‹</button>
            <button
              className="lightbox-nav lightbox-next"
              disabled={index === images.length - 1}
              onClick={() => setIndex((i) => i + 1)}
            >›</button>
          </>
        )}
        <img src={img.imagePath} alt={img.description || 'Ảnh'} className="lightbox-image" />
        {img.description && <p className="lightbox-caption">{img.description}</p>}
        {images.length > 1 && (
          <p className="lightbox-counter">{index + 1} / {images.length}</p>
        )}
      </div>
    </div>
  );
}
