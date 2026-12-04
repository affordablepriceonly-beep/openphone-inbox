import { useState, useRef, useEffect } from 'react';
import { MediaAttachment } from '../../types/message';
import './MediaGallery.css';

interface MediaGalleryProps {
  media: MediaAttachment[];
  maxWidth?: number;
  onError?: (url: string) => void;
}

export const MediaGallery: React.FC<MediaGalleryProps> = ({ 
  media, 
  maxWidth = 320,
  onError,
}) => {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [loadedImages, setLoadedImages] = useState<Set<number>>(new Set());
  const containerRef = useRef<HTMLDivElement>(null);

  const handleImageLoad = (index: number) => {
    setLoadedImages(prev => new Set(prev).add(index));
  };

  const handleImageError = (index: number, url: string) => {
    onError?.(url);
    console.warn(`Media attachment ${index + 1} failed to load.`);
  };

  const openLightbox = (index: number) => {
    setExpandedIndex(index);
  };

  const closeLightbox = () => {
    setExpandedIndex(null);
  };

  useEffect(() => {
    if (expandedIndex === null) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedIndex(null);
      if (e.key === 'ArrowLeft' && expandedIndex > 0) setExpandedIndex(expandedIndex - 1);
      if (e.key === 'ArrowRight' && expandedIndex < media.length - 1) setExpandedIndex(expandedIndex + 1);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [expandedIndex, media.length]);

  if (!media.length) return null;

  const isSingle = media.length === 1;
  const isVideo = (type?: string | null) => type?.startsWith('video/') ?? false;

  return (
    <>
      <div
        ref={containerRef}
        className={`media-gallery ${isSingle ? 'single' : 'multiple'}`}
        style={{ maxWidth }}
      >
        {media.map((item, index) => (
          <button
            key={item.url}
            type="button"
            className="media-item"
            aria-label={`Open media attachment ${index + 1}`}
            onClick={() => openLightbox(index)}
          >
            {isVideo(item.type) ? (
              <>
                <video
                  src={item.url}
                  poster={item.thumbnailUrl}
                  preload="metadata"
                  muted
                  playsInline
                  className={loadedImages.has(index) ? 'loaded' : undefined}
                  onLoadedData={() => handleImageLoad(index)}
                  onError={() => handleImageError(index, item.url)}
                />
                <span className="video-play-button" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="currentColor" width="48" height="48">
                    <polygon points="5,3 19,12 5,21" />
                  </svg>
                </span>
              </>
            ) : (
              <img
                src={item.url}
                alt=""
                loading="lazy"
                className={loadedImages.has(index) ? 'loaded' : undefined}
                onLoad={() => handleImageLoad(index)}
                onError={() => handleImageError(index, item.url)}
              />
            )}
            {!loadedImages.has(index) && <span className="media-placeholder" />}
          </button>
        ))}
      </div>

      {expandedIndex !== null && (
        <div
          className="media-lightbox"
          onClick={closeLightbox}
          role="dialog"
          aria-modal="true"
          aria-label="Media viewer"
        >
          <button
            className="lightbox-close"
            onClick={(e) => { e.stopPropagation(); closeLightbox(); }}
            aria-label="Close"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
          <button
            className="lightbox-nav prev"
            onClick={(e) => { e.stopPropagation(); setExpandedIndex(expandedIndex - 1); }}
            disabled={expandedIndex === 0}
            aria-label="Previous"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button
            className="lightbox-nav next"
            onClick={(e) => { e.stopPropagation(); setExpandedIndex(expandedIndex + 1); }}
            disabled={expandedIndex === media.length - 1}
            aria-label="Next"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
          <div className="lightbox-content" onClick={(event) => event.stopPropagation()}>
            {isVideo(media[expandedIndex].type) ? (
              <video
                src={media[expandedIndex].url}
                controls
                autoPlay
                style={{ maxWidth: '90vw', maxHeight: '80vh' }}
              />
            ) : (
              <img
                src={media[expandedIndex].url}
                alt=""
                style={{ maxWidth: '90vw', maxHeight: '80vh' }}
              />
            )}
          </div>
          <div className="lightbox-counter">
            {expandedIndex + 1} / {media.length}
          </div>
        </div>
      )}
    </>
  );
};