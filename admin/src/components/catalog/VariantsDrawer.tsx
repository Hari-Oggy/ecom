import { useEffect, useState } from 'react';
import { adminCatalogApi } from '../../api/adminCatalog';
import type { ProductItem, ProductVariant } from '../../types/catalog';

interface VariantsDrawerProps {
  product: ProductItem | null;
  onClose: () => void;
  onAddVariant: (product: ProductItem) => void;
  onEditVariant: (product: ProductItem, variant: ProductVariant) => void;
  onDeleteVariant: (variant: ProductVariant) => void;
  onEditProduct: (product: ProductItem, tab?: 'basics' | 'media') => void;
  onStockSaved: (message: string) => void;
}

export function VariantsDrawer({
  product,
  onClose,
  onAddVariant,
  onEditVariant,
  onDeleteVariant,
  onEditProduct,
  onStockSaved,
}: VariantsDrawerProps) {
  const [draftStock, setDraftStock] = useState<Record<string, number>>({});
  const [savingStock, setSavingStock] = useState(false);

  useEffect(() => {
    if (!product) return;
    const map: Record<string, number> = {};
    product.variants.forEach((v) => {
      map[v.id] = v.stock_quantity;
    });
    setDraftStock(map);
  }, [product]);

  if (!product) return null;

  const hasStockChanges = product.variants.some(
    (v) => draftStock[v.id] !== undefined && draftStock[v.id] !== v.stock_quantity,
  );

  const handleSaveStock = async () => {
    const updates = product.variants
      .filter((v) => draftStock[v.id] !== undefined && draftStock[v.id] !== v.stock_quantity)
      .map((v) => ({ id: v.id, stock_quantity: Math.max(0, draftStock[v.id]) }));
    if (updates.length === 0) return;

    setSavingStock(true);
    const res = await adminCatalogApi.bulkSaveVariantStock(updates);
    setSavingStock(false);
    if (res.ok && res.data) {
      onStockSaved(res.data.message);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-light-on-surface/35 backdrop-blur-[1px] flex justify-end">
      <button
        type="button"
        aria-label="Close drawer backdrop"
        onClick={onClose}
        className="flex-1 cursor-default"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-product-title"
        className="w-[520px] max-w-full h-full bg-light-surface-container-lowest border-l border-light-outline-variant flex flex-col shadow-xl"
      >
        {/* Header */}
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-start justify-between gap-gutter-md bg-light-surface-container-low">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <img
              src={product.pd_image}
              alt={product.pd_name}
              className="w-12 h-12 rounded-md object-cover border border-light-outline-variant shrink-0"
            />
            <div className="min-w-0">
              <h2 id="drawer-product-title" className="font-headline text-title-lg text-light-on-surface truncate">
                {product.pd_name}
              </h2>
              <div className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                {product.fabric_type ?? 'Cloth'} &bull; {product.category_title ?? 'Uncategorized'} &bull;{' '}
                {product.sale_price_display}
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close variants drawer"
            onClick={onClose}
            className="w-8 h-8 rounded-md border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-gutter-lg flex flex-col gap-gutter-md">
          {/* Media Strip */}
          <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-sm flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Product Media ({product.media.length + 1})
              </span>
              <button
                type="button"
                onClick={() => onEditProduct(product, 'media')}
                className="font-body text-label-sm text-light-primary hover:underline"
              >
                Manage Images &amp; Video
              </button>
            </div>
            <div className="flex items-center gap-gutter-xs overflow-x-auto pb-0.5">
              <img
                src={product.pd_image}
                alt="Primary"
                className="w-12 h-12 rounded object-cover border-2 border-light-primary shrink-0"
              />
              {product.media.map((m) => (
                <div
                  key={m.id}
                  className="relative w-12 h-12 rounded border border-light-outline-variant overflow-hidden shrink-0"
                >
                  {m.media_type === 'video' ? (
                    m.thumbnail_url ? (
                      <img src={m.thumbnail_url} alt="Video poster" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-light-surface-container flex items-center justify-center font-mono text-[10px]">
                        VID
                      </div>
                    )
                  ) : (
                    <img src={m.url} alt="Gallery" className="w-full h-full object-cover" />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Variants header */}
          <div className="flex items-center justify-between gap-gutter-sm">
            <div>
              <h3 className="font-body text-title-md text-light-on-surface">
                Cloth Variants (Color &times; L &times; W)
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {product.variant_count} SKU(s) configured
              </p>
            </div>
            <button
              type="button"
              onClick={() => onAddVariant(product)}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-label-md"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                add
              </span>
              <span>Add Variant</span>
            </button>
          </div>

          {/* Variants list */}
          {product.variants.length > 0 ? (
            <div className="flex flex-col gap-gutter-sm">
              {product.variants.map((v) => {
                const qty = draftStock[v.id] ?? v.stock_quantity;
                return (
                  <div
                    key={v.id}
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-sm flex flex-col gap-gutter-xs"
                  >
                    <div className="flex items-start justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <span
                          className="w-6 h-6 rounded-full border border-light-outline-variant shrink-0"
                          style={{ backgroundColor: v.color_hex ?? '#8F4955' }}
                          title={v.color_name ?? 'Color'}
                        />
                        <div className="min-w-0">
                          <div className="font-body text-label-md text-light-on-surface truncate">
                            {v.color_name ?? 'Standard'} &bull; {v.cut_length_label ?? 'Default size'}
                          </div>
                          <div className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                            {v.sku} &bull; {v.effective_price_display}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full font-mono text-mono-sm shrink-0 ${
                          v.stock_status === 'OUT'
                            ? 'bg-light-error-container text-light-on-error-container'
                            : v.stock_status === 'LOW'
                              ? 'bg-light-warning-container text-light-on-warning-container'
                              : 'bg-light-success-container text-light-on-success-container'
                        }`}
                      >
                        {v.stock_status === 'OUT' ? 'OUT' : v.stock_status === 'LOW' ? 'LOW' : 'IN'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-gutter-sm pt-1 border-t border-light-outline-variant/70">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Decrease stock for ${v.sku}`}
                          onClick={() =>
                            setDraftStock((prev) => ({
                              ...prev,
                              [v.id]: Math.max(0, (prev[v.id] ?? v.stock_quantity) - 1),
                            }))
                          }
                          className="w-7 h-7 rounded border border-light-outline-variant bg-light-surface-container-lowest font-mono"
                        >
                          &minus;
                        </button>
                        <input
                          aria-label={`Stock quantity for ${v.sku}`}
                          type="number"
                          min="0"
                          value={qty}
                          onChange={(e) =>
                            setDraftStock((prev) => ({
                              ...prev,
                              [v.id]: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-16 text-center rounded border border-light-outline-variant bg-light-surface-container-lowest py-0.5 font-mono text-mono-sm tabular-nums"
                        />
                        <button
                          type="button"
                          aria-label={`Increase stock for ${v.sku}`}
                          onClick={() =>
                            setDraftStock((prev) => ({
                              ...prev,
                              [v.id]: (prev[v.id] ?? v.stock_quantity) + 1,
                            }))
                          }
                          className="w-7 h-7 rounded border border-light-outline-variant bg-light-surface-container-lowest font-mono"
                        >
                          +
                        </button>
                      </div>

                      <div className="flex items-center gap-gutter-xs">
                        <button
                          type="button"
                          onClick={() => onEditVariant(product, v)}
                          className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm hover:bg-light-surface-container"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteVariant(v)}
                          className="px-2 py-1 rounded border border-light-error/40 bg-light-error-container/50 text-light-error font-body text-label-sm hover:bg-light-error-container"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-md border border-dashed border-light-outline p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
              No variants added yet. Click <strong>+ Add Variant</strong> to add color &amp; L &times; W SKUs.
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="px-gutter-lg py-gutter-md border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => onEditProduct(product, 'basics')}
            className="px-gutter-sm py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm hover:bg-light-surface-container"
          >
            Edit Product
          </button>
          <button
            type="button"
            disabled={!hasStockChanges || savingStock}
            onClick={() => void handleSaveStock()}
            className="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary disabled:opacity-50 font-body text-label-md"
          >
            {savingStock ? 'Saving...' : 'Save Stock'}
          </button>
        </footer>
      </aside>
    </div>
  );
}
