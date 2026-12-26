import { useEffect, useState } from 'react';
import { adminSeoApi } from '../api/adminSeo';
import { AdminLayout } from '../components/AdminLayout';
import { DeleteConfirmModal } from '../components/catalog/DeleteConfirmModal';
import { PaginationBar } from '../components/catalog/PaginationBar';
import { SeoPreviewModal } from '../components/seo/SeoPreviewModal';
import { SeoRouteFormModal } from '../components/seo/SeoRouteFormModal';
import { useSeoStore } from '../store/useSeoStore';
import type { AdminSeoItem } from '../types/seo';

function healthBadge(health: string): string {
  if (health === 'GOOD') return 'bg-light-success-container text-light-on-success-container';
  if (health === 'WARNING') return 'bg-light-warning-container text-light-on-warning-container';
  return 'bg-light-error-container text-light-on-error-container';
}

function OgThumb({ url }: { url: string | null }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <div className="w-20 aspect-[1200/630] rounded border border-dashed border-light-outline-variant bg-light-surface-container-low flex items-center justify-center text-light-on-surface-variant">
        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
          {url ? 'broken_image' : 'image'}
        </span>
      </div>
    );
  }
  return (
    <img
      src={url}
      alt=""
      onError={() => setFailed(true)}
      className="w-20 aspect-[1200/630] rounded border border-light-outline-variant object-cover"
    />
  );
}

