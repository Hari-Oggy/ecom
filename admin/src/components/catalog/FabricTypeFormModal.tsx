import { type FormEvent, useEffect, useState } from 'react';
import { adminCatalogApi } from '../../api/adminCatalog';
import type { FabricTypeItem } from '../../types/catalog';

interface FabricTypeFormModalProps {
  open: boolean;
  editing: FabricTypeItem | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function FabricTypeFormModal({ open, editing, onClose, onSaved }: FabricTypeFormModalProps) {
  const [name, setName] = useState('');
  const [skuPrefix, setSkuPrefix] = useState('');
  const [widthValue, setWidthValue] = useState('');
  const [widthUnit, setWidthUnit] = useState('in');
  const [gsmCareNote, setGsmCareNote] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editing) {
      setName(editing.name);
      setSkuPrefix(editing.sku_prefix);
      setWidthValue(editing.default_width_value !== null ? String(editing.default_width_value) : '');
      setWidthUnit(editing.default_width_unit ?? 'in');
      setGsmCareNote(editing.gsm_care_note ?? '');
      setIsActive(editing.is_active);
    } else {
      setName('');
      setSkuPrefix('');
      setWidthValue('44');
      setWidthUnit('in');
      setGsmCareNote('');
      setIsActive(true);
    }
  }, [open, editing]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);

    const parsedWidth = widthValue.trim() ? Number(widthValue) : null;
    const res = await adminCatalogApi.upsertFabricType({
      id: editing?.id,
      name: name.trim().toUpperCase(),
      sku_prefix: skuPrefix.trim().toUpperCase(),
      default_width_value: parsedWidth,
      default_width_unit: widthUnit,
      gsm_care_note: gsmCareNote.trim() || null,
      is_active: isActive,
    });
    setSaving(false);

    if (res.ok && res.data) {
      onSaved(res.data.message);
      onClose();
    } else {
      setErrorMsg(res.error?.message ?? 'Could not save fabric type.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/40 p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fabric-modal-title"
    >
      <form
        method="post"
        onSubmit={handleSubmit}
        className="w-full max-w-xl rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden shadow-xl"
      >
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between bg-light-surface-container-low">
          <div>
            <h2 id="fabric-modal-title" className="font-headline text-headline-md text-light-on-surface">
              {editing ? `Edit Fabric Type — ${editing.name}` : 'Add Fabric Type'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Updates the dynamic cloth registry, filter dropdown, and Product selector live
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

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md">
            <label className="sm:col-span-8 flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">Cloth / Fabric Name *</span>
              <input
                id="fabName"
                name="name"
                type="text"
                required
                value={name}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  if (!editing && !skuPrefix) {
                    setSkuPrefix(val.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase());
                  }
                }}
                placeholder="e.g. KANCHEEPURAM SILK"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md uppercase"
              />
            </label>

            <label className="sm:col-span-4 flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">SKU Prefix *</span>
              <input
                id="fabPrefix"
                name="sku_prefix"
                type="text"
                required
                minLength={2}
                maxLength={16}
                value={skuPrefix}
                onChange={(e) => setSkuPrefix(e.target.value.toUpperCase())}
                placeholder="KNS"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm uppercase"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md">
            <div className="sm:col-span-5 flex flex-col gap-1">
              <label htmlFor="fabWidth" className="font-body text-label-md text-light-on-surface">
                Default Width (Panna)
              </label>
              <div className="flex gap-gutter-xs">
                <input
                  id="fabWidth"
                  name="default_width_value"
                  type="number"
                  step="0.5"
                  min="1"
                  value={widthValue}
                  onChange={(e) => setWidthValue(e.target.value)}
                  placeholder="44"
                  className="flex-1 rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm tabular-nums"
                />
                <select
                  aria-label="Width unit"
                  value={widthUnit}
                  onChange={(e) => setWidthUnit(e.target.value)}
                  className="w-20 rounded-md border border-light-outline-variant bg-light-surface-container-low px-2 py-gutter-xs font-mono text-mono-sm"
                >
                  <option value="in">in</option>
                  <option value="cm">cm</option>
                  <option value="m">m</option>
                </select>
              </div>
            </div>

            <label className="sm:col-span-7 flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">GSM / Care Note</span>
              <input
                id="fabGsmNote"
                name="gsm_care_note"
                type="text"
                value={gsmCareNote}
                onChange={(e) => setGsmCareNote(e.target.value)}
                placeholder="120 GSM • Dry clean only"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
            <input
              id="fabIsActive"
              name="is_active"
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded border-light-outline accent-light-primary"
            />
            <span className="font-body text-body-sm text-light-on-surface">
              Active in Product form selector
            </span>
          </label>
        </div>

        <footer className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            POST /api/admin/fabric-types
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Save Fabric Type'}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
