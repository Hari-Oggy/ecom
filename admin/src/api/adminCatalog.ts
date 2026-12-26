import type {
  ApiErrorPayload,
  CategoriesListResponse,
  CategoryItem,
  FabricTypeItem,
  FabricTypesListResponse,
  ProductItem,
  ProductVariant,
  ProductsListResponse,
  UpsertFabricTypePayload,
  UpsertVariantPayload,
} from '../types/catalog';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: ApiErrorPayload;
}

async function fetchApi<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  const isFormData = init?.body instanceof FormData;
  const response = await fetch(url, {
    credentials: 'include',
    headers: isFormData
      ? init?.headers
      : {
          'Content-Type': 'application/json',
          ...(init?.headers ?? {}),
        },
    ...init,
  });

  const payload = await response.json().catch(() => null);
  if (response.ok) {
    return { ok: true, status: response.status, data: payload as T };
  }
  return {
    ok: false,
    status: response.status,
    error: (payload as ApiErrorPayload) ?? {
      success: false,
      code: 'HTTP_ERROR',
      message: `Request failed with status ${response.status}.`,
    },
  };
}

export const adminCatalogApi = {
  listProducts(params: {
    search?: string;
    category_id?: string;
    fabric_type?: string;
    stock?: string;
    sort?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.category_id && params.category_id !== 'ALL') qs.set('category_id', params.category_id);
    if (params.fabric_type && params.fabric_type !== 'ALL') qs.set('fabric_type', params.fabric_type);
    if (params.stock && params.stock !== 'ALL') qs.set('stock', params.stock);
    if (params.sort) qs.set('sort', params.sort);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return fetchApi<ProductsListResponse>(`/api/admin/products?${qs.toString()}`);
  },

  upsertProduct(formData: FormData) {
    return fetchApi<{ success: boolean; action: string; message: string; data: ProductItem }>(
      '/api/admin/products',
      { method: 'POST', body: formData },
    );
  },

  setProductActive(id: string, isActive: boolean) {
    return fetchApi<{ success: boolean; message: string; data: ProductItem }>(
      `/api/admin/products/${id}/archive`,
      { method: 'POST', body: JSON.stringify({ is_active: isActive }) },
    );
  },

  deleteProduct(id: string) {
    return fetchApi<{ success: boolean; message: string }>(`/api/admin/products/${id}`, {
      method: 'DELETE',
    });
  },

  bulkDeleteProducts(ids: string[]) {
    return fetchApi<{
      success: boolean;
      deleted_count: number;
      blocked: { id: string; name: string; reason: string; can_archive: boolean }[];
      message: string;
    }>('/api/admin/products/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
  },

  upsertVariant(payload: UpsertVariantPayload) {
    return fetchApi<{ success: boolean; action: string; message: string; data: ProductVariant }>(
      '/api/admin/variants',
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  bulkSaveVariantStock(updates: { id: string; stock_quantity: number }[]) {
    return fetchApi<{ success: boolean; updated_count: number; message: string }>(
      '/api/admin/variants/bulk-stock',
      { method: 'POST', body: JSON.stringify({ updates }) },
    );
  },

  deleteVariant(id: string) {
    return fetchApi<{ success: boolean; message: string }>(`/api/admin/variants/${id}`, {
      method: 'DELETE',
    });
  },

  listCategories(params: { search?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return fetchApi<CategoriesListResponse>(`/api/admin/categories?${qs.toString()}`);
  },

  upsertCategory(formData: FormData) {
    return fetchApi<{ success: boolean; action: string; message: string; data: CategoryItem }>(
      '/api/admin/categories',
      { method: 'POST', body: formData },
    );
  },

  deleteCategory(id: string) {
    return fetchApi<{ success: boolean; message: string }>(`/api/admin/categories/${id}`, {
      method: 'DELETE',
    });
  },

  listFabricTypes(params: { search?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return fetchApi<FabricTypesListResponse>(`/api/admin/fabric-types?${qs.toString()}`);
  },

  upsertFabricType(payload: UpsertFabricTypePayload) {
    return fetchApi<{ success: boolean; action: string; message: string; data: FabricTypeItem }>(
      '/api/admin/fabric-types',
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },

  deleteFabricType(id: string) {
    return fetchApi<{ success: boolean; message: string }>(`/api/admin/fabric-types/${id}`, {
      method: 'DELETE',
    });
  },
};
