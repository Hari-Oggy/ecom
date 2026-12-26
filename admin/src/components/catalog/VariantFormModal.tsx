import { type FormEvent, useEffect, useState } from 'react';
import { adminCatalogApi } from '../../api/adminCatalog';
import type { ProductItem, ProductVariant } from '../../types/catalog';

interface VariantFormModalProps {
  open: boolean;
  product: ProductItem | null;
  editing: ProductVariant | null;
  skuPrefix?: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const LENGTH_PRESETS = [1, 1.5, 2.5, 3, 5, 5.5, 6.2];
const WIDTH_PRESETS = [36, 42, 44, 45, 54, 58];
const COLOR_PRESETS = [
  { name: 'Wine Burgundy', hex: '#3F081E' },
  { name: 'Dusty Rose', hex: '#8F4955' },
  { name: 'Emerald', hex: '#006D3A' },
  { name: 'Ivory Gold', hex: '#C69F63' },
  { name: 'Charcoal', hex: '#201A1C' },
];

export function VariantFormModal({
  open,
  product,
  editing,
  skuPrefix = 'LF',
  onClose,
  onSaved,
}: VariantFormModalProps) {
  const [colorName, setColorName] = useState('');
  const [colorHex, setColorHex] = useState('#3F081E');
  const [lenVal, setLenVal] = useState('2.5');
  const [lenUnit, setLenUnit] = useState('m');
  const [widVal, setWidVal] = useState('44');
  const [widUnit, setWidUnit] = useState('in');
  const [sku, setSku] = useState('');
  const [skuTouched, setSkuTouched] = useState(false);
  const [usePriceOverride, setUsePriceOverride] = useState(false);
  const [priceOverride, setPriceOverride] = useState('');
  const [stockQty, setStockQty] = useState('10');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !product) return;
    setErrorMsg(null);
    if (editing) {
      setColorName(editing.color_name ?? '');
      setColorHex(editing.color_hex ?? '#3F081E');
      setLenVal(editing.length_value !== null ? String(editing.length_value) : '');
      setLenUnit(editing.length_unit ?? 'm');
      setWidVal(editing.width_value !== null ? String(editing.width_value) : '');
      setWidUnit(editing.width_unit ?? 'in');
      setSku(editing.sku);
      setSkuTouched(true);
      setUsePriceOverride(editing.price_override !== null);
      setPriceOverride(editing.price_override !== null ? String(editing.price_override) : '');
      setStockQty(String(editing.stock_quantity));
    } else {
      setColorName('');
      setColorHex('#3F081E');
      setLenVal(product.default_length_value !== null ? String(product.default_length_value) : '2.5');
      setLenUnit(product.default_length_unit ?? 'm');
      setWidVal(product.default_width_value !== null ? String(product.default_width_value) : '44');
      setWidUnit(product.default_width_unit ?? 'in');
      setSku('');
      setSkuTouched(false);
      setUsePriceOverride(false);
      setPriceOverride('');
      setStockQty('10');
    }
  }, [open, product, editing]);

  useEffect(() => {
    if (!open || editing || skuTouched || !product) return;
    const fabCode = (skuPrefix || product.fabric_type?.slice(0, 3) || 'FAB').toUpperCase();
    const colorCode = (colorName.replace(/[^A-Za-z0-9]/g, '').slice(0, 3) || 'CLR').toUpperCase();
    const lCode = `${lenVal.replace('.', '')}${lenUnit.toUpperCase()}`;
    const wCode = widVal ? `${widVal}` : '';
    setSku(`LF-${fabCode}-${colorCode}-${lCode}${wCode}`);
  }, [open, editing, skuTouched, product, skuPrefix, colorName, lenVal, lenUnit, widVal]);

  if (!open || !product) return null;

  const cutLabel = lenVal && widVal ? `${lenVal}${lenUnit} × ${widVal}${widUnit}` : lenVal ? `${lenVal}${lenUnit}` : '—';

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);

    const res = await adminCatalogApi.upsertVariant({
      id: editing?.id,
      product_id: product.id,
      color_name: colorName.trim() || null,
      color_hex: colorHex.trim() || null,
      length_value: lenVal.trim() ? Number(lenVal) : null,
      length_unit: lenUnit,
      width_value: widVal.trim() ? Number(widVal) : null,
      width_unit: widUnit,
      cut_length_label: cutLabel !== '—' ? cutLabel : null,
      sku: sku.trim().toUpperCase(),
      price_override: usePriceOverride && priceOverride.trim() ? Number(priceOverride) : null,
      stock_quantity: Number(stockQty),
    });

    setSaving(false);
    if (res.ok && res.data) {
      onSaved(res.data.message);
      onClose();
    } else {
      setErrorMsg(res.error?.message ?? 'Could not save variant.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[55] flex items-center justify-center bg-light-on-surface/45 p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="variant-modal-title"
    >
      <form
        method="post"
        onSubmit={handleSubmit}
        className="w-full max-w-2xl rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden shadow-xl"
      >
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between bg-light-surface-container-low">
          <div>
            <h2 id="variant-modal-title" className="font-headline text-headline-md text-light-on-surface">
              {editing ? `Edit Variant — ${editing.sku}` : 'Add Cloth Variant (L × W)'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Configure color swatch, explicit Length &amp; Width (Panna), SKU, price override, and stock
            </p>
          </div>
          <button
            type="button"
            aria-label="Close variant modal"
            onClick={onClose}
            className="w-8 h-8 rounded-md border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-gutter-lg flex flex-col gap-gutter-md max-h-[75vh] overflow-y-auto">
          {/* Parent context strip */}
          <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-sm flex items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <img
                src={product.pd_image}
                alt={product.pd_name}
                className="w-10 h-10 rounded object-cover border border-light-outline-variant shrink-0"
              />
              <div className="min-w-0">
                <div className="font-body text-title-md text-light-on-surface truncate">{product.pd_name}</div>
                <div className="font-mono text-mono-sm text-light-on-surface-variant">
                  {product.fabric_type ?? 'Cloth'} &bull; Base: {product.sale_price_display}
                </div>
              </div>
            </div>
            <span className="px-gutter-sm py-0.5 rounded-full bg-light-primary text-light-on-primary font-mono text-mono-sm tabular-nums shrink-0">
              {cutLabel}
            </span>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-light-error bg-light-error-container text-light-on-error-container p-gutter-sm font-body text-body-sm"
            >
              {errorMsg}
            </div>
          )}

          {/* Color */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md">
            <label className="sm:col-span-5 flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">Color Name</span>
              <input
                id="varColorName"
                name="color_name"
                type="text"
                value={colorName}
                onChange={(e) => setColorName(e.target.value)}
                placeholder="Wine Burgundy"
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md"
              />
            </label>
            <div className="sm:col-span-7 flex flex-col gap-1">
              <label htmlFor="varColorHex" className="font-body text-label-md text-light-on-surface">
                Color Hex &amp; Presets
              </label>
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <input
                  aria-label="Pick color swatch"
                  type="color"
                  value={/^#[0-9A-Fa-f]{6}$/.test(colorHex) ? colorHex : '#3F081E'}
                  onChange={(e) => setColorHex(e.target.value.toUpperCase())}
                  className="w-8 h-8 rounded cursor-pointer border border-light-outline-variant p-0.5"
                />
                <input
                  id="varColorHex"
                  name="color_hex"
                  type="text"
                  value={colorHex}
                  onChange={(e) => setColorHex(e.target.value.toUpperCase())}
                  className="w-24 rounded-md border border-light-outline-variant bg-light-surface-container-low px-2 py-1 font-mono text-mono-sm"
                />
                {COLOR_PRESETS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => {
                      setColorName(c.name);
                      setColorHex(c.hex);
                    }}
                    title={c.name}
                    style={{ backgroundColor: c.hex }}
                    className="w-6 h-6 rounded-full border border-light-outline-variant"
                    aria-label={`Select ${c.name}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Length & Width (Panna) */}
          <div className="rounded-md border border-dashed border-light-outline bg-light-surface-container-low p-gutter-md grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="varLenVal" className="font-body text-label-sm text-light-on-surface">
                Cloth Length
              </label>
              <div className="flex gap-gutter-xs">
                <input
                  id="varLenVal"
                  name="length_value"
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={lenVal}
                  onChange={(e) => setLenVal(e.target.value)}
                  className="flex-1 rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm tabular-nums"
                />
                <select
                  aria-label="Variant length unit"
                  value={lenUnit}
                  onChange={(e) => setLenUnit(e.target.value)}
                  className="w-20 rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-2 py-gutter-xs font-mono text-mono-sm"
                >
                  <option value="m">m</option>
                  <option value="cm">cm</option>
                  <option value="in">in</option>
                  <option value="yd">yd</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-1">
                {LENGTH_PRESETS.map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => {
                      setLenVal(String(lv));
                      setLenUnit('m');
                    }}
                    className={`px-1.5 py-0.5 rounded font-mono text-mono-sm border ${
                      lenVal === String(lv) && lenUnit === 'm'
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-lowest border-light-outline-variant'
                    }`}
                  >
                    {lv}m
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="varWidVal" className="font-body text-label-sm text-light-on-surface">
                Cloth Width / Panna
              </label>
              <div className="flex gap-gutter-xs">
                <input
                  id="varWidVal"
                  name="width_value"
                  type="number"
                  step="0.5"
                  min="1"
                  value={widVal}
                  onChange={(e) => setWidVal(e.target.value)}
                  className="flex-1 rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm tabular-nums"
                />
                <select
                  aria-label="Variant width unit"
                  value={widUnit}
                  onChange={(e) => setWidUnit(e.target.value)}
                  className="w-20 rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-2 py-gutter-xs font-mono text-mono-sm"
                >
                  <option value="in">in</option>
                  <option value="cm">cm</option>
                  <option value="m">m</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-1">
                {WIDTH_PRESETS.map((wv) => (
                  <button
                    key={wv}
                    type="button"
                    onClick={() => {
                      setWidVal(String(wv));
                      setWidUnit('in');
                    }}
                    className={`px-1.5 py-0.5 rounded font-mono text-mono-sm border ${
                      widVal === String(wv) && widUnit === 'in'
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-lowest border-light-outline-variant'
                    }`}
                  >
                    {wv}in
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* SKU, Price Override, Stock */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md items-end">
            <label className="sm:col-span-5 flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">SKU (Unique) *</span>
              <input
                id="varSku"
                name="sku"
                type="text"
                required
                value={sku}
                onChange={(e) => {
                  setSkuTouched(true);
                  setSku(e.target.value.toUpperCase());
                }}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm uppercase"
              />
            </label>

            <div className="sm:col-span-4 flex flex-col gap-1">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  id="varUseOverride"
                  type="checkbox"
                  checked={usePriceOverride}
                  onChange={(e) => setUsePriceOverride(e.target.checked)}
                  className="w-4 h-4 rounded accent-light-primary"
                />
                <span className="font-body text-label-sm text-light-on-surface">Price Override (₹)</span>
              </label>
              <input
                id="varPriceOverride"
                name="price_override"
                type="number"
                step="0.01"
                min="0"
                disabled={!usePriceOverride}
                value={priceOverride}
                onChange={(e) => setPriceOverride(e.target.value)}
                placeholder={`Inherited (${product.sale_price_display})`}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low disabled:bg-light-surface-container-high px-gutter-sm py-gutter-xs font-mono text-mono-sm tabular-nums"
              />
            </div>

            <label className="sm:col-span-3 flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface">Stock Qty *</span>
              <input
                id="varStockQty"
                name="stock_quantity"
                type="number"
                min="0"
                required
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm tabular-nums"
              />
            </label>
          </div>
        </div>

        <footer className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            POST /api/admin/variants (unified upsert)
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
              {saving ? 'Saving...' : editing ? 'Save Variant' : 'Add Variant'}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
