import type { AdminSeoItem } from '../../types/seo';

interface SeoPreviewModalProps {
  item: AdminSeoItem | null;
  onClose: () => void;
}

export function SeoPreviewModal({ item, onClose }: SeoPreviewModalProps) {
  if (!item) return null;

  const title = item.meta_title || item.og_title || item.page_path;
  const desc = item.meta_description || item.og_description || 'No meta description configured yet.';
  const ogTitle = item.og_title || item.meta_title || item.page_path;
  const ogDesc = item.og_description || item.meta_description || desc;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/45 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col"
      >
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              SERP &amp; OpenGraph Preview
            </h2>
            <p className="font-mono text-mono-sm text-light-on-surface-variant">{item.page_path}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="p-1 rounded hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
          </button>
        </div>

        <div className="p-gutter-lg flex flex-col gap-gutter-md">
          {/* Google SERP Preview */}
          <div>
            <div className="font-body text-label-sm text-light-on-surface-variant mb-2">
              Google Search Snippet
            </div>
            <div className="rounded-lg border border-light-outline-variant p-gutter-md bg-white">
              <div className="font-body text-[12px] text-[#202124] truncate">
                {item.canonical_url || `https://lunarafashion.in${item.page_path}`}
              </div>
              <div className="font-body text-[18px] text-[#1a0dab] leading-snug mt-0.5 truncate">
                {title}
              </div>
              <p className="font-body text-[13px] text-[#4d5156] mt-1 line-clamp-2">{desc}</p>
            </div>
          </div>

          {/* OpenGraph Social Card Preview */}
          <div>
            <div className="font-body text-label-sm text-light-on-surface-variant mb-2">
              Social Share Card ({item.og_type || 'website'})
            </div>
            <div className="rounded-lg border border-light-outline-variant overflow-hidden bg-light-surface-container-low">
              {item.og_image_url ? (
                <img
                  src={item.og_image_url}
                  alt={ogTitle}
                  className="w-full aspect-[1200/630] object-cover"
                />
              ) : (
                <div className="w-full aspect-[1200/420] flex items-center justify-center font-body text-body-sm text-light-on-surface-variant">
                  No OpenGraph image uploaded
                </div>
              )}
              <div className="p-gutter-sm border-t border-light-outline-variant bg-light-surface-container-lowest">
                <div className="font-mono text-[11px] uppercase text-light-on-surface-variant">
                  lunarafashion.in
                </div>
                <div className="font-body text-label-md text-light-on-surface truncate">{ogTitle}</div>
                <div className="font-body text-body-sm text-light-on-surface-variant line-clamp-2">
                  {ogDesc}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
