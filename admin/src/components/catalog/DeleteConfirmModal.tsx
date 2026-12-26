interface DeleteConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  busy?: boolean;
  errorMessage?: string | null;
  canArchive?: boolean;
  onArchiveInstead?: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DeleteConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm Delete',
  busy = false,
  errorMessage,
  canArchive = false,
  onArchiveInstead,
  onConfirm,
  onCancel,
}: DeleteConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-light-on-surface/45 p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-confirm-title"
    >
      <div className="w-full max-w-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden shadow-xl">
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between bg-light-surface-container-low">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-title-lg text-light-error" aria-hidden="true">
              warning
            </span>
            <h2 id="delete-confirm-title" className="font-headline text-title-lg text-light-on-surface">
              {title}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onCancel}
            className="p-1 rounded hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-gutter-lg flex flex-col gap-gutter-sm">
          <p className="font-body text-body-md text-light-on-surface-variant">{description}</p>
          {errorMessage && (
            <div
              role="alert"
              className="rounded-md border border-light-error bg-light-error-container text-light-on-error-container p-gutter-sm font-body text-body-sm"
            >
              {errorMessage}
            </div>
          )}
        </div>

        <footer className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex flex-wrap items-center justify-end gap-gutter-sm">
          <button
            type="button"
            onClick={onCancel}
            className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md text-light-on-surface hover:bg-light-surface-container"
          >
            Cancel
          </button>
          {canArchive && onArchiveInstead && (
            <button
              type="button"
              disabled={busy}
              onClick={onArchiveInstead}
              className="px-gutter-md py-gutter-xs rounded bg-light-warning text-light-on-warning font-body text-label-md hover:opacity-90 disabled:opacity-60"
            >
              Archive Instead
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="px-gutter-md py-gutter-xs rounded bg-light-error text-light-on-error font-body text-label-md hover:opacity-90 disabled:opacity-60"
          >
            {busy ? 'Deleting...' : confirmLabel}
          </button>
        </footer>
      </div>
    </div>
  );
}
