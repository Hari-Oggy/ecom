import { useEffect, useState } from 'react';
import { adminBannersApi } from '../api/adminBanners';
import { AdminLayout } from '../components/AdminLayout';
import { BannerFormModal } from '../components/banners/BannerFormModal';
import { BannerPreviewModal } from '../components/banners/BannerPreviewModal';
import { DeleteConfirmModal } from '../components/catalog/DeleteConfirmModal';
import { PaginationBar } from '../components/catalog/PaginationBar';
import { useBannersStore } from '../store/useBannersStore';
import type { BannerItem } from '../types/banners';

function liveBadgeClass(status: string): string {
  switch (status) {
    case 'LIVE':
      return 'bg-light-success-container text-light-on-success-container';
    case 'SCHEDULED':
      return 'bg-light-secondary-container text-light-on-secondary-container';
    case 'EXPIRED':
      return 'bg-light-error-container text-light-on-error-container';
    default:
      return 'bg-light-warning-container text-light-on-warning-container';
  }
}

function MediaThumb({ url, mediaType, poster, aspect }: { url: string | null; mediaType: string | null; poster: string | null; aspect: string }) {
  if (!url) {
    return (
      <div className={`${aspect} rounded border border-dashed border-light-outline-variant bg-light-surface-container-low flex items-center justify-center font-body text-[11px] text-light-on-surface-variant`}>
        Fallback
      </div>
    );
  }
  const src = mediaType === 'video' && poster ? poster : url;
  return (
    <div className={`${aspect} relative rounded overflow-hidden border border-light-outline-variant bg-black`}>
      {mediaType === 'video' && !poster ? (
        <video src={url} muted className="w-full h-full object-cover" />
      ) : (
        <img src={src} alt="" className="w-full h-full object-cover" />
      )}
      {mediaType === 'video' && (
        <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/70 text-white font-mono text-[9px] uppercase">
          video
        </span>
      )}
    </div>
  );
}