export function SeoCmsPage() {
  const {
    kpiCards,
    routes,
    pagination,
    loading,
    toast,
    search,
    entityTypeFilter,
    healthFilter,
    robotsFilter,
    setToast,
    setSearch,
    setFilters,
    clearFilters,
    fetchRoutes,
  } = useSeoStore();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AdminSeoItem | null>(null);
  const [previewing, setPreviewing] = useState<AdminSeoItem | null>(null);
  const [deleting, setDeleting] = useState<AdminSeoItem | null>(null);

  useEffect(() => {
    void fetchRoutes();
  }, [fetchRoutes]);

  useEffect(() => {
    const t = window.setTimeout(() => void fetchRoutes({ page: 1 }), 250);
    return () => window.clearTimeout(t);
  }, [search, fetchRoutes]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast, setToast]);

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    const res = await adminSeoApi.deleteRoute(deleting.id);
    setDeleting(null);
    if (res.ok && res.data) {
      setToast({ kind: 'success', text: res.data.message });
      void fetchRoutes();
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Delete failed.' });
    }
  };

  return (
    <AdminLayout
      title="SEO & Storefront CMS"
      subtitle="Manage route meta tags, OpenGraph social cards, robots directives, and JSON-LD schema"
      showSearch={false}
      headerAction={
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-md shrink-0 whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">add</span>
          <span>Add SEO Route</span>
        </button>
      }
    >
      <div className="flex flex-col gap-gutter-md">
        {toast && (
          <div
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-md border px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm ${
              toast.kind === 'success'
                ? 'bg-light-success-container border-light-success/40 text-light-on-success-container'
                : 'bg-light-error-container border-light-error/40 text-light-on-error-container'
            }`}
          >
            <span className="font-body text-body-sm">{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} aria-label="Dismiss toast">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
            </button>
          </div>
        )}

        {/* 4 Backend KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-sm">
          {kpiCards.map((card) => (
            <div
              key={card.key}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1"
            >
              <span className="font-body text-label-sm text-light-on-surface-variant">{card.title}</span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {card.value}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">{card.subtitle}</span>
            </div>
          ))}
        </section>

        {/* Filters */}
        <section className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <label className="relative flex items-center w-64">
            <span
              aria-hidden="true"
              className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-md pointer-events-none"
            >
              search
            </span>
            <input
              id="seoSearchInput"
              name="seo_search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search path, meta title..."
              className="w-full rounded-full border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-xs font-body text-body-sm"
            />
          </label>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <select
              id="seoEntityFilter"
              name="entity_type"
              aria-label="Filter by entity type"
              value={entityTypeFilter}
              onChange={(e) => setFilters({ entityTypeFilter: e.target.value })}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
            >
              <option value="ALL">All Entities</option>
              <option value="page">Page</option>
              <option value="collection">Collection</option>
              <option value="product">Product</option>
              <option value="category">Category</option>
            </select>
            <select
              id="seoHealthFilter"
              name="health_filter"
              aria-label="Filter by SEO health"
              value={healthFilter}
              onChange={(e) => setFilters({ healthFilter: e.target.value })}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
            >
              <option value="ALL">All Health</option>
              <option value="GOOD">Healthy</option>
              <option value="WARNING">Warning</option>
              <option value="MISSING">Missing Fields</option>
            </select>
            <select
              id="seoRobotsFilter"
              name="robots_filter"
              aria-label="Filter by robots"
              value={robotsFilter}
              onChange={(e) => setFilters({ robotsFilter: e.target.value })}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
            >
              <option value="ALL">All Robots</option>
              <option value="INDEX">Indexable</option>
              <option value="NOINDEX">Noindex</option>
            </select>
            <button
              type="button"
              onClick={clearFilters}
              className="font-body text-label-sm text-light-primary hover:underline"
            >
              Clear
            </button>
          </div>
        </section>

        {/* Table */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="pl-gutter-md pr-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Page Path &amp; Entity</th>
                  <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Meta Title &amp; Description</th>
                  <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">OG Preview</th>
                  <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Robots &amp; Schema</th>
                  <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Health</th>
                  <th className="pl-gutter-xs pr-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {routes.length > 0 ? (
                  routes.map((item) => (
                    <tr key={item.id} className="hover:bg-light-surface-container-low/60">
                      <td className="pl-gutter-md pr-gutter-xs py-gutter-sm">
                        <div className="font-mono text-mono-sm text-light-primary">{item.page_path}</div>
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-light-surface-container font-mono text-[10px] uppercase text-light-on-surface-variant">
                          {item.entity_type}
                        </span>
                      </td>
                      <td className="px-gutter-xs py-gutter-sm max-w-[280px]">
                        <div className="font-body text-label-md text-light-on-surface truncate">
                          {item.meta_title || 'Missing title'}
                        </div>
                        <div className="font-body text-body-sm text-light-on-surface-variant truncate">
                          {item.meta_description || 'No description'}
                        </div>
                      </td>
                      <td className="px-gutter-xs py-gutter-sm">
                        <OgThumb url={item.og_image_url} />
                      </td>
                      <td className="px-gutter-xs py-gutter-sm">
                        <div className="font-mono text-mono-sm text-light-on-surface">
                          {item.robots || 'index, follow'}
                        </div>
                        <div className="font-body text-[12px] text-light-on-surface-variant">
                          {item.structured_data ? 'JSON-LD attached' : 'No schema'}
                        </div>
                      </td>
                      <td className="px-gutter-xs py-gutter-sm">
                        <span className={`inline-flex px-2 py-0.5 rounded-full font-body text-label-sm ${healthBadge(item.health)}`}>
                          {item.health}
                        </span>
                        {item.health_issues.length > 0 && (
                          <div className="font-body text-[11px] text-light-on-surface-variant mt-0.5 max-w-[160px] truncate" title={item.health_issues.join(', ')}>
                            {item.health_issues[0]}
                          </div>
                        )}
                      </td>
                      <td className="pl-gutter-xs pr-gutter-md py-gutter-sm text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPreviewing(item)}
                          title="Preview SERP & OpenGraph"
                          className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-primary"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">visibility</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(item);
                            setFormOpen(true);
                          }}
                          title="Edit SEO Route"
                          className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-primary"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(item)}
                          title="Delete SEO Route"
                          className="p-1.5 rounded hover:bg-light-error-container text-light-on-surface-variant hover:text-light-error"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">delete</span>
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-gutter-md py-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant"
                    >
                      {loading ? 'Loading SEO routes...' : 'No SEO routes configured yet. Click "Add SEO Route" to add your first page.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            pagination={pagination}
            itemLabel="routes"
            onPageChange={(page) => void fetchRoutes({ page })}
            onLimitChange={(limit) => void fetchRoutes({ page: 1, limit })}
          />
        </section>
      </div>

      <SeoRouteFormModal
        open={formOpen}
        editing={editing}
        onClose={() => setFormOpen(false)}
        onSaved={(_saved, msg) => {
          setToast({ kind: 'success', text: msg });
          void fetchRoutes();
        }}
      />

      <SeoPreviewModal item={previewing} onClose={() => setPreviewing(null)} />

      <DeleteConfirmModal
        open={deleting !== null}
        title="Delete SEO Route?"
        description={
          deleting ? `Permanently delete SEO metadata for "${deleting.page_path}"?` : ''
        }
        onCancel={() => setDeleting(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </AdminLayout>
  );
}
