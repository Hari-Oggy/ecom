import { useEffect, useState, type FormEvent } from 'react';
import { adminSeoApi } from '../../api/adminSeo';
import type { AdminSeoItem } from '../../types/seo';

interface SeoRouteFormModalProps {
  open: boolean;
  editing: AdminSeoItem | null;
  onClose: () => void;
  onSaved: (item: AdminSeoItem, message: string) => void;
}

export function SeoRouteFormModal({ open, editing, onClose, onSaved }: SeoRouteFormModalProps) {
  const [pagePath, setPagePath] = useState('');
  const [entityType, setEntityType] = useState('page');
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [canonicalUrl, setCanonicalUrl] = useState('');
  const [robots, setRobots] = useState('index, follow');
  const [ogTitle, setOgTitle] = useState('');
  const [ogDescription, setOgDescription] = useState('');
  const [ogImageUrl, setOgImageUrl] = useState('');
  const [ogImageFile, setOgImageFile] = useState<File | null>(null);
  const [clearOgImage, setClearOgImage] = useState(false);
  const [ogType, setOgType] = useState('website');
  const [twitterCard, setTwitterCard] = useState('summary_large_image');
  const [structuredJson, setStructuredJson] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setOgImageFile(null);
    setClearOgImage(false);
    if (editing) {
      setPagePath(editing.page_path);
      setEntityType(editing.entity_type);
      setMetaTitle(editing.meta_title ?? '');
      setMetaDescription(editing.meta_description ?? '');
      setCanonicalUrl(editing.canonical_url ?? '');
      setRobots(editing.robots ?? 'index, follow');
      setOgTitle(editing.og_title ?? '');
      setOgDescription(editing.og_description ?? '');
      setOgImageUrl(editing.og_image_url ?? '');
      setOgType(editing.og_type ?? 'website');
      setTwitterCard(editing.twitter_card ?? 'summary_large_image');
      setStructuredJson(
        editing.structured_data ? JSON.stringify(editing.structured_data, null, 2) : '',
      );
    } else {
      setPagePath('/');
      setEntityType('page');
      setMetaTitle('');
      setMetaDescription('');
      setCanonicalUrl('');
      setRobots('index, follow');
      setOgTitle('');
      setOgDescription('');
      setOgImageUrl('');
      setOgType('website');
      setTwitterCard('summary_large_image');
      setStructuredJson('');
    }
  }, [open, editing]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (structuredJson.trim()) {
      try {
        JSON.parse(structuredJson);
      } catch {
        setError('Structured JSON-LD must be valid JSON.');
        return;
      }
    }

    const fd = new FormData();
    if (editing) fd.append('id', editing.id);
    fd.append('page_path', pagePath.trim());
    fd.append('entity_type', entityType);
    fd.append('meta_title', metaTitle.trim());
    fd.append('meta_description', metaDescription.trim());
    fd.append('canonical_url', canonicalUrl.trim());
    fd.append('robots', robots.trim());
    fd.append('og_title', ogTitle.trim());
    fd.append('og_description', ogDescription.trim());
    fd.append('og_type', ogType);
    fd.append('twitter_card', twitterCard);
    if (ogImageFile) {
      fd.append('og_image_file', ogImageFile);
    } else if (clearOgImage) {
      fd.append('clear_og_image', 'true');
    } else if (ogImageUrl.trim()) {
      fd.append('og_image_url', ogImageUrl.trim());
    }
    if (structuredJson.trim()) {
      fd.append('structured_data', structuredJson.trim());
    }

    setSubmitting(true);
    const res = await adminSeoApi.upsertRoute(fd);
    setSubmitting(false);
    if (res.ok && res.data) {
      onSaved(res.data.item, res.data.message);
      onClose();
    } else {
      setError(res.error?.message ?? 'Could not save SEO route.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/45 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seoFormTitle"
    >
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-lg w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between">
          <div>
            <h2 id="seoFormTitle" className="font-headline text-headline-sm text-light-on-surface">
              {editing ? 'Edit SEO Route' : 'Add SEO Route'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Configure search metadata, OpenGraph sharing tags, and JSON-LD structured data.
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="font-body text-label-sm text-light-on-surface-variant">Page Path *</span>
              <input
                id="seoPagePath"
                name="page_path"
                required
                value={pagePath}
                onChange={(e) => setPagePath(e.target.value)}
                placeholder="/collections/kanchipuram-silk"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Entity Type</span>
              <select
                id="seoEntityType"
                name="entity_type"
                value={entityType}
                onChange={(e) => setEntityType(e.target.value)}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              >
                <option value="page">Page</option>
                <option value="collection">Collection</option>
                <option value="product">Product</option>
                <option value="category">Category</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <div className="flex justify-between">
                <span className="font-body text-label-sm text-light-on-surface-variant">Meta Title</span>
                <span className={`font-mono text-[11px] ${metaTitle.length > 65 ? 'text-light-error' : 'text-light-on-surface-variant'}`}>
                  {metaTitle.length}/65
                </span>
              </div>
              <input
                id="seoMetaTitle"
                name="meta_title"
                value={metaTitle}
                onChange={(e) => setMetaTitle(e.target.value)}
                placeholder="Lunara Fashion | Handwoven Silk Sarees"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">Robots Directive</span>
              <select
                id="seoRobots"
                name="robots"
                value={robots}
                onChange={(e) => setRobots(e.target.value)}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
              >
                <option value="index, follow">index, follow</option>
                <option value="noindex, follow">noindex, follow</option>
                <option value="noindex, nofollow">noindex, nofollow</option>
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <div className="flex justify-between">
              <span className="font-body text-label-sm text-light-on-surface-variant">Meta Description</span>
              <span className={`font-mono text-[11px] ${metaDescription.length > 165 ? 'text-light-error' : 'text-light-on-surface-variant'}`}>
                {metaDescription.length}/165
              </span>
            </div>
            <textarea
              id="seoMetaDesc"
              name="meta_description"
              rows={2}
              value={metaDescription}
              onChange={(e) => setMetaDescription(e.target.value)}
              placeholder="Discover authentic Kanchipuram silks, Banarasi weaves, and boutique fabrics..."
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-body text-label-sm text-light-on-surface-variant">Canonical URL</span>
            <input
              id="seoCanonical"
              name="canonical_url"
              value={canonicalUrl}
              onChange={(e) => setCanonicalUrl(e.target.value)}
              placeholder="https://lunarafashion.in/collections/kanchipuram-silk"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
            />
          </label>

          <section className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
            <h3 className="font-body text-label-md text-light-on-surface">OpenGraph &amp; Social Share</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">OG Title</span>
                <input
                  id="seoOgTitle"
                  name="og_title"
                  value={ogTitle}
                  onChange={(e) => setOgTitle(e.target.value)}
                  placeholder="Defaults to meta title"
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">OG Type</span>
                <select
                  id="seoOgType"
                  name="og_type"
                  value={ogType}
                  onChange={(e) => setOgType(e.target.value)}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
                >
                  <option value="website">website</option>
                  <option value="product">product</option>
                  <option value="article">article</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">Twitter Card</span>
                <select
                  id="seoTwitterCard"
                  name="twitter_card"
                  value={twitterCard}
                  onChange={(e) => setTwitterCard(e.target.value)}
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
                >
                  <option value="summary_large_image">summary_large_image</option>
                  <option value="summary">summary</option>
                </select>
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <span className="font-body text-label-sm text-light-on-surface-variant">OG Description</span>
              <input
                value={ogDescription}
                onChange={(e) => setOgDescription(e.target.value)}
                placeholder="Defaults to meta description"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm items-end">
              <label className="flex flex-col gap-1">
                <span className="font-body text-label-sm text-light-on-surface-variant">Upload OG Image (1200×630)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    setClearOgImage(false);
                    setOgImageFile(e.target.files?.[0] ?? null);
                  }}
                  className="font-body text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="font-body text-label-sm text-light-on-surface-variant">Or Paste OG Image URL</span>
                  {ogImageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setOgImageUrl('');
                        setOgImageFile(null);
                        setClearOgImage(true);
                      }}
                      className="font-body text-[11px] text-light-error hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  value={ogImageUrl}
                  onChange={(e) => {
                    setClearOgImage(false);
                    setOgImageUrl(e.target.value);
                  }}
                  placeholder="/media/seo/... or https://..."
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                />
              </label>
            </div>
          </section>

          <label className="flex flex-col gap-1">
            <span className="font-body text-label-sm text-light-on-surface-variant">
              JSON-LD Structured Data (optional)
            </span>
            <textarea
              rows={5}
              value={structuredJson}
              onChange={(e) => setStructuredJson(e.target.value)}
              placeholder='{"@context": "https://schema.org", "@type": "WebPage", "name": "Lunara Fashion"}'
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm"
            />
          </label>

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
              {submitting ? 'Saving...' : editing ? 'Save SEO Route' : 'Create SEO Route'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
