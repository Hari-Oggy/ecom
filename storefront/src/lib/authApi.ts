import type {
  AuthResponse,
  ForgotPasswordResponse,
  StorefrontConfig,
  VerifyOtpResponse,
} from "@/types/auth";

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T;
}

async function postJson<T>(url: string, body: unknown): Promise<ApiResult<T>> {
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({
    success: false,
    message: `Unexpected server response (${res.status}).`,
  }))) as T;
  return { ok: res.ok, status: res.status, data };
}

export const authApi = {
  async me(): Promise<ApiResult<AuthResponse>> {
    const res = await fetch("/api/auth/me", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({
      success: false,
      message: "Not authenticated.",
      user: null,
    }))) as AuthResponse;
    return { ok: res.ok, status: res.status, data };
  },

  signin(email: string, password: string) {
    return postJson<AuthResponse>("/api/auth/signin", { email, password });
  },

  signup(payload: {
    username: string;
    email: string;
    phone?: string;
    gender?: string;
    password: string;
  }) {
    return postJson<AuthResponse>("/api/auth/signup", payload);
  },

  logout() {
    return postJson<AuthResponse>("/api/auth/logout", {});
  },

  forgotPassword(email: string) {
    return postJson<ForgotPasswordResponse>("/api/auth/forgot-password", { email });
  },

  verifyOtp(email: string, otp: string) {
    return postJson<VerifyOtpResponse>("/api/auth/verify-otp", { email, otp });
  },

  resetPassword(reset_token: string, new_password: string) {
    return postJson<AuthResponse>("/api/auth/reset-password", {
      reset_token,
      new_password,
    });
  },

  googleOAuthUrl(nextPath = "/account") {
    const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/account";
    return `/api/auth/google?next=${encodeURIComponent(safeNext)}`;
  },

  async storefrontConfig(): Promise<StorefrontConfig | null> {
    try {
      const res = await fetch("/api/storefront/config", { cache: "no-store" });
      if (!res.ok) return null;
      return (await res.json()) as StorefrontConfig;
    } catch {
      return null;
    }
  },
};

export const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_denied: "Google sign-in was cancelled. You can try again or use your email below.",
  invalid_state: "Your Google sign-in session expired. Please try again.",
  exchange_failed: "Unable to complete Google authentication. Please try again.",
  userinfo_failed: "Could not retrieve your Google profile. Please try again.",
  email_unverified: "Please verify your email address in your Google account first.",
  account_disabled: "This account has been deactivated. Please contact Lunara support.",
  account_error: "We could not finish creating your account. Please try again or sign up with email.",
  session_error: "Failed to start your session. Please sign in again.",
  server_error: "Something went wrong while signing in with Google. Please try again.",
};
