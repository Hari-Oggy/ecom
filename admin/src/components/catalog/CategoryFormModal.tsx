import { type FormEvent, useEffect, useState } from 'react';
import { adminCatalogApi } from '../../api/adminCatalog';
import type { CategoryItem } from '../../types/catalog';

interface CategoryFormModalProps {
  open: boolean;
  editing: CategoryItem | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function toSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function CategoryFormModal({ open, editing, onClose, onSaved }: CategoryFormModalProps) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [subtitle, setSubtitle] = useState('');
  const [displayType, setDisplayType] = useState<'permanent' | 'scheduled'>('permanent');
  const [isActive, setIsActive] = useState(true);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setCoverFile(null);
    if (editing) {
      setTitle(editing.title ?? '');
      setSlug(editing.slug);
      setSlugTouched(true);
      setSubtitle(editing.subtitle ?? '');
      setDisplayType(editing.display_type === 'scheduled' ? 'scheduled' : 'permanent');
      setIsActive(editing.is_active);
      setCoverPreview(editing.image_video);
    } else {
      setTitle('');
      setSlug('');
      setSlugTouched(false);
      setSubtitle('');
      setDisplayType('permanent');
      setIsActive(true);
      setCoverPreview(null);
    }
  }, [open, editing]);

  if (!open) return null;

  const handleFileChange = (file: File | null) => {
    setCoverFile(file);
    if (file) {
      setCoverPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);

    const fd = new FormData();
    if (editing?.id) fd.append('id', editing.id);
    fd.append('title', title.trim());
    fd.append('slug', slug.trim() || toSlug(title));
    fd.append('subtitle', subtitle.trim());
    fd.append('display_type', displayType);
    fd.append('is_active', String(isActive));
    if (coverFile) {
      fd.append('image_video', coverFile);
    }

    const res = await adminCatalogApi.upsertCategory(fd);
    setSaving(false);

    if (res.ok && res.data) {
      onSaved(res.data.message);
      onClose();
    } else {
      setErrorMsg(res.error?.message ?? 'Could not save category.');
    }
  };

  const isVideoPreview =
    coverFile?.type.startsWith('video/') ||
    (!!coverPreview && /\.(mp4|webm|mov)(\?|$)/i.test(coverPreview));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/40 p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-modal-title"
    >
      <form
        method="post"
        onSubmit={handleSubmit}
        className="w-full max-w-xl rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden shadow-xl"
      >
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between bg-light-surface-container-low">
          <div>
            <h2 id="category-modal-title" className="font-headline text-headline-md text-light-on-surface">
              {editing ? `Edit Category — ${editing.title ?? editing.slug}` : 'Add Category'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Unified create/update endpoint with cover image or video upload
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="w-8 h-8 rounded-md border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-gutter-lg flex flex-col gap-gutter-md">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-light-error bg-light-error-container text-light-on-error-container p-gutter-sm font-body text-body-sm"
            >
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">Title *</span>
              <input
                id="catTitle"
                name="title"
                type="text"
                required
                value={title}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitle(val);
                  if (!slugTouched) setSlug(toSlug(val));
                }}
                placeholder="Festive Heritage"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">Slug (Unique) *</span>
              <input
                id="catSlug"
                name="slug"
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder="festive-heritage"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md items-end">
            <label className="sm:col-span-7 flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">Subtitle</span>
              <input
                id="catSubtitle"
                name="subtitle"
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Zari weaves & heirloom drapes"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>

            <label className="sm:col-span-5 flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">Display Type</span>
              <select
                id="catDisplayType"
                name="display_type"
                value={displayType}
                onChange={(e) => setDisplayType(e.target.value as 'permanent' | 'scheduled')}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
              >
                <option value="permanent">permanent</option>
                <option value="scheduled">scheduled</option>
              </select>
            </label>
          </div>

          <div className="rounded-md border-2 border-dashed border-light-outline bg-light-surface-container-low p-gutter-sm flex items-center gap-gutter-md">
            {coverPreview ? (
              isVideoPreview ? (
                <video
                  src={coverPreview}
                  muted
                  playsInline
                  className="w-14 h-14 rounded object-cover border border-light-outline-variant shrink-0"
                />
              ) : (
                <img
                  src={coverPreview}
                  alt="Category cover preview"
                  className="w-14 h-14 rounded object-cover border border-light-outline-variant shrink-0"
                />
              )
            ) : (
              <div className="w-14 h-14 rounded bg-light-surface-container border border-light-outline-variant flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-title-md text-light-on-surface-variant" aria-hidden="true">
                  perm_media
                </span>
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="font-body text-label-sm text-light-on-surface">Cover Media Upload (image_video)</div>
              <input
                id="catCoverFile"
                name="image_video"
                type="file"
                accept="image/*,video/mp4,video/webm,video/quicktime"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full text-body-sm font-mono file:mr-2 file:py-1 file:px-2 file:rounded file:border file:border-light-outline-variant file:bg-light-surface-container-lowest file:text-light-primary file:font-mono file:text-mono-sm"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
            <input
              id="catIsActive"
              name="is_active"
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded border-light-outline accent-light-primary"
            />
            <span className="font-body text-body-sm text-light-on-surface">Active on storefront</span>
          </label>
        </div>

        <footer className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            POST /api/admin/categories
          </span>
          <div className="flex gap-gutter-sm">
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-gutter-lg py-gutter-xs rounded bg-light-primary text-light-on-primary disabled:opacity-60 font-body text-label-md"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Save Category'}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
