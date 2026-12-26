import type {
  CartResponse,
  CheckoutResponse,
  CustomerAddress,
  CustomerEnquiry,
  PublicOrder,
  PublicPoliciesResponse,
  PublicProductDetail,
  StorefrontHomeData,
  StorefrontProductsResponse,
  WishlistResponse,
} from "@/types/storefront";

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  message?: string;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      credentials: "include",
      cache: "no-store",
      ...init,
    });
    const body = (await res.json().catch(() => null)) as
      | (T & { message?: string })
      | { message?: string }
      | null;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        message: body?.message ?? `Request failed (${res.status}).`,
      };
    }
    return {
      ok: true,
      status: res.status,
      data: body as T,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      message: "Network error. Please check your connection and try again.",
    };
  }
}

export const storefrontApi = {
  async getHome(): Promise<StorefrontHomeData | null> {
    const res = await requestJson<StorefrontHomeData>("/api/storefront/home");
    return res.ok ? (res.data ?? null) : null;
  },

  async listProducts(params: {
    q?: string;
    category?: string;
    fabric?: string;
    min_price?: string;
    max_price?: string;
    in_stock?: boolean;
    sort?: string;
    page?: number;
    limit?: number;
  }): Promise<StorefrontProductsResponse | null> {
    const sp = new URLSearchParams();
    if (params.q?.trim()) sp.set("q", params.q.trim());
    if (params.category && params.category !== "ALL") sp.set("category", params.category);
    if (params.fabric && params.fabric !== "ALL") sp.set("fabric", params.fabric);
    if (params.min_price) sp.set("min_price", params.min_price);
    if (params.max_price) sp.set("max_price", params.max_price);
    if (params.in_stock) sp.set("in_stock", "true");
    if (params.sort) sp.set("sort", params.sort);
    if (params.page) sp.set("page", String(params.page));
    if (params.limit) sp.set("limit", String(params.limit));
    const qs = sp.toString();
    const res = await requestJson<StorefrontProductsResponse>(
      `/api/storefront/products${qs ? `?${qs}` : ""}`,
    );
    return res.ok ? (res.data ?? null) : null;
  },

  async getProductDetail(slug: string): Promise<ApiResult<PublicProductDetail>> {
    return requestJson<PublicProductDetail>(
      `/api/storefront/products/${encodeURIComponent(slug)}`,
    );
  },

  async getPolicies(): Promise<PublicPoliciesResponse | null> {
    const res = await requestJson<PublicPoliciesResponse>("/api/storefront/policies");
    return res.ok ? (res.data ?? null) : null;
  },

  async submitEnquiry(payload: {
    enquiry_type: "GENERAL" | "BULK" | "PRODUCT";
    product_id?: string;
    name: string;
    email: string;
    phone?: string;
    subject: string;
    message: string;
  }): Promise<{ ok: boolean; message: string }> {
    const res = await requestJson<{ message: string }>("/api/storefront/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return {
      ok: res.ok,
      message: res.ok
        ? (res.data?.message ?? "Enquiry sent!")
        : (res.message ?? "Could not send enquiry."),
    };
  },

  // Cart (authenticated)
  getCart() {
    return requestJson<CartResponse>("/api/storefront/cart");
  },

  addToCart(payload: { product_id: string; variant_id?: string | null; quantity?: number }) {
    return requestJson<CartResponse>("/api/storefront/cart/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  updateCartItem(itemId: string, quantity: number) {
    return requestJson<CartResponse>(`/api/storefront/cart/items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity }),
    });
  },

  removeCartItem(itemId: string) {
    return requestJson<CartResponse>(`/api/storefront/cart/items/${itemId}`, {
      method: "DELETE",
    });
  },

  // Wishlist (authenticated)
  getWishlist() {
    return requestJson<WishlistResponse>("/api/storefront/wishlist");
  },

  addToWishlist(productId: string) {
    return requestJson<WishlistResponse>("/api/storefront/wishlist/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product_id: productId }),
    });
  },

  removeFromWishlist(productId: string) {
    return requestJson<WishlistResponse>(`/api/storefront/wishlist/items/${productId}`, {
      method: "DELETE",
    });
  },

  // Addresses (authenticated)
  listAddresses() {
    return requestJson<CustomerAddress[]>("/api/storefront/addresses");
  },

  upsertAddress(payload: {
    id?: string;
    address_line_1: string;
    address_line_2?: string;
    city: string;
    state: string;
    pincode: string;
    is_default?: boolean;
  }) {
    return requestJson<CustomerAddress[]>("/api/storefront/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  deleteAddress(id: string) {
    return requestJson<CustomerAddress[]>(`/api/storefront/addresses/${id}`, {
      method: "DELETE",
    });
  },

  // Checkout & Orders (authenticated)
  checkout(formData: FormData, idempotencyKey: string) {
    return requestJson<CheckoutResponse>("/api/storefront/checkout", {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: formData,
    });
  },

  listOrders() {
    return requestJson<PublicOrder[]>("/api/storefront/orders");
  },

  getOrder(orderNumber: string) {
    return requestJson<PublicOrder>(
      `/api/storefront/orders/${encodeURIComponent(orderNumber)}`,
    );
  },

  submitReview(payload: { product_id: string; rating: number; comment: string }) {
    return requestJson<{ success: boolean; message: string }>("/api/storefront/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },

  listMyEnquiries() {
    return requestJson<CustomerEnquiry[]>("/api/storefront/my-enquiries");
  },
};

export function safeLogoUrl(raw?: string | null): string {
  if (!raw || raw.startsWith("/console/")) return "/uploads/lunara_logo.jpg";
  return raw;
}