export function BannersPage() {
  const {
    kpiCards,
    banners,
    pagination,
    loading,
    toast,
    search,
    displayTypeFilter,
    statusFilter,
    mediaTypeFilter,
    viewMode,
    setToast,
    setSearch,
    setViewMode,
    setFilters,
    clearFilters,
    fetchBanners,
  } = useBannersStore();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BannerItem | null>(null);
  const [previewing, setPreviewing] = useState<BannerItem | null>(null);
  const [deleting, setDeleting] = useState<BannerItem | null>(null);

  useEffect(() => {
    void fetchBanners();
  }, [fetchBanners]);

  useEffect(() => {
    const t = window.setTimeout(() => void fetchBanners({ page: 1 }), 250);
    return () => window.clearTimeout(t);
  }, [search, fetchBanners]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast, setToast]);

  const handleToggle = async (b: BannerItem) => {
    const res = await adminBannersApi.toggleActive(b.id, !b.is_active);
    if (res.ok && res.data) {
      setToast({ kind: 'success', text: res.data.message });
      void fetchBanners();
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Toggle failed.' });
    }
  };

  const handleMove = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= banners.length) return;
    const next = [...banners];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    const res = await adminBannersApi.reorderBanners(next.map((b) => b.id));
    if (res.ok && res.data) {
      setToast({ kind: 'success', text: res.data.message });
      void fetchBanners();
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Reorder failed.' });
    }
  };

  const handleDuplicate = async (b: BannerItem) => {
    const res = await adminBannersApi.duplicateBanner(b.id);
    if (res.ok && res.data) {
      setToast({ kind: 'success', text: res.data.message });
      void fetchBanners();
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Duplicate failed.' });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    const res = await adminBannersApi.deleteBanner(deleting.id);
    setDeleting(null);
    if (res.ok && res.data) {
      setToast({ kind: 'success', text: res.data.message });
      void fetchBanners();
    } else {
      setToast({ kind: 'error', text: res.error?.message ?? 'Delete failed.' });
    }
  };

  return (
    <AdminLayout
      title="Banner Management"
      subtitle="Permanent & scheduled hero campaigns with separate desktop & mobile image/video media"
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
          <span>New Banner</span>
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

        {/* Filters & View Switch */}
        <section className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <label className="relative flex items-center w-60">
              <span
                aria-hidden="true"
                className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-md pointer-events-none"
              >
                search
              </span>
              <input
                id="bannerSearchInput"
                name="banner_search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, route..."
                className="w-full rounded-full border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-xs font-body text-body-sm"
              />
            </label>
            <select
              id="bannerScheduleFilter"
              name="display_type"
              aria-label="Filter by schedule type"
              value={displayTypeFilter}
              onChange={(e) => setFilters({ displayTypeFilter: e.target.value })}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
            >
              <option value="ALL">All Schedules</option>
              <option value="permanent">Permanent</option>
              <option value="scheduled">Scheduled (Time-Based)</option>
            </select>
            <select
              id="bannerStatusFilter"
              name="banner_status"
              aria-label="Filter by live status"
              value={statusFilter}
              onChange={(e) => setFilters({ statusFilter: e.target.value })}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
            >
              <option value="ALL">All Statuses</option>
              <option value="LIVE">Live</option>
              <option value="SCHEDULED">Scheduled Upcoming</option>
              <option value="EXPIRED">Expired</option>
              <option value="INACTIVE">Inactive</option>
            </select>
            <select
              id="bannerMediaFilter"
              name="media_type"
              aria-label="Filter by media type"
              value={mediaTypeFilter}
              onChange={(e) => setFilters({ mediaTypeFilter: e.target.value })}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
            >
              <option value="ALL">Image &amp; Video</option>
              <option value="image">Image Only</option>
              <option value="video">Video</option>
            </select>
            <button
              type="button"
              onClick={clearFilters}
              className="font-body text-label-sm text-light-primary hover:underline"
            >
              Clear
            </button>
          </div>

          <div className="inline-flex rounded-md border border-light-outline-variant overflow-hidden bg-light-surface-container-lowest">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 px-gutter-sm py-gutter-xs font-body text-label-sm ${
                viewMode === 'table' ? 'bg-light-primary text-light-on-primary' : 'text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">table_rows</span>
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1 px-gutter-sm py-gutter-xs font-body text-label-sm ${
                viewMode === 'cards' ? 'bg-light-primary text-light-on-primary' : 'text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">grid_view</span>
              <span>Cards</span>
            </button>
          </div>
        </section>

        {viewMode === 'table' ? (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[960px]">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="pl-gutter-md pr-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Order</th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Desktop (16:9)</th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Mobile (9:16)</th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Title &amp; Target Route</th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Schedule &amp; Status</th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface-variant">Active</th>
                    <th className="pl-gutter-xs pr-gutter-md py-gutter-sm font-body text-label-md text-light-on-surface-variant text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {banners.length > 0 ? (
                    banners.map((b, idx) => (
                      <tr key={b.id} className="hover:bg-light-surface-container-low/60">
                        <td className="pl-gutter-md pr-gutter-xs py-gutter-sm whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <span className="font-mono text-mono-sm text-light-on-surface tabular-nums w-5">
                              #{b.display_order}
                            </span>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => void handleMove(idx, -1)}
                              aria-label="Move up"
                              className="p-0.5 rounded hover:bg-light-surface-container disabled:opacity-30"
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">keyboard_arrow_up</span>
                            </button>
                            <button
                              type="button"
                              disabled={idx === banners.length - 1}
                              onClick={() => void handleMove(idx, 1)}
                              aria-label="Move down"
                              className="p-0.5 rounded hover:bg-light-surface-container disabled:opacity-30"
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">keyboard_arrow_down</span>
                            </button>
                          </div>
                        </td>
                        <td className="px-gutter-xs py-gutter-sm">
                          <MediaThumb
                            url={b.image_video}
                            mediaType={b.media_type}
                            poster={b.thumbnail_url}
                            aspect="w-28 aspect-[16/9]"
                          />
                        </td>
                        <td className="px-gutter-xs py-gutter-sm">
                          <MediaThumb
                            url={b.mobile_image_video}
                            mediaType={b.mobile_media_type}
                            poster={b.mobile_thumbnail_url}
                            aspect="w-10 aspect-[9/16]"
                          />
                        </td>
                        <td className="px-gutter-xs py-gutter-sm max-w-[240px]">
                          <div className="font-body text-label-md text-light-on-surface truncate">
                            {b.title || 'Untitled Banner'}
                          </div>
                          <div className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                            {b.redirect_url || 'No target URL'}
                          </div>
                        </td>
                        <td className="px-gutter-xs py-gutter-sm">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`inline-flex px-2 py-0.5 rounded-full font-body text-label-sm ${liveBadgeClass(b.live_status)}`}>
                              {b.live_status}
                            </span>
                            <span className="font-mono text-[11px] uppercase text-light-on-surface-variant">
                              {b.display_type}
                            </span>
                          </div>
                          {b.display_type === 'scheduled' && (
                            <div className="font-body text-[12px] text-light-on-surface-variant mt-0.5">
                              {b.start_date ? new Date(b.start_date).toLocaleString() : '—'}
                              {b.end_date ? ` → ${new Date(b.end_date).toLocaleString()}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="px-gutter-xs py-gutter-sm">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={b.is_active}
                            onClick={() => void handleToggle(b)}
                            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                              b.is_active ? 'bg-light-primary' : 'bg-light-outline-variant'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                b.is_active ? 'translate-x-4' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </td>
                        <td className="pl-gutter-xs pr-gutter-md py-gutter-sm text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPreviewing(b)}
                            title="Preview Desktop & Mobile"
                            className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-primary"
                          >
                            <span className="material-symbols-outlined text-title-md" aria-hidden="true">visibility</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(b);
                              setFormOpen(true);
                            }}
                            title="Edit Banner"
                            className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-primary"
                          >
                            <span className="material-symbols-outlined text-title-md" aria-hidden="true">edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDuplicate(b)}
                            title="Duplicate as Draft"
                            className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-primary"
                          >
                            <span className="material-symbols-outlined text-title-md" aria-hidden="true">content_copy</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(b)}
                            title="Delete Banner"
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
                        colSpan={7}
                        className="px-gutter-md py-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant"
                      >
                        {loading ? 'Loading banners...' : 'No banners found. Click "New Banner" to publish your first hero campaign.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              pagination={pagination}
              itemLabel="banners"
              onPageChange={(page) => void fetchBanners({ page })}
              onLimitChange={(limit) => void fetchBanners({ page: 1, limit })}
            />
          </section>
        ) : (
          <section className="flex flex-col gap-gutter-md">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
              {banners.map((b) => (
                <article
                  key={b.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden flex flex-col"
                >
                  <div className="p-gutter-sm bg-light-surface-container-low flex items-end gap-gutter-sm">
                    <div className="flex-1">
                      <MediaThumb
                        url={b.image_video}
                        mediaType={b.media_type}
                        poster={b.thumbnail_url}
                        aspect="w-full aspect-[16/9]"
                      />
                    </div>
                    <div className="w-12 shrink-0">
                      <MediaThumb
                        url={b.mobile_image_video}
                        mediaType={b.mobile_media_type}
                        poster={b.mobile_thumbnail_url}
                        aspect="w-full aspect-[9/16]"
                      />
                    </div>
                  </div>
                  <div className="p-gutter-md flex-1 flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded-full font-body text-label-sm ${liveBadgeClass(b.live_status)}`}>
                        {b.live_status}
                      </span>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant">
                        #{b.display_order} &bull; {b.display_type}
                      </span>
                    </div>
                    <h3 className="font-body text-label-md text-light-on-surface truncate">
                      {b.title || 'Untitled Banner'}
                    </h3>
                    <div className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                      {b.redirect_url || 'No target route'}
                    </div>
                    <div className="pt-gutter-sm mt-auto border-t border-light-outline-variant flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setPreviewing(b)}
                        className="font-body text-label-sm text-light-primary hover:underline"
                      >
                        Preview
                      </button>
                      <div className="flex items-center gap-gutter-sm">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(b);
                            setFormOpen(true);
                          }}
                          className="font-body text-label-sm text-light-on-surface hover:text-light-primary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(b)}
                          className="font-body text-label-sm text-light-error hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <div className="rounded-lg border border-light-outline-variant overflow-hidden">
              <PaginationBar
                pagination={pagination}
                itemLabel="banners"
                onPageChange={(page) => void fetchBanners({ page })}
                onLimitChange={(limit) => void fetchBanners({ page: 1, limit })}
              />
            </div>
          </section>
        )}
      </div>

      <BannerFormModal
        open={formOpen}
        editing={editing}
        onClose={() => setFormOpen(false)}
        onSaved={(_saved, msg) => {
          setToast({ kind: 'success', text: msg });
          void fetchBanners();
        }}
      />

      <BannerPreviewModal banner={previewing} onClose={() => setPreviewing(null)} />

      <DeleteConfirmModal
        open={deleting !== null}
        title="Delete Storefront Banner?"
        description={
          deleting
            ? `Permanently delete "${deleting.title || 'Untitled Banner'}" and remove it from the storefront carousel?`
            : ''
        }
        onCancel={() => setDeleting(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </AdminLayout>
  );
}
