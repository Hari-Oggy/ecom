import type { Pagination } from '../../types/catalog';

interface PaginationBarProps {
  pagination: Pagination;
  itemLabel: string;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
}

const LIMITS = [10, 25, 50, 100];

export function PaginationBar({
  pagination,
  itemLabel,
  onPageChange,
  onLimitChange,
}: PaginationBarProps) {
  const { page, limit, total_items, total_pages } = pagination;
  const start = total_items === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(total_items, page * limit);

  const visiblePages: number[] = [];
  const winStart = Math.max(1, page - 2);
  const winEnd = Math.min(total_pages, page + 2);
  for (let i = winStart; i <= winEnd; i += 1) {
    visiblePages.push(i);
  }

  return (
    <div className="px-gutter-md py-gutter-sm bg-light-surface-container-low border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-md whitespace-nowrap">
      <div className="flex flex-wrap items-center gap-gutter-md">
        <label className="inline-flex items-center gap-gutter-xs font-body text-label-sm text-light-on-surface-variant">
          <span>Rows per page:</span>
          <select
            aria-label={`Rows per page for ${itemLabel}`}
            value={limit}
            onChange={(e) => onLimitChange(Number(e.target.value))}
            className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-2 pr-7 py-1 font-mono text-mono-sm text-light-on-surface tabular-nums"
          >
            {LIMITS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <span className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
          Showing {start}&ndash;{end} of {total_items} {itemLabel} &bull; Page {page} of {total_pages}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(1)}
          className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm text-light-on-surface hover:bg-light-surface-container disabled:opacity-40 disabled:pointer-events-none"
        >
          First
        </button>
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm text-light-on-surface hover:bg-light-surface-container disabled:opacity-40 disabled:pointer-events-none"
        >
          Prev
        </button>
        {visiblePages.map((p) => (
          <button
            key={p}
            type="button"
            aria-current={p === page ? 'page' : undefined}
            onClick={() => onPageChange(p)}
            className={`px-2.5 py-1 rounded border font-mono text-mono-sm tabular-nums ${
              p === page
                ? 'bg-light-primary text-light-on-primary border-light-primary'
                : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container'
            }`}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          disabled={page >= total_pages}
          onClick={() => onPageChange(page + 1)}
          className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm text-light-on-surface hover:bg-light-surface-container disabled:opacity-40 disabled:pointer-events-none"
        >
          Next
        </button>
        <button
          type="button"
          disabled={page >= total_pages}
          onClick={() => onPageChange(total_pages)}
          className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm text-light-on-surface hover:bg-light-surface-container disabled:opacity-40 disabled:pointer-events-none"
        >
          Last
        </button>
      </div>
    </div>
  );
}
