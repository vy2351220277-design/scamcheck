import { useState } from 'react';
import Lightbox from './Lightbox';

interface ImageItem {
  id?: number;
  imagePath: string;
  description?: string | null;
}

interface ImageGalleryProps {
  images: ImageItem[];
  maxPreview?: number;
}

export default function ImageGallery({ images, maxPreview = 4 }: ImageGalleryProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  if (!images.length) return null;

  const preview = images.slice(0, maxPreview);
  const extra = images.length - maxPreview;

  return (
    <>
      <div className="image-gallery">
        {preview.map((img, i) => (
          <button
            key={img.id ?? i}
            className="gallery-thumb"
            onClick={() => setLightboxIndex(i)}
            type="button"
            aria-label={`Xem bằng chứng ${i + 1}`}
          >
            <img src={img.imagePath} alt={img.description || 'Bằng chứng'} loading="lazy" />
            {i === maxPreview - 1 && extra > 0 && (
              <span className="gallery-more">+{extra}</span>
            )}
          </button>
        ))}
      </div>
      {lightboxIndex !== null && (
        <Lightbox
          images={images}
          initialIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </>
  );
}
