import { useEffect, useState } from 'react';
import { adminCatalogApi } from '../api/adminCatalog';
import { AdminLayout } from '../components/AdminLayout';
import { CategoryFormModal } from '../components/catalog/CategoryFormModal';
import { DeleteConfirmModal } from '../components/catalog/DeleteConfirmModal';
import { FabricTypeFormModal } from '../components/catalog/FabricTypeFormModal';
import { PaginationBar } from '../components/catalog/PaginationBar';
import { ProductFormModal } from '../components/catalog/ProductFormModal';
import { VariantFormModal } from '../components/catalog/VariantFormModal';
import { VariantsDrawer } from '../components/catalog/VariantsDrawer';
import { useCatalogStore } from '../store/useCatalogStore';
import type {
  CategoryItem,
  FabricTypeItem,
  ProductItem,
  ProductVariant,
} from '../types/catalog';

const KPI_ICONS: Record<string, string> = {
  products: 'checkroom',
  variants: 'straighten',
  low_stock: 'warning',
  taxonomy: 'category',
};

type DeleteTarget =
  | { kind: 'product'; item: ProductItem }
  | { kind: 'bulk-products'; ids: string[] }
  | { kind: 'variant'; item: ProductVariant }
  | { kind: 'category'; item: CategoryItem }
  | { kind: 'fabric'; item: FabricTypeItem };

