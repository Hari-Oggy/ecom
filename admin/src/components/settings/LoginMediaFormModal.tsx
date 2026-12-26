import { useEffect, useState, type FormEvent } from 'react';
import { adminSettingsApi } from '../../api/adminSettings';
import type { LoginMediaItem, SiteSettings } from '../../types/settings';

interface LoginMediaFormModalProps {
  open: boolean;
  editing: LoginMediaItem | null;
  onClose: () => void;
  onSaved: (settings: SiteSettings, message: string) => void;
}

export function LoginMediaFormModal({ open, editing, onClose, onSaved }: LoginMediaFormModalProps) {
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [thumbUrl, setThumbUrl] = useState('');
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setMediaFile(null);
    setThumbFile(null);
    if (editing) {
      setMediaType(editing.media_type);
      setLabel(editing.label ?? '');
      setUrl(editing.url);
      setThumbUrl(editing.thumbnail_url ?? '');
    } else {
      setMediaType('image');
      setLabel('');
      setUrl('');
      setThumbUrl('');
    }
  }, [open, editing]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!editing && !mediaFile && !url.trim()) {
      setError('Upload an image/video file or enter a media URL.');
      return;
    }

    const fd = new FormData();
    if (editing) fd.append('id', editing.id);
    fd.append('media_type', mediaType);
    fd.append('label', label.trim());
    if (mediaFile) {
      fd.append('media_file', mediaFile);
    } else if (url.trim()) {
      fd.append('url', url.trim());
    }
    if (thumbFile) {
      fd.append('thumbnail_file', thumbFile);
    } else if (thumbUrl.trim()) {
      fd.append('thumbnail_url', thumbUrl.trim());
    }

    setSubmitting(true);
    const res = await adminSettingsApi.upsertLoginMedia(fd);
    setSubmitting(false);
    if (res.ok && res.data) {
      onSaved(res.data.settings, res.data.message);
      onClose();
    } else {
      setError(res.error?.message ?? 'Could not save login media.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/45 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-lg w-full max-w-lg overflow-hidden">
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            {editing ? 'Edit Admin Login Media' : 'Add Admin Login Media'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-gutter-lg flex flex-col gap-gutter-sm">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-light-error/40 bg-light-error-container text-light-on-error-container px-gutter-sm py-gutter-xs font-body text-body-sm"
            >
              {error}
            </div>
          )}

          <div className="inline-flex rounded-md border border-light-outline-variant overflow-hidden self-start">
            {(['image', 'video'] as const).map((mt) => (
              <button
                key={mt}
                type="button"
                onClick={() => setMediaType(mt)}
                className={`px-gutter-md py-gutter-xs font-mono text-[11px] uppercase ${
                  mediaType === mt
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest text-light-on-surface'
                }`}
              >
                {mt}
              </button>
            ))}
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-body text-label-sm text-light-on-surface-variant">Caption / Label</span>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Banarasi Silk Reel"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-body text-label-sm text-light-on-surface-variant">
              Upload {mediaType === 'video' ? 'Video (MP4/WebM/MOV, max 50MB)' : 'Image (JPG/PNG/WebP, max 10MB)'}
            </span>
            <input
              type="file"
              accept={mediaType === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'image/*'}
              onChange={(e) => setMediaFile(e.target.files?.[0] ?? null)}
              className="font-body text-body-sm"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-body text-label-sm text-light-on-surface-variant">Or Paste Media URL</span>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="/media/settings/login/... or https://..."
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
            />
          </label>

          {mediaType === 'video' && (
            <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-sm flex flex-col gap-gutter-xs">
              <span className="font-body text-label-sm text-light-on-surface">
                Video Thumbnail / Poster (optional)
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setThumbFile(e.target.files?.[0] ?? null)}
                className="font-body text-body-sm"
              />
              <input
                value={thumbUrl}
                onChange={(e) => setThumbUrl(e.target.value)}
                placeholder="Or poster image URL"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
              />
            </div>
          )}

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
              className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-md disabled:opacity-50"
            >
              {submitting ? 'Uploading...' : editing ? 'Save Slide' : 'Add Slide'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
