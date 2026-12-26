import { useState } from 'react';
import type { BannerItem } from '../../types/banners';

interface BannerPreviewModalProps {
  banner: BannerItem | null;
  onClose: () => void;
}

export function BannerPreviewModal({ banner, onClose }: BannerPreviewModalProps) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  if (!banner) return null;

  const isMobile = viewport === 'mobile';
  const mediaUrl = isMobile ? banner.mobile_image_video || banner.image_video : banner.image_video;
  const mediaType = isMobile
    ? banner.mobile_image_video
      ? banner.mobile_media_type ?? 'image'
      : banner.media_type
    : banner.media_type;
  const poster = isMobile
    ? banner.mobile_image_video
      ? banner.mobile_thumbnail_url ?? undefined
      : banner.thumbnail_url ?? undefined
    : banner.thumbnail_url ?? undefined;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/60 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-xl w-full max-w-4xl overflow-hidden flex flex-col"
      >
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Storefront Viewport Preview
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {banner.title || 'Untitled Banner'} &bull; {banner.display_type} ({banner.live_status})
            </p>
          </div>
          <div className="flex items-center gap-gutter-xs">
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              className={`px-gutter-sm py-1 rounded border font-body text-label-sm ${
                viewport === 'desktop'
                  ? 'bg-light-primary text-light-on-primary border-light-primary'
                  : 'border-light-outline-variant bg-light-surface-container-lowest'
              }`}
            >
              Desktop (16:9)
            </button>
            <button
              type="button"
              onClick={() => setViewport('mobile')}
              className={`px-gutter-sm py-1 rounded border font-body text-label-sm ${
                viewport === 'mobile'
                  ? 'bg-light-primary text-light-on-primary border-light-primary'
                  : 'border-light-outline-variant bg-light-surface-container-lowest'
              }`}
            >
              Mobile (9:16)
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-1 rounded hover:bg-light-surface-container ml-2"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
            </button>
          </div>
        </div>

        <div className="p-gutter-lg bg-light-surface-container-low flex items-center justify-center">
          <div
            className={`relative rounded-lg overflow-hidden bg-black shadow-lg ${
              isMobile ? 'w-[280px] aspect-[9/16]' : 'w-full max-w-3xl aspect-[16/9]'
            }`}
          >
            {mediaType === 'video' ? (
              <video
                key={mediaUrl}
                src={mediaUrl}
                poster={poster}
                controls
                muted
                loop
                autoPlay
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <img src={mediaUrl} alt={banner.title ?? 'Banner preview'} className="w-full h-full object-cover" />
            )}

            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-gutter-md text-white">
              {banner.title && <div className="font-headline text-headline-sm">{banner.title}</div>}
              {banner.subtitle && <div className="font-body text-body-sm opacity-90">{banner.subtitle}</div>}
              {banner.cta_label && (
                <span className="inline-block mt-2 px-3 py-1 rounded-full bg-white text-black font-body text-label-sm">
                  {banner.cta_label}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
