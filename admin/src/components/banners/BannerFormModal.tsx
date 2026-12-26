import { useEffect, useState, type FormEvent } from 'react';
import { adminBannersApi } from '../../api/adminBanners';
import type { BannerDisplayType, BannerItem, BannerMediaType } from '../../types/banners';

interface BannerFormModalProps {
  open: boolean;
  editing: BannerItem | null;
  onClose: () => void;
  onSaved: (banner: BannerItem, message: string) => void;
}

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function BannerFormModal({ open, editing, onClose, onSaved }: BannerFormModalProps) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [redirectUrl, setRedirectUrl] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [displayType, setDisplayType] = useState<BannerDisplayType>('permanent');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [displayOrder, setDisplayOrder] = useState('1');
  const [isActive, setIsActive] = useState(true);

  // Desktop media (Image or Video + optional Video Poster/Thumbnail)
  const [desktopMediaType, setDesktopMediaType] = useState<BannerMediaType>('image');
  const [desktopUrl, setDesktopUrl] = useState('');
  const [desktopFile, setDesktopFile] = useState<File | null>(null);
  const [desktopThumbUrl, setDesktopThumbUrl] = useState('');
  const [desktopThumbFile, setDesktopThumbFile] = useState<File | null>(null);
  const [clearDesktopThumb, setClearDesktopThumb] = useState(false);

  // Mobile media (Image or Video + optional Video Poster/Thumbnail)
  const [mobileMediaType, setMobileMediaType] = useState<BannerMediaType>('image');
  const [mobileUrl, setMobileUrl] = useState('');
  const [mobileFile, setMobileFile] = useState<File | null>(null);
  const [mobileThumbUrl, setMobileThumbUrl] = useState('');
  const [mobileThumbFile, setMobileThumbFile] = useState<File | null>(null);
  const [clearMobile, setClearMobile] = useState(false);
  const [clearMobileThumb, setClearMobileThumb] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDesktopFile(null);
    setDesktopThumbFile(null);
    setMobileFile(null);
    setMobileThumbFile(null);
    setClearDesktopThumb(false);
    setClearMobile(false);
    setClearMobileThumb(false);

    if (editing) {
      setTitle(editing.title ?? '');
      setSubtitle(editing.subtitle ?? '');
      setRedirectUrl(editing.redirect_url ?? '');
      setCtaLabel(editing.cta_label ?? '');
      setDisplayType(editing.display_type);
      setStartDate(toDatetimeLocal(editing.start_date));
      setEndDate(toDatetimeLocal(editing.end_date));
      setDisplayOrder(String(editing.display_order));
      setIsActive(editing.is_active);
      setDesktopMediaType(editing.media_type);
      setDesktopUrl(editing.image_video);
      setDesktopThumbUrl(editing.thumbnail_url ?? '');
      setMobileMediaType(editing.mobile_media_type ?? 'image');
      setMobileUrl(editing.mobile_image_video ?? '');
      setMobileThumbUrl(editing.mobile_thumbnail_url ?? '');
    } else {
      setTitle('');
      setSubtitle('');
      setRedirectUrl('/collections');
      setCtaLabel('Explore Collection');
      setDisplayType('permanent');
      setStartDate('');
      setEndDate('');
      setDisplayOrder('');
      setIsActive(true);
      setDesktopMediaType('image');
      setDesktopUrl('');
      setDesktopThumbUrl('');
      setMobileMediaType('image');
      setMobileUrl('');
      setMobileThumbUrl('');
    }
  }, [open, editing]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!editing && !desktopFile && !desktopUrl.trim()) {
      setError('Upload a desktop banner image/video file or enter a media URL.');
      return;
    }
    if (displayType === 'scheduled') {
      if (!startDate) {
        setError('Scheduled banners require a start date & time.');
        return;
      }
      if (endDate && new Date(endDate).getTime() <= new Date(startDate).getTime()) {
        setError('End date & time must be after the start date & time.');
        return;
      }
    }

    const fd = new FormData();
    if (editing) fd.append('id', editing.id);
    fd.append('title', title.trim());
    fd.append('subtitle', subtitle.trim());
    fd.append('redirect_url', redirectUrl.trim());
    fd.append('cta_label', ctaLabel.trim());
    fd.append('display_type', displayType);
    if (displayType === 'scheduled') {
      if (startDate) fd.append('start_date', new Date(startDate).toISOString());
      if (endDate) fd.append('end_date', new Date(endDate).toISOString());
    }
    if (displayOrder.trim()) fd.append('display_order', displayOrder.trim());
    fd.append('is_active', String(isActive));

    fd.append('media_type', desktopMediaType);
    if (desktopFile) {
      fd.append('desktop_media_file', desktopFile);
    } else if (desktopUrl.trim()) {
      fd.append('image_video', desktopUrl.trim());
    }
    if (desktopThumbFile) {
      fd.append('desktop_thumbnail_file', desktopThumbFile);
    } else if (clearDesktopThumb) {
      fd.append('clear_desktop_thumbnail', 'true');
    } else if (desktopThumbUrl.trim()) {
      fd.append('thumbnail_url', desktopThumbUrl.trim());
    }

    fd.append('mobile_media_type', mobileMediaType);
    if (clearMobile) {
      fd.append('clear_mobile', 'true');
    } else {
      if (mobileFile) {
        fd.append('mobile_media_file', mobileFile);
      } else if (mobileUrl.trim()) {
        fd.append('mobile_image_video', mobileUrl.trim());
      }
      if (mobileThumbFile) {
        fd.append('mobile_thumbnail_file', mobileThumbFile);
      } else if (clearMobileThumb) {
        fd.append('clear_mobile_thumbnail', 'true');
      } else if (mobileThumbUrl.trim()) {
        fd.append('mobile_thumbnail_url', mobileThumbUrl.trim());
      }
    }

    setSubmitting(true);
    const res = await adminBannersApi.upsertBanner(fd);
    setSubmitting(false);
    if (res.ok && res.data) {
      onSaved(res.data.banner, res.data.message);
      onClose();
    } else {
      setError(res.error?.message ?? 'Could not save banner.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/45 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bannerFormTitle"
    >
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-lg w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
          <div>
            <h2 id="bannerFormTitle" className="font-headline text-headline-sm text-light-on-surface">
              {editing ? 'Edit Storefront Banner' : 'Add New Storefront Banner'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Configure permanent or scheduled visibility with separate desktop &amp; mobile image/video media.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto p-gutter-lg flex flex-col gap-gutter-md">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-light-error/40 bg-light-error-container text-light-on-error-container px-gutter-sm py-gutter-xs font-body text-body-sm"
            >
              {error}
            </div>
          )}

          {/* Core Copy & Target Route */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Banner Title</span>
              <input
                id="bannerTitle"
                name="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Festive Kanchipuram Silk Edit"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Subtitle / Tagline</span>
              <input
                id="bannerSubtitle"
                name="subtitle"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Handwoven zari borders crafted for celebrations"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Target Route / URL</span>
              <input
                id="bannerRedirect"
                name="redirect_url"
                value={redirectUrl}
                onChange={(e) => setRedirectUrl(e.target.value)}
                placeholder="/collections/kanchipuram-silk"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
              />
            </label>
            <div className="grid grid-cols-2 gap-gutter-xs">
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">CTA Label</span>
                <input
                  id="bannerCta"
                  name="cta_label"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="Shop Now"
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">Display Order</span>
                <input
                  id="bannerOrder"
                  name="display_order"
                  type="number"
                  min={0}
                  value={displayOrder}
                  onChange={(e) => setDisplayOrder(e.target.value)}
                  placeholder="Auto"
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                />
              </label>
            </div>
          </div>

          {/* Schedule Mode: Permanent vs Time-Based Scheduled */}
          <section className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h3 className="font-body text-label-md text-light-on-surface">Display Schedule</h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Run continuously as a permanent hero or schedule a time-based campaign window.
                </p>
              </div>
              <div className="inline-flex rounded-md border border-light-outline-variant overflow-hidden bg-light-surface-container-lowest">
                {(['permanent', 'scheduled'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDisplayType(mode)}
                    className={`px-gutter-md py-gutter-xs font-body text-label-sm capitalize ${
                      displayType === mode
                        ? 'bg-light-primary text-light-on-primary'
                        : 'text-light-on-surface hover:bg-light-surface-container-low'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {displayType === 'scheduled' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pt-1">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Start Date &amp; Time *
                  </span>
                  <input
                    id="bannerStartDate"
                    name="start_date"
                    type="datetime-local"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    End Date &amp; Time (optional)
                  </span>
                  <input
                    id="bannerEndDate"
                    name="end_date"
                    type="datetime-local"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                  />
                </label>
              </div>
            )}

            <label className="inline-flex items-center gap-gutter-xs font-body text-body-sm text-light-on-surface pt-1">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 rounded accent-light-primary"
              />
              <span>Banner enabled (live immediately when within schedule)</span>
            </label>
          </section>

          {/* Dual Viewport Media: Desktop (16:9) & Mobile (9:16) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
            {/* Desktop Media Box */}
            <section className="rounded-lg border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-xs">
                <div>
                  <h3 className="font-body text-label-md text-light-on-surface flex items-center gap-1">
                    <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">desktop_windows</span>
                    <span>Desktop Media (16:9) *</span>
                  </h3>
                </div>
                <div className="inline-flex rounded border border-light-outline-variant overflow-hidden">
                  {(['image', 'video'] as const).map((mt) => (
                    <button
                      key={mt}
                      type="button"
                      onClick={() => setDesktopMediaType(mt)}
                      className={`px-2.5 py-1 font-mono text-[11px] uppercase ${
                        desktopMediaType === mt
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-light-surface-container-lowest text-light-on-surface'
                      }`}
                    >
                      {mt}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Upload Desktop {desktopMediaType === 'video' ? 'Video (MP4/WebM/MOV, max 50MB)' : 'Image (JPG/PNG/WebP, max 10MB)'}
                </span>
                <input
                  type="file"
                  accept={desktopMediaType === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'image/*'}
                  onChange={(e) => setDesktopFile(e.target.files?.[0] ?? null)}
                  className="font-body text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">Or Paste Desktop Media URL</span>
                <input
                  value={desktopUrl}
                  onChange={(e) => setDesktopUrl(e.target.value)}
                  placeholder="/media/banners/desktop/... or https://..."
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                />
              </label>

              {desktopMediaType === 'video' && (
                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-sm flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-body text-label-sm text-light-on-surface">
                      Desktop Video Poster / Thumbnail
                    </span>
                    {desktopThumbUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setDesktopThumbUrl('');
                          setDesktopThumbFile(null);
                          setClearDesktopThumb(true);
                        }}
                        className="font-body text-[11px] text-light-error hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      setClearDesktopThumb(false);
                      setDesktopThumbFile(e.target.files?.[0] ?? null);
                    }}
                    className="font-body text-body-sm"
                  />
                  <input
                    value={desktopThumbUrl}
                    onChange={(e) => {
                      setClearDesktopThumb(false);
                      setDesktopThumbUrl(e.target.value);
                    }}
                    placeholder="Or poster image URL"
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                  />
                </div>
              )}
            </section>

            {/* Mobile Media Box */}
            <section className="rounded-lg border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-xs">
                <div>
                  <h3 className="font-body text-label-md text-light-on-surface flex items-center gap-1">
                    <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">smartphone</span>
                    <span>Mobile Media (9:16)</span>
                  </h3>
                </div>
                <div className="inline-flex rounded border border-light-outline-variant overflow-hidden">
                  {(['image', 'video'] as const).map((mt) => (
                    <button
                      key={mt}
                      type="button"
                      onClick={() => {
                        setClearMobile(false);
                        setMobileMediaType(mt);
                      }}
                      className={`px-2.5 py-1 font-mono text-[11px] uppercase ${
                        mobileMediaType === mt
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-light-surface-container-lowest text-light-on-surface'
                      }`}
                    >
                      {mt}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">
                  Upload Mobile {mobileMediaType === 'video' ? 'Video (MP4/WebM/MOV, max 50MB)' : 'Image (JPG/PNG/WebP, max 10MB)'}
                </span>
                <input
                  type="file"
                  accept={mobileMediaType === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'image/*'}
                  onChange={(e) => {
                    setClearMobile(false);
                    setMobileFile(e.target.files?.[0] ?? null);
                  }}
                  className="font-body text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Or Paste Mobile Media URL
                  </span>
                  {(mobileUrl || mobileFile) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileUrl('');
                        setMobileFile(null);
                        setMobileThumbUrl('');
                        setMobileThumbFile(null);
                        setClearMobile(true);
                      }}
                      className="font-body text-[11px] text-light-error hover:underline"
                    >
                      Clear mobile override
                    </button>
                  )}
                </div>
                <input
                  value={mobileUrl}
                  onChange={(e) => {
                    setClearMobile(false);
                    setMobileUrl(e.target.value);
                  }}
                  placeholder="Optional (falls back to desktop)"
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                />
              </label>

              {mobileMediaType === 'video' && (
                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-sm flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-body text-label-sm text-light-on-surface">
                      Mobile Video Poster / Thumbnail
                    </span>
                    {mobileThumbUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileThumbUrl('');
                          setMobileThumbFile(null);
                          setClearMobileThumb(true);
                        }}
                        className="font-body text-[11px] text-light-error hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      setClearMobile(false);
                      setClearMobileThumb(false);
                      setMobileThumbFile(e.target.files?.[0] ?? null);
                    }}
                    className="font-body text-body-sm"
                  />
                  <input
                    value={mobileThumbUrl}
                    onChange={(e) => {
                      setClearMobile(false);
                      setClearMobileThumb(false);
                      setMobileThumbUrl(e.target.value);
                    }}
                    placeholder="Or poster image URL"
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                  />
                </div>
              )}
            </section>
          </div>

          <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-end gap-gutter-xs">
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-md disabled:opacity-50"
            >
              {submitting ? 'Uploading & Saving...' : editing ? 'Save Banner' : 'Publish Banner'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
