import { type FormEvent, useEffect, useState } from 'react';
import { adminCatalogApi } from '../../api/adminCatalog';
import type { CategoryItem, FabricTypeItem, ProductItem } from '../../types/catalog';

interface ProductFormModalProps {
  open: boolean;
  editing: ProductItem | null;
  initialTab?: 'basics' | 'pricing' | 'media';
  categories: CategoryItem[];
  fabrics: FabricTypeItem[];
  onClose: () => void;
  onSaved: (message: string, savedProduct: ProductItem) => void;
  onOpenNewCategory: () => void;
  onOpenNewFabric: () => void;
}

function toSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function ProductFormModal({
  open,
  editing,
  initialTab = 'basics',
  categories,
  fabrics,
  onClose,
  onSaved,
  onOpenNewCategory,
  onOpenNewFabric,
}: ProductFormModalProps) {
  const [tab, setTab] = useState<'basics' | 'pricing' | 'media'>(initialTab);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [fabricType, setFabricType] = useState('');
  const [detail, setDetail] = useState('');
  const [mrp, setMrp] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [lenVal, setLenVal] = useState('2.5');
  const [lenUnit, setLenUnit] = useState('m');
  const [widVal, setWidVal] = useState('44');
  const [widUnit, setWidUnit] = useState('in');
  const [isActive, setIsActive] = useState(true);

  const [primaryFile, setPrimaryFile] = useState<File | null>(null);
  const [primaryPreview, setPrimaryPreview] = useState<string | null>(null);
  const [galleryFiles, setGalleryFiles] = useState<File[]>([]);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [videoThumbFile, setVideoThumbFile] = useState<File | null>(null);
  const [videoThumbPreview, setVideoThumbPreview] = useState<string | null>(null);
  const [removedMediaIds, setRemovedMediaIds] = useState<string[]>([]);
  const [newColors, setNewColors] = useState<{ color_name: string; color_hex: string; stock_quantity: number }[]>([]);
  const [colorNameDraft, setColorNameDraft] = useState('');
  const [colorHexDraft, setColorHexDraft] = useState('#4E132B');
  const [colorStockDraft, setColorStockDraft] = useState('10');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setErrorMsg(null);
    setPrimaryFile(null);
    setGalleryFiles([]);
    setVideoFile(null);
    setVideoPreview(null);
    setVideoThumbFile(null);
    setVideoThumbPreview(null);
    setRemovedMediaIds([]);
    setNewColors([]);
    setColorNameDraft('');
    setColorHexDraft('#4E132B');
    setColorStockDraft('10');

    if (editing) {
      setName(editing.pd_name);
      setSlug(editing.slug);
      setSlugTouched(true);
      setCategoryId(editing.category_id ?? '');
      setFabricType(editing.fabric_type ?? '');
      setDetail(editing.product_detail ?? '');
      setMrp(String(editing.mrp));
      setSalePrice(String(editing.sale_price));
      setLenVal(editing.default_length_value !== null ? String(editing.default_length_value) : '');
      setLenUnit(editing.default_length_unit ?? 'm');
      setWidVal(editing.default_width_value !== null ? String(editing.default_width_value) : '');
      setWidUnit(editing.default_width_unit ?? 'in');
      setIsActive(editing.is_active);
      setPrimaryPreview(editing.pd_image);
    } else {
      setName('');
      setSlug('');
      setSlugTouched(false);
      setCategoryId('');
      setFabricType(fabrics[0]?.name ?? '');
      setDetail('');
      setMrp('');
      setSalePrice('');
      setLenVal('2.5');
      setLenUnit('m');
      setWidVal('44');
      setWidUnit('in');
      setIsActive(true);
      setPrimaryPreview(null);
    }
  }, [open, editing, initialTab, fabrics]);

  if (!open) return null;

  const mrpNum = Number(mrp);
  const saleNum = Number(salePrice);
  const discountPct =
    mrpNum > 0 && saleNum > 0 && saleNum < mrpNum
      ? Math.round(((mrpNum - saleNum) / mrpNum) * 100)
      : 0;

  const dimPreview =
    lenVal && widVal ? `${lenVal}${lenUnit} × ${widVal}${widUnit}` : lenVal ? `${lenVal}${lenUnit}` : 'Not set';

  const existingMedia = editing?.media.filter((m) => !removedMediaIds.includes(m.id)) ?? [];

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!name.trim()) {
      setTab('basics');
      setErrorMsg('Product name is required.');
      return;
    }
    if (!mrp.trim() || !salePrice.trim()) {
      setTab('pricing');
      setErrorMsg('Both MRP and Sale Price are required.');
      return;
    }
    if (!editing && !primaryFile) {
      setTab('media');
      setErrorMsg('Please upload a primary product image before creating.');
      return;
    }

    setSaving(true);
    const fd = new FormData();
    if (editing?.id) fd.append('id', editing.id);
    fd.append('pd_name', name.trim());
    fd.append('slug', slug.trim() || toSlug(name));
    fd.append('category_id', categoryId);
    fd.append('fabric_type', fabricType);
    fd.append('product_detail', detail.trim());
    fd.append('mrp', mrp.trim());
    fd.append('sale_price', salePrice.trim());
    fd.append('default_length_value', lenVal.trim());
    fd.append('default_length_unit', lenUnit);
    fd.append('default_width_value', widVal.trim());
    fd.append('default_width_unit', widUnit);
    fd.append('is_active', String(isActive));

    if (primaryFile) fd.append('pd_image', primaryFile);
    galleryFiles.forEach((f) => fd.append('gallery_images', f));
    if (videoFile) fd.append('video_file', videoFile);
    if (videoThumbFile) fd.append('video_thumbnail', videoThumbFile);
    if (removedMediaIds.length > 0) fd.append('remove_media_ids', removedMediaIds.join(','));
    if (newColors.length > 0) fd.append('initial_colors', JSON.stringify(newColors));

    const res = await adminCatalogApi.upsertProduct(fd);
    setSaving(false);

    if (res.ok && res.data) {
      onSaved(res.data.message, res.data.data);
      onClose();
    } else {
      const msg = res.error?.message ?? 'Could not save product.';
      if (res.error?.field === 'pd_image' || res.error?.field === 'video_file' || res.error?.field === 'gallery_images') {
        setTab('media');
      } else if (res.error?.field === 'mrp' || res.error?.field === 'sale_price') {
        setTab('pricing');
      } else if (res.error?.field === 'slug' || res.error?.field === 'pd_name' || res.error?.field === 'category_id') {
        setTab('basics');
      }
      setErrorMsg(msg);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/45 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <form
        method="post"
        onSubmit={handleSubmit}
        noValidate
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden"
      >
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between bg-light-surface-container-low">
          <div>
            <h2 id="product-modal-title" className="font-headline text-headline-md text-light-on-surface">
              {editing ? `Edit Product — ${editing.pd_name}` : 'Add New Product'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Unified create/update endpoint with fabric type, L &times; W cloth specs, and image/video uploads
            </p>
          </div>
          <button
            type="button"
            aria-label="Close product modal"
            onClick={onClose}
            className="w-8 h-8 rounded-md border border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* 3 Internal Tabs */}
        <div
          className="px-gutter-lg pt-gutter-sm border-b border-light-outline-variant bg-light-surface-container-lowest flex flex-wrap items-center gap-gutter-md"
          role="tablist"
        >
          {(
            [
              { key: 'basics', label: '1. Basics & Fabric' },
              { key: 'pricing', label: '2. Pricing, Colours & Size' },
              { key: 'media', label: '3. Images & Video Upload' },
            ] as const
          ).map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={`pb-gutter-sm border-b-2 font-body text-label-md transition-colors ${
                  active
                    ? 'border-light-primary text-light-primary'
                    : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-gutter-lg flex flex-col gap-gutter-md">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-light-error bg-light-error-container text-light-on-error-container p-gutter-sm font-body text-body-sm"
            >
              {errorMsg}
            </div>
          )}

          {tab === 'basics' && (
            <div className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md">
                <label className="sm:col-span-7 flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface">Product Name *</span>
                  <input
                    id="pmName"
                    name="pd_name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setName(val);
                      if (!slugTouched) setSlug(toSlug(val));
                    }}
                    placeholder="e.g. Banarasi Katan Silk"
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md"
                  />
                </label>

                <label className="sm:col-span-5 flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface">URL Slug (Unique) *</span>
                  <input
                    id="pmSlug"
                    name="slug"
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(e.target.value);
                    }}
                    placeholder="banarasi-katan-silk"
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="pmCategory" className="font-body text-label-md text-light-on-surface">
                      Category
                    </label>
                    <button
                      type="button"
                      onClick={onOpenNewCategory}
                      className="font-mono text-mono-sm text-light-primary hover:underline"
                    >
                      + New Category
                    </button>
                  </div>
                  <select
                    id="pmCategory"
                    name="category_id"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
                  >
                    <option value="">— No Category —</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title ?? c.slug}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="pmFabric" className="font-body text-label-md text-light-on-surface">
                      Dynamic Fabric Type
                    </label>
                    <button
                      type="button"
                      onClick={onOpenNewFabric}
                      className="font-mono text-mono-sm text-light-primary hover:underline"
                    >
                      + Add Fabric Type
                    </button>
                  </div>
                  <select
                    id="pmFabric"
                    name="fabric_type"
                    value={fabricType}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFabricType(val);
                      const matched = fabrics.find((f) => f.name === val);
                      if (matched?.default_width_value && !editing) {
                        setWidVal(String(matched.default_width_value));
                        setWidUnit(matched.default_width_unit ?? 'in');
                      }
                    }}
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-sm"
                  >
                    <option value="">— Unspecified —</option>
                    {fabrics
                      .filter((f) => f.is_active || f.name === fabricType)
                      .map((f) => (
                        <option key={f.id} value={f.name}>
                          {f.name} ({f.sku_prefix})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-body text-label-md text-light-on-surface">Product Detail</span>
                <textarea
                  id="pmDetail"
                  name="product_detail"
                  rows={3}
                  value={detail}
                  onChange={(e) => setDetail(e.target.value)}
                  placeholder="Describe weave, zari work, drape, GSM, and care instructions..."
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-sm"
                />
              </label>

              <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
                <input
                  id="pmIsActive"
                  name="is_active"
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded border-light-outline accent-light-primary"
                />
                <span className="font-body text-body-sm text-light-on-surface">
                  Active on storefront (uncheck to archive)
                </span>
              </label>
            </div>
          )}

          {tab === 'pricing' && (
            <div className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md items-end">
                <label className="sm:col-span-4 flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface">MRP (₹ INR) *</span>
                  <input
                    id="pmMrp"
                    name="mrp"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={mrp}
                    onChange={(e) => setMrp(e.target.value)}
                    placeholder="3400"
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-md tabular-nums"
                  />
                </label>

                <label className="sm:col-span-4 flex flex-col gap-1">
                  <span className="font-body text-label-md text-light-on-surface">Sale Price (₹ INR) *</span>
                  <input
                    id="pmSalePrice"
                    name="sale_price"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    placeholder="2850"
                    className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-gutter-xs font-mono text-mono-md tabular-nums"
                  />
                </label>

                <div className="sm:col-span-4 rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-xs flex items-center justify-between">
                  <span className="font-body text-label-sm text-light-on-surface-variant">Discount</span>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-mono text-mono-sm tabular-nums">
                    {discountPct}% OFF
                  </span>
                </div>
              </div>

              <div className="rounded-md border border-dashed border-light-outline bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-body text-label-md text-light-on-surface">
                    Default Cloth Length &amp; Width (Panna)
                  </span>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-light-primary text-light-on-primary font-mono text-mono-sm tabular-nums">
                    {dimPreview}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="pmLenVal" className="font-body text-label-sm text-light-on-surface-variant">
                      Length
                    </label>
                    <div className="flex gap-gutter-xs">
                      <input
                        id="pmLenVal"
                        name="default_length_value"
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={lenVal}
                        onChange={(e) => setLenVal(e.target.value)}
                        className="flex-1 rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm tabular-nums"
                      />
                      <select
                        id="pmLenUnit"
                        name="default_length_unit"
                        aria-label="Default length unit"
                        value={lenUnit}
                        onChange={(e) => setLenUnit(e.target.value)}
                        className="w-24 rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-2 py-gutter-xs font-mono text-mono-sm"
                      >
                        <option value="m">m</option>
                        <option value="cm">cm</option>
                        <option value="in">in</option>
                        <option value="yd">yd</option>
                        <option value="piece">piece</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="pmWidVal" className="font-body text-label-sm text-light-on-surface-variant">
                      Width (Panna)
                    </label>
                    <div className="flex gap-gutter-xs">
                      <input
                        id="pmWidVal"
                        name="default_width_value"
                        type="number"
                        step="0.5"
                        min="1"
                        value={widVal}
                        onChange={(e) => setWidVal(e.target.value)}
                        className="flex-1 rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-mono text-mono-sm tabular-nums"
                      />
                      <select
                        id="pmWidUnit"
                        name="default_width_unit"
                        aria-label="Default width unit"
                        value={widUnit}
                        onChange={(e) => setWidUnit(e.target.value)}
                        className="w-24 rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-2 py-gutter-xs font-mono text-mono-sm"
                      >
                        <option value="in">in</option>
                        <option value="cm">cm</option>
                        <option value="m">m</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Inline Cloth Colours / Swatches (creates real product_variants rows on save) */}
              <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                  <div>
                    <span className="font-body text-label-md text-light-on-surface block">
                      Cloth Colours &amp; Swatches
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Pick colours below to automatically create colour variants with this product&rsquo;s L &times; W size.
                    </span>
                  </div>
                </div>

                {/* Preset Indian Boutique Swatches */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { name: 'Wine Burgundy', hex: '#4E132B' },
                    { name: 'Kanchipuram Gold', hex: '#C69F63' },
                    { name: 'Dusty Rose', hex: '#A85D6E' },
                    { name: 'Antique Mauve', hex: '#C47E8B' },
                    { name: 'Emerald Green', hex: '#1F6B48' },
                    { name: 'Peacock Teal', hex: '#135E66' },
                    { name: 'Royal Maroon', hex: '#641E39' },
                    { name: 'Porcelain Ivory', hex: '#F5ECE2' },
                    { name: 'Charcoal Plum', hex: '#2A1F24' },
                  ].map((preset) => {
                    const alreadyAdded =
                      newColors.some((c) => c.color_hex.toLowerCase() === preset.hex.toLowerCase()) ||
                      Boolean(
                        editing?.variants.some(
                          (v) => v.color_hex?.toLowerCase() === preset.hex.toLowerCase(),
                        ),
                      );
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() =>
                          setNewColors((prev) => [
                            ...prev,
                            {
                              color_name: preset.name,
                              color_hex: preset.hex,
                              stock_quantity: Math.max(0, Number(colorStockDraft) || 10),
                            },
                          ])
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-body text-[12px] transition-colors ${
                          alreadyAdded
                            ? 'border-light-primary/40 bg-light-primary-container/50 text-light-on-surface-variant opacity-70 cursor-default'
                            : 'border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-on-surface'
                        }`}
                      >
                        <span
                          style={{ backgroundColor: preset.hex }}
                          className="w-3.5 h-3.5 rounded-full border border-light-outline-variant shrink-0"
                        />
                        <span>{preset.name}</span>
                        {alreadyAdded ? <span>&#10003;</span> : <span>+</span>}
                      </button>
                    );
                  })}
                </div>

                {/* Custom Color Entry */}
                <div className="flex flex-wrap items-end gap-gutter-xs pt-1">
                  <label className="flex flex-col gap-1 flex-1 min-w-[140px]">
                    <span className="font-body text-[11px] text-light-on-surface-variant">Custom Colour Name</span>
                    <input
                      id="pmColorName"
                      name="color_name_draft"
                      type="text"
                      value={colorNameDraft}
                      onChange={(e) => setColorNameDraft(e.target.value)}
                      placeholder="e.g. Temple Magenta"
                      className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-gutter-sm py-1 font-body text-body-sm"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-[11px] text-light-on-surface-variant">Swatch</span>
                    <div className="flex items-center gap-1">
                      <input
                        id="pmColorPicker"
                        aria-label="Pick custom colour swatch"
                        type="color"
                        value={/^#[0-9A-Fa-f]{6}$/.test(colorHexDraft) ? colorHexDraft : '#4E132B'}
                        onChange={(e) => setColorHexDraft(e.target.value.toUpperCase())}
                        className="w-8 h-8 rounded border border-light-outline-variant p-0.5 cursor-pointer"
                      />
                      <input
                        id="pmColorHex"
                        name="color_hex_draft"
                        type="text"
                        value={colorHexDraft}
                        onChange={(e) => setColorHexDraft(e.target.value.toUpperCase())}
                        className="w-20 rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-1.5 py-1 font-mono text-[12px]"
                      />
                    </div>
                  </label>
                  <label className="flex flex-col gap-1 w-20">
                    <span className="font-body text-[11px] text-light-on-surface-variant">Stock Qty</span>
                    <input
                      id="pmColorStock"
                      name="color_stock_draft"
                      type="number"
                      min="0"
                      value={colorStockDraft}
                      onChange={(e) => setColorStockDraft(e.target.value)}
                      className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-2 py-1 font-mono text-[12px] tabular-nums"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const cleanName = colorNameDraft.trim();
                      const cleanHex = /^#[0-9A-Fa-f]{6}$/.test(colorHexDraft.trim())
                        ? colorHexDraft.trim().toUpperCase()
                        : '#4E132B';
                      if (!cleanName) return;
                      setNewColors((prev) => [
                        ...prev,
                        {
                          color_name: cleanName,
                          color_hex: cleanHex,
                          stock_quantity: Math.max(0, Number(colorStockDraft) || 10),
                        },
                      ]);
                      setColorNameDraft('');
                    }}
                    className="px-gutter-sm py-1.5 rounded-md border border-light-primary bg-light-surface-container-lowest text-light-primary hover:bg-light-primary-container font-body text-label-sm"
                  >
                    + Add Colour
                  </button>
                </div>

                {/* Existing + Queued Swatch Chips */}
                {((editing?.variants.length ?? 0) > 0 || newColors.length > 0) && (
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-light-outline-variant/60">
                    {editing?.variants.map((v) => (
                      <span
                        key={v.id}
                        className="inline-flex items-center gap-1.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-0.5 font-body text-[12px] text-light-on-surface"
                        title={`Saved SKU: ${v.sku} (Stock ${v.stock_quantity})`}
                      >
                        <span
                          style={{ backgroundColor: v.color_hex ?? '#8F4955' }}
                          className="w-3 h-3 rounded-full border border-light-outline-variant"
                        />
                        <span>{v.color_name ?? v.sku}</span>
                        <span className="font-mono text-[10px] text-light-on-surface-variant">
                          ({v.stock_quantity})
                        </span>
                      </span>
                    ))}
                    {newColors.map((c, idx) => (
                      <span
                        key={`${c.color_hex}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-light-success-container border border-light-success/40 px-2.5 py-0.5 font-body text-[12px] text-light-on-success-container"
                      >
                        <span
                          style={{ backgroundColor: c.color_hex }}
                          className="w-3 h-3 rounded-full border border-light-outline-variant"
                        />
                        <span>{c.color_name}</span>
                        <span className="font-mono text-[10px]">({c.stock_quantity})</span>
                        <button
                          type="button"
                          aria-label={`Remove ${c.color_name}`}
                          onClick={() => setNewColors((prev) => prev.filter((_, i) => i !== idx))}
                          className="ml-0.5 text-light-error font-bold leading-none"
                        >
                          &times;
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'media' && (
            <div className="flex flex-col gap-gutter-md">
              {/* Primary Image */}
              <div className="rounded-md border-2 border-dashed border-light-outline bg-light-surface-container-low p-gutter-md flex flex-col sm:flex-row items-start sm:items-center gap-gutter-md">
                {primaryPreview ? (
                  <img
                    src={primaryPreview}
                    alt="Primary preview"
                    className="w-16 h-16 rounded-md object-cover border border-light-outline-variant shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-md bg-light-surface-container border border-light-outline-variant flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-headline-md text-light-on-surface-variant" aria-hidden="true">
                      image
                    </span>
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <label htmlFor="pmPrimaryImage" className="font-body text-label-md text-light-on-surface block">
                    Primary Product Image {!editing && '*'}
                  </label>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant">
                    JPG, PNG, WEBP, GIF, AVIF (max 10 MB)
                  </p>
                  <input
                    id="pmPrimaryImage"
                    name="pd_image"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      setPrimaryFile(file);
                      if (file) setPrimaryPreview(URL.createObjectURL(file));
                    }}
                    className="mt-1 block w-full text-body-sm font-mono file:mr-2 file:py-1 file:px-2 file:rounded file:border file:border-light-outline-variant file:bg-light-surface-container-lowest file:text-light-primary"
                  />
                </div>
              </div>

              {/* Additional Gallery Images */}
              <div className="rounded-md border border-dashed border-light-outline bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
                <label htmlFor="pmGalleryImages" className="font-body text-label-md text-light-on-surface">
                  Gallery Images (multiple allowed)
                </label>
                <input
                  id="pmGalleryImages"
                  name="gallery_images"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => setGalleryFiles(Array.from(e.target.files ?? []))}
                  className="block w-full text-body-sm font-mono file:mr-2 file:py-1 file:px-2 file:rounded file:border file:border-light-outline-variant file:bg-light-surface-container-lowest file:text-light-primary"
                />
                {galleryFiles.length > 0 && (
                  <span className="font-mono text-mono-sm text-light-success">
                    {galleryFiles.length} new gallery image(s) queued for upload
                  </span>
                )}
              </div>

              {/* Paired Video + Video Thumbnail Upload */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="rounded-md border-2 border-dashed border-light-outline bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
                  <label htmlFor="pmVideoFile" className="font-body text-label-md text-light-on-surface">
                    Product Video (MP4 / WEBM / MOV, max 50 MB)
                  </label>
                  <input
                    id="pmVideoFile"
                    name="video_file"
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      setVideoFile(f);
                      setVideoPreview(f ? URL.createObjectURL(f) : null);
                    }}
                    className="block w-full text-body-sm font-mono file:mr-2 file:py-1 file:px-2 file:rounded file:border file:border-light-outline-variant file:bg-light-surface-container-lowest file:text-light-primary"
                  />
                  {videoPreview && (
                    <video
                      src={videoPreview}
                      controls
                      muted
                      className="mt-2 w-full h-32 rounded object-cover border border-light-outline-variant"
                    />
                  )}
                </div>

                <div className="rounded-md border-2 border-dashed border-light-outline bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
                  <label htmlFor="pmVideoThumb" className="font-body text-label-md text-light-on-surface">
                    Video Thumbnail / Poster (thumbnail_url)
                  </label>
                  <input
                    id="pmVideoThumb"
                    name="video_thumbnail"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      setVideoThumbFile(f);
                      setVideoThumbPreview(f ? URL.createObjectURL(f) : null);
                    }}
                    className="block w-full text-body-sm font-mono file:mr-2 file:py-1 file:px-2 file:rounded file:border file:border-light-outline-variant file:bg-light-surface-container-lowest file:text-light-primary"
                  />
                  {videoThumbPreview && (
                    <img
                      src={videoThumbPreview}
                      alt="Video poster preview"
                      className="mt-2 w-full h-32 rounded object-cover border border-light-outline-variant"
                    />
                  )}
                </div>
              </div>

              {/* Existing Media Gallery (on Edit) */}
              {existingMedia.length > 0 && (
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Existing Saved Media ({existingMedia.length})
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-gutter-sm">
                    {existingMedia.map((m) => (
                      <div
                        key={m.id}
                        className="relative rounded-md border border-light-outline-variant overflow-hidden bg-light-surface-container-low"
                      >
                        {m.media_type === 'video' ? (
                          <div className="h-20 relative">
                            {m.thumbnail_url ? (
                              <img src={m.thumbnail_url} alt="Video thumbnail" className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center font-mono text-mono-sm">
                                VIDEO
                              </div>
                            )}
                            <span className="absolute bottom-1 left-1 px-1 rounded bg-light-primary text-light-on-primary font-mono text-[10px]">
                              VIDEO
                            </span>
                          </div>
                        ) : (
                          <img src={m.url} alt="Gallery item" className="w-full h-20 object-cover" />
                        )}
                        <button
                          type="button"
                          aria-label="Remove media item"
                          onClick={() => setRemovedMediaIds((prev) => [...prev, m.id])}
                          className="absolute top-1 right-1 w-6 h-6 rounded-full bg-light-error text-light-on-error flex items-center justify-center"
                        >
                          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                            close
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <footer className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            POST /api/admin/products (unified upsert)
          </span>
          <div className="flex items-center gap-gutter-sm">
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
              className="px-gutter-lg py-gutter-xs rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-md"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