export function ProductsVariantsPage() {
  const {
    activeTab,
    search,
    toast,
    kpiCards,
    products,
    productsPagination,
    productsLoading,
    categoryFilter,
    fabricFilter,
    stockFilter,
    sortBy,
    categories,
    categoriesPagination,
    categoriesLoading,
    allCategories,
    fabrics,
    fabricsPagination,
    fabricsLoading,
    allFabrics,
    drawerProductId,
    setActiveTab,
    setSearch,
    setToast,
    setProductFilters,
    clearProductFilters,
    setDrawerProductId,
    fetchProducts,
    fetchCategories,
    fetchFabrics,
    refreshAll,
  } = useCatalogStore();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [productModalTab, setProductModalTab] = useState<'basics' | 'pricing' | 'media'>('basics');

  const [variantModalOpen, setVariantModalOpen] = useState(false);
  const [variantParent, setVariantParent] = useState<ProductItem | null>(null);
  const [editingVariant, setEditingVariant] = useState<ProductVariant | null>(null);

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(null);

  const [fabricModalOpen, setFabricModalOpen] = useState(false);
  const [editingFabric, setEditingFabric] = useState<FabricTypeItem | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteCanArchive, setDeleteCanArchive] = useState(false);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Debounced server-side search
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (activeTab === 'products') void fetchProducts({ page: 1 });
      if (activeTab === 'categories') void fetchCategories({ page: 1 });
      if (activeTab === 'fabrics') void fetchFabrics({ page: 1 });
    }, 250);
    return () => window.clearTimeout(t);
  }, [search, activeTab, fetchProducts, fetchCategories, fetchFabrics]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast, setToast]);

  const drawerProduct = products.find((p) => p.id === drawerProductId) ?? null;

  const allVisibleSelected =
    products.length > 0 && products.every((p) => selectedIds.includes(p.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(products.map((p) => p.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handlePrimaryAdd = () => {
    if (activeTab === 'products') {
      setEditingProduct(null);
      setProductModalTab('basics');
      setProductModalOpen(true);
    } else if (activeTab === 'categories') {
      setEditingCategory(null);
      setCategoryModalOpen(true);
    } else {
      setEditingFabric(null);
      setFabricModalOpen(true);
    }
  };

  const primaryBtnLabel =
    activeTab === 'products'
      ? 'Add Product'
      : activeTab === 'categories'
        ? 'Add Category'
        : 'Add Fabric Type';

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError(null);
    setDeleteCanArchive(false);

    if (deleteTarget.kind === 'product') {
      const res = await adminCatalogApi.deleteProduct(deleteTarget.item.id);
      setDeleteBusy(false);
      if (res.ok && res.data) {
        setToast({ kind: 'success', text: res.data.message });
        if (drawerProductId === deleteTarget.item.id) setDrawerProductId(null);
        setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.item.id));
        setDeleteTarget(null);
        void refreshAll();
      } else {
        setDeleteError(res.error?.message ?? 'Could not delete product.');
        setDeleteCanArchive(Boolean(res.error?.can_archive));
      }
      return;
    }

    if (deleteTarget.kind === 'bulk-products') {
      const res = await adminCatalogApi.bulkDeleteProducts(deleteTarget.ids);
      setDeleteBusy(false);
      if (res.ok && res.data) {
        setToast({
          kind: res.data.blocked.length > 0 ? 'error' : 'success',
          text: res.data.message,
        });
        setSelectedIds([]);
        setDeleteTarget(null);
        void refreshAll();
      } else {
        setDeleteError(res.error?.message ?? 'Bulk delete failed.');
      }
      return;
    }

    if (deleteTarget.kind === 'variant') {
      const res = await adminCatalogApi.deleteVariant(deleteTarget.item.id);
      setDeleteBusy(false);
      if (res.ok && res.data) {
        setToast({ kind: 'success', text: res.data.message });
        setDeleteTarget(null);
        void refreshAll();
      } else {
        setDeleteError(res.error?.message ?? 'Could not delete variant.');
      }
      return;
    }

    if (deleteTarget.kind === 'category') {
      const res = await adminCatalogApi.deleteCategory(deleteTarget.item.id);
      setDeleteBusy(false);
      if (res.ok && res.data) {
        setToast({ kind: 'success', text: res.data.message });
        setDeleteTarget(null);
        void refreshAll();
      } else {
        setDeleteError(res.error?.message ?? 'Could not delete category.');
      }
      return;
    }

    if (deleteTarget.kind === 'fabric') {
      const res = await adminCatalogApi.deleteFabricType(deleteTarget.item.id);
      setDeleteBusy(false);
      if (res.ok && res.data) {
        setToast({ kind: 'success', text: res.data.message });
        setDeleteTarget(null);
        void refreshAll();
      } else {
        setDeleteError(res.error?.message ?? 'Could not delete fabric type.');
      }
    }
  };

  const handleArchiveFromDelete = async () => {
    if (!deleteTarget || deleteTarget.kind !== 'product') return;
    setDeleteBusy(true);
    const res = await adminCatalogApi.setProductActive(deleteTarget.item.id, false);
    setDeleteBusy(false);
    if (res.ok && res.data) {
      setToast({ kind: 'success', text: res.data.message });
      setDeleteTarget(null);
      void refreshAll();
    } else {
      setDeleteError(res.error?.message ?? 'Could not archive product.');
    }
  };

  const fabricPrefixForProduct = (prod: ProductItem | null) => {
    if (!prod?.fabric_type) return 'FAB';
    const match = allFabrics.find((f) => f.name.toUpperCase() === prod.fabric_type?.toUpperCase());
    return match?.sku_prefix ?? prod.fabric_type.slice(0, 3).toUpperCase();
  };

  const deleteModalCopy = (() => {
    if (!deleteTarget) return { title: '', desc: '' };
    switch (deleteTarget.kind) {
      case 'product':
        return {
          title: `Delete "${deleteTarget.item.pd_name}"?`,
          desc: 'Deleting this product permanently removes its variants and media. If orders reference it, PostgreSQL will block deletion and offer Archiving instead.',
        };
      case 'bulk-products':
        return {
          title: `Delete ${deleteTarget.ids.length} selected product(s)?`,
          desc: 'Products referenced by existing orders will be safely skipped and reported.',
        };
      case 'variant':
        return {
          title: `Delete SKU "${deleteTarget.item.sku}"?`,
          desc: 'This removes the color / L × W variant permanently.',
        };
      case 'category':
        return {
          title: `Delete category "${deleteTarget.item.title ?? deleteTarget.item.slug}"?`,
          desc: 'Products inside this category will be kept with no category assigned (ON DELETE SET NULL).',
        };
      case 'fabric':
        return {
          title: `Delete fabric type "${deleteTarget.item.name}"?`,
          desc: 'If any products still use this fabric type, deletion will be blocked.',
        };
    }
  })();

  return (
    <AdminLayout
      title="Products & Variants"
      subtitle="Manage fabrics, dimensions (L × W), images & videos, categories, and cloth types"
      showSearch={false}
      headerAction={
        <div className="flex items-center gap-gutter-sm">
          <label className="relative flex items-center w-52 sm:w-64">
            <span
              aria-hidden="true"
              className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-md pointer-events-none"
            >
              search
            </span>
            <input
              id="catalogSearchInput"
              name="catalog_search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, slug, or SKU..."
              className="w-full rounded-full border border-light-outline-variant bg-light-surface-container-low pl-10 pr-gutter-md py-gutter-xs font-body text-body-md text-light-on-surface"
            />
          </label>
          <button
            type="button"
            onClick={handlePrimaryAdd}
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              add
            </span>
            <span className="font-body text-label-md">{primaryBtnLabel}</span>
          </button>
        </div>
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
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        {/* 4 Backend-Calculated KPI Cards */}
        <section aria-label="Catalog summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
          {kpiCards.map((card) => (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                if (card.key === 'low_stock') {
                  setActiveTab('products');
                  setProductFilters({ stockFilter: 'LOW' });
                } else if (card.key === 'taxonomy') {
                  setActiveTab('categories');
                } else {
                  setActiveTab('products');
                  setProductFilters({ stockFilter: 'ALL' });
                }
              }}
              className="text-left rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md hover:border-light-primary transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="font-body text-label-sm text-light-on-surface-variant">{card.title}</span>
                <span
                  className={`material-symbols-outlined text-title-md ${
                    card.tone === 'error'
                      ? 'text-light-error'
                      : card.tone === 'warning'
                        ? 'text-light-warning'
                        : 'text-light-primary'
                  }`}
                  aria-hidden="true"
                >
                  {KPI_ICONS[card.key] ?? 'inventory_2'}
                </span>
              </div>
              <div
                className={`mt-gutter-xs font-headline text-headline-md tabular-nums ${
                  card.tone === 'error'
                    ? 'text-light-error'
                    : card.tone === 'warning'
                      ? 'text-light-warning'
                      : 'text-light-on-surface'
                }`}
              >
                {card.value}
              </div>
              <div className="font-body text-body-sm text-light-on-surface-variant">{card.subtitle}</div>
            </button>
          ))}
        </section>

        {/* 3-Tab Switcher + Products Filter Toolbar */}
        <section className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div
            className="inline-flex rounded-full border border-light-outline-variant bg-light-surface-container-lowest p-0.5"
            role="tablist"
            aria-label="Catalog workspace tabs"
          >
            {(
              [
                { key: 'products', label: `Products (${productsPagination.total_items})` },
                { key: 'categories', label: `Categories (${categoriesPagination.total_items})` },
                { key: 'fabrics', label: `Fabric Types (${fabricsPagination.total_items})` },
              ] as const
            ).map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.key)}
                  className={`px-gutter-md py-gutter-xs rounded-full font-body text-label-md transition-colors ${
                    active
                      ? 'bg-light-primary text-light-on-primary'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'products' && (
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <select
                id="catalogCategoryFilter"
                name="category_filter"
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setProductFilters({ categoryFilter: e.target.value })}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
              >
                <option value="ALL">All Categories</option>
                {allCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title ?? c.slug}
                  </option>
                ))}
              </select>

              <select
                id="catalogFabricFilter"
                name="fabric_filter"
                aria-label="Filter by fabric type"
                value={fabricFilter}
                onChange={(e) => setProductFilters({ fabricFilter: e.target.value })}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
              >
                <option value="ALL">All Fabric Types</option>
                {allFabrics.map((f) => (
                  <option key={f.id} value={f.name}>
                    {f.name}
                  </option>
                ))}
              </select>

              <select
                id="catalogStockFilter"
                name="stock_filter"
                aria-label="Filter by stock status"
                value={stockFilter}
                onChange={(e) => setProductFilters({ stockFilter: e.target.value })}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
              >
                <option value="ALL">All Stock</option>
                <option value="IN_STOCK">In Stock (&gt; 5)</option>
                <option value="LOW">Low Stock (&le; 5)</option>
                <option value="OUT">Out of Stock (0)</option>
                <option value="ARCHIVED">Archived</option>
              </select>

              <select
                id="catalogSortFilter"
                name="sort_filter"
                aria-label="Sort products"
                value={sortBy}
                onChange={(e) => setProductFilters({ sortBy: e.target.value })}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-sm pr-7 py-gutter-xs font-body text-body-sm"
              >
                <option value="NEWEST">Sort: Newest</option>
                <option value="PRICE_ASC">Price: Low &rarr; High</option>
                <option value="PRICE_DESC">Price: High &rarr; Low</option>
                <option value="STOCK_ASC">Stock: Low &rarr; High</option>
              </select>

              <button
                type="button"
                onClick={clearProductFilters}
                className="px-gutter-sm py-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm text-light-on-surface-variant hover:text-light-on-surface"
              >
                Clear
              </button>
            </div>
          )}
        </section>

        {/* Bulk Action Bar */}
        {activeTab === 'products' && selectedIds.length > 0 && (
          <div className="flex items-center justify-between gap-gutter-md rounded-md bg-light-primary-container text-light-on-primary-container px-gutter-md py-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                checklist
              </span>
              <span className="font-body text-label-md">{selectedIds.length} product(s) selected</span>
            </div>
            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-gutter-sm py-gutter-xs rounded bg-light-surface-container-lowest text-light-on-surface font-body text-label-sm"
              >
                Clear Selection
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteCanArchive(false);
                  setDeleteTarget({ kind: 'bulk-products', ids: selectedIds });
                }}
                className="px-gutter-sm py-gutter-xs rounded bg-light-error text-light-on-error font-body text-label-sm"
              >
                Delete Selected
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: PRODUCTS TABLE */}
        {activeTab === 'products' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-gutter-md py-gutter-sm bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between">
              <span className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
                {productsPagination.total_items} matching product(s)
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant hidden sm:inline">
                Click Variants to open the slide-over SKU &amp; L&times;W drawer
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[900px]">
                <thead>
                  <tr className="border-b border-light-outline-variant bg-light-surface-container-low/60">
                    <th className="w-10 pl-gutter-md pr-gutter-xs py-gutter-sm">
                      <input
                        type="checkbox"
                        aria-label="Select all products"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                        className="w-4 h-4 rounded border-light-outline accent-light-primary"
                      />
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Product
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Category
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Fabric Type
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Cloth Size &amp; SKUs
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Price (INR)
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Stock
                    </th>
                    <th className="pl-gutter-xs pr-gutter-md py-gutter-sm font-body text-label-sm text-light-on-surface-variant text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {products.length > 0 ? (
                    products.map((p) => (
                      <tr
                        key={p.id}
                        className="hover:bg-light-surface-container-low/70 transition-colors"
                      >
                        <td className="pl-gutter-md pr-gutter-xs py-gutter-sm">
                          <input
                            type="checkbox"
                            aria-label={`Select ${p.pd_name}`}
                            checked={selectedIds.includes(p.id)}
                            onChange={() => toggleSelectOne(p.id)}
                            className="w-4 h-4 rounded border-light-outline accent-light-primary"
                          />
                        </td>
                        <td className="px-gutter-xs py-gutter-sm">
                          <div className="flex items-center gap-gutter-sm min-w-0">
                            <img
                              src={p.pd_image}
                              alt={p.pd_name}
                              className="w-11 h-11 rounded object-cover border border-light-outline-variant shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-body text-label-md text-light-on-surface truncate">
                                {p.pd_name}
                              </div>
                              <div className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                                /{p.slug}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-gutter-xs py-gutter-sm font-body text-body-sm text-light-on-surface">
                          {p.category_title ?? '—'}
                        </td>
                        <td className="px-gutter-xs py-gutter-sm">
                          {p.fabric_type ? (
                            <span className="px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-mono text-mono-sm">
                              {p.fabric_type}
                            </span>
                          ) : (
                            <span className="font-body text-body-sm text-light-on-surface-variant">—</span>
                          )}
                        </td>
                        <td className="px-gutter-xs py-gutter-sm">
                          <div className="font-mono text-mono-sm text-light-on-surface">
                            {p.default_dimension_label ?? 'Not set'}
                          </div>
                          <div className="font-body text-body-sm text-light-on-surface-variant">
                            {p.variant_count} SKU(s) &bull; {p.media_count + 1} media
                          </div>
                          <button
                            type="button"
                            onClick={() => setDrawerProductId(p.id)}
                            className="mt-1 inline-flex items-center gap-1"
                            title="Manage colour & size variants"
                          >
                            {p.variants.some((v) => v.color_hex) ? (
                              <>
                                {p.variants
                                  .filter((v) => v.color_hex)
                                  .slice(0, 5)
                                  .map((v) => (
                                    <span
                                      key={v.id}
                                      style={{ backgroundColor: v.color_hex ?? '#8F4955' }}
                                      title={v.color_name ?? v.sku}
                                      className="w-3.5 h-3.5 rounded-full border border-light-outline-variant"
                                    />
                                  ))}
                                {p.variants.filter((v) => v.color_hex).length > 5 && (
                                  <span className="font-mono text-[10px] text-light-on-surface-variant">
                                    +{p.variants.filter((v) => v.color_hex).length - 5}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="font-body text-[11px] text-light-warning hover:underline">
                                + Add colours
                              </span>
                            )}
                          </button>
                        </td>
                        <td className="px-gutter-xs py-gutter-sm">
                          <div className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                            {p.sale_price_display}
                          </div>
                          {p.discount_percentage > 0 && (
                            <div className="font-mono text-[11px] text-light-success tabular-nums">
                              {p.discount_percentage}% off MRP
                            </div>
                          )}
                        </td>
                        <td className="px-gutter-xs py-gutter-sm">
                          <span
                            className={`px-2 py-0.5 rounded-full font-mono text-mono-sm tabular-nums ${
                              p.stock_status === 'ARCHIVED'
                                ? 'bg-light-surface-container-highest text-light-on-surface-variant'
                                : p.stock_status === 'OUT'
                                  ? 'bg-light-error-container text-light-on-error-container'
                                  : p.stock_status === 'LOW'
                                    ? 'bg-light-warning-container text-light-on-warning-container'
                                    : p.stock_status === 'IN_STOCK'
                                      ? 'bg-light-success-container text-light-on-success-container'
                                      : 'bg-light-surface-container-highest text-light-on-surface-variant'
                            }`}
                          >
                            {p.stock_status === 'ARCHIVED' ? 'ARCHIVED' : `${p.total_stock}`}
                          </span>
                        </td>
                        <td className="pl-gutter-xs pr-gutter-md py-gutter-sm text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDrawerProductId(p.id)}
                              className="px-2 py-1 rounded border border-light-primary/40 bg-light-surface-container-low text-light-primary font-body text-label-sm hover:bg-light-primary hover:text-light-on-primary transition-colors"
                            >
                              Variants
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProduct(p);
                                setProductModalTab('basics');
                                setProductModalOpen(true);
                              }}
                              className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm hover:bg-light-surface-container"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteCanArchive(false);
                                setDeleteTarget({ kind: 'product', item: p });
                              }}
                              className="px-2 py-1 rounded border border-light-error/40 bg-light-error-container/40 text-light-error font-body text-label-sm hover:bg-light-error-container"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-gutter-md py-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant"
                      >
                        {productsLoading
                          ? 'Loading products...'
                          : 'No products found. Click "+ Add Product" to add your first fabric or garment.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              pagination={productsPagination}
              itemLabel="products"
              onPageChange={(page) => void fetchProducts({ page })}
              onLimitChange={(limit) => void fetchProducts({ page: 1, limit })}
            />
          </section>
        )}

        {/* TAB 2: CATEGORIES TABLE */}
        {activeTab === 'categories' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-gutter-md py-gutter-sm bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-body text-title-md text-light-on-surface">Storefront Categories</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Manage <span className="font-mono text-mono-sm">product_categories</span> with cover media uploads
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingCategory(null);
                  setCategoryModalOpen(true);
                }}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-md"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  add
                </span>
                <span>Add Category</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-light-outline-variant bg-light-surface-container-low/60">
                    <th className="pl-gutter-md pr-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Category &amp; Subtitle
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Slug
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Display Type
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Products
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Active
                    </th>
                    <th className="pl-gutter-xs pr-gutter-md py-gutter-sm font-body text-label-sm text-light-on-surface-variant text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {categories.length > 0 ? (
                    categories.map((cat) => (
                      <tr key={cat.id} className="hover:bg-light-surface-container-low/70">
                        <td className="pl-gutter-md pr-gutter-xs py-gutter-sm">
                          <div className="flex items-center gap-gutter-sm">
                            {cat.image_video ? (
                              /\.(mp4|webm|mov)(\?|$)/i.test(cat.image_video) ? (
                                <video
                                  src={cat.image_video}
                                  muted
                                  playsInline
                                  className="w-10 h-10 rounded object-cover border border-light-outline-variant shrink-0"
                                />
                              ) : (
                                <img
                                  src={cat.image_video}
                                  alt={cat.title ?? cat.slug}
                                  className="w-10 h-10 rounded object-cover border border-light-outline-variant shrink-0"
                                />
                              )
                            ) : (
                              <div className="w-10 h-10 rounded bg-light-surface-container border border-light-outline-variant flex items-center justify-center shrink-0">
                                <span className="material-symbols-outlined text-title-md text-light-on-surface-variant" aria-hidden="true">
                                  category
                                </span>
                              </div>
                            )}
                            <div>
                              <div className="font-body text-label-md text-light-on-surface">
                                {cat.title ?? cat.slug}
                              </div>
                              <div className="font-body text-body-sm text-light-on-surface-variant">
                                {cat.subtitle || '—'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-gutter-xs py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant">
                          {cat.slug}
                        </td>
                        <td className="px-gutter-xs py-gutter-sm">
                          <span className="px-2 py-0.5 rounded-full bg-light-surface-container font-mono text-mono-sm">
                            {cat.display_type}
                          </span>
                        </td>
                        <td className="px-gutter-xs py-gutter-sm font-mono text-mono-sm tabular-nums">
                          {cat.product_count}
                        </td>
                        <td className="px-gutter-xs py-gutter-sm">
                          <span
                            className={`px-2 py-0.5 rounded-full font-mono text-mono-sm ${
                              cat.is_active
                                ? 'bg-light-success-container text-light-on-success-container'
                                : 'bg-light-surface-container-highest text-light-on-surface-variant'
                            }`}
                          >
                            {cat.is_active ? 'Active' : 'Hidden'}
                          </span>
                        </td>
                        <td className="pl-gutter-xs pr-gutter-md py-gutter-sm text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCategory(cat);
                                setCategoryModalOpen(true);
                              }}
                              className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm hover:bg-light-surface-container"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteCanArchive(false);
                                setDeleteTarget({ kind: 'category', item: cat });
                              }}
                              className="px-2 py-1 rounded border border-light-error/40 bg-light-error-container/40 text-light-error font-body text-label-sm hover:bg-light-error-container"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-gutter-md py-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant"
                      >
                        {categoriesLoading ? 'Loading categories...' : 'No categories created yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              pagination={categoriesPagination}
              itemLabel="categories"
              onPageChange={(page) => void fetchCategories({ page })}
              onLimitChange={(limit) => void fetchCategories({ page: 1, limit })}
            />
          </section>
        )}

        {/* TAB 3: FABRIC TYPES TABLE */}
        {activeTab === 'fabrics' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-gutter-md py-gutter-sm bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-body text-title-md text-light-on-surface">
                  Dynamic Fabric Types Registry
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Updates filter dropdowns and Product form cloth-type options immediately
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingFabric(null);
                  setFabricModalOpen(true);
                }}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-body text-label-md"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  add
                </span>
                <span>Add Fabric Type</span>
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-light-outline-variant bg-light-surface-container-low/60">
                    <th className="pl-gutter-md pr-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Fabric Type
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      SKU Prefix
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Default Width (Panna)
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      GSM / Care Note
                    </th>
                    <th className="px-gutter-xs py-gutter-sm font-body text-label-sm text-light-on-surface-variant">
                      Products
                    </th>
                    <th className="pl-gutter-xs pr-gutter-md py-gutter-sm font-body text-label-sm text-light-on-surface-variant text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {fabrics.length > 0 ? (
                    fabrics.map((fab) => (
                      <tr key={fab.id} className="hover:bg-light-surface-container-low/70">
                        <td className="pl-gutter-md pr-gutter-xs py-gutter-sm font-body text-label-md text-light-on-surface">
                          {fab.name}
                          {!fab.is_active && (
                            <span className="ml-2 px-1.5 py-0.5 rounded bg-light-surface-container-highest font-mono text-[10px]">
                              INACTIVE
                            </span>
                          )}
                        </td>
                        <td className="px-gutter-xs py-gutter-sm">
                          <span className="px-2 py-0.5 rounded bg-light-secondary-container text-light-on-secondary-container font-mono text-mono-sm">
                            {fab.sku_prefix}
                          </span>
                        </td>
                        <td className="px-gutter-xs py-gutter-sm font-mono text-mono-sm">
                          {fab.default_width_label ?? '—'}
                        </td>
                        <td className="px-gutter-xs py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                          {fab.gsm_care_note ?? '—'}
                        </td>
                        <td className="px-gutter-xs py-gutter-sm font-mono text-mono-sm tabular-nums">
                          {fab.product_count}
                        </td>
                        <td className="pl-gutter-xs pr-gutter-md py-gutter-sm text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFabric(fab);
                                setFabricModalOpen(true);
                              }}
                              className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm hover:bg-light-surface-container"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteCanArchive(false);
                                setDeleteTarget({ kind: 'fabric', item: fab });
                              }}
                              className="px-2 py-1 rounded border border-light-error/40 bg-light-error-container/40 text-light-error font-body text-label-sm hover:bg-light-error-container"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-gutter-md py-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant"
                      >
                        {fabricsLoading ? 'Loading fabric types...' : 'No fabric types registered yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              pagination={fabricsPagination}
              itemLabel="fabric types"
              onPageChange={(page) => void fetchFabrics({ page })}
              onLimitChange={(limit) => void fetchFabrics({ page: 1, limit })}
            />
          </section>
        )}
      </div>

      {/* Slide-Over Variants Drawer */}
      <VariantsDrawer
        product={drawerProduct}
        onClose={() => setDrawerProductId(null)}
        onAddVariant={(prod) => {
          setVariantParent(prod);
          setEditingVariant(null);
          setVariantModalOpen(true);
        }}
        onEditVariant={(prod, variant) => {
          setVariantParent(prod);
          setEditingVariant(variant);
          setVariantModalOpen(true);
        }}
        onDeleteVariant={(variant) => {
          setDeleteError(null);
          setDeleteCanArchive(false);
          setDeleteTarget({ kind: 'variant', item: variant });
        }}
        onEditProduct={(prod, tab = 'basics') => {
          setEditingProduct(prod);
          setProductModalTab(tab);
          setProductModalOpen(true);
        }}
        onStockSaved={(msg) => {
          setToast({ kind: 'success', text: msg });
          void refreshAll();
        }}
      />

      {/* Modals */}
      <ProductFormModal
        open={productModalOpen}
        editing={editingProduct}
        initialTab={productModalTab}
        categories={allCategories}
        fabrics={allFabrics}
        onClose={() => setProductModalOpen(false)}
        onSaved={(msg) => {
          setToast({ kind: 'success', text: msg });
          void refreshAll();
        }}
        onOpenNewCategory={() => {
          setEditingCategory(null);
          setCategoryModalOpen(true);
        }}
        onOpenNewFabric={() => {
          setEditingFabric(null);
          setFabricModalOpen(true);
        }}
      />

      <VariantFormModal
        open={variantModalOpen}
        product={variantParent}
        editing={editingVariant}
        skuPrefix={fabricPrefixForProduct(variantParent)}
        onClose={() => setVariantModalOpen(false)}
        onSaved={(msg) => {
          setToast({ kind: 'success', text: msg });
          void refreshAll();
        }}
      />

      <CategoryFormModal
        open={categoryModalOpen}
        editing={editingCategory}
        onClose={() => setCategoryModalOpen(false)}
        onSaved={(msg) => {
          setToast({ kind: 'success', text: msg });
          void refreshAll();
        }}
      />

      <FabricTypeFormModal
        open={fabricModalOpen}
        editing={editingFabric}
        onClose={() => setFabricModalOpen(false)}
        onSaved={(msg) => {
          setToast({ kind: 'success', text: msg });
          void refreshAll();
        }}
      />

      <DeleteConfirmModal
        open={deleteTarget !== null}
        title={deleteModalCopy.title}
        description={deleteModalCopy.desc}
        busy={deleteBusy}
        errorMessage={deleteError}
        canArchive={deleteCanArchive}
        onArchiveInstead={() => void handleArchiveFromDelete()}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
          setDeleteCanArchive(false);
        }}
      />
    </AdminLayout>
  );
}
