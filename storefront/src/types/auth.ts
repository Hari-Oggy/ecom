export interface StorefrontUser {
  id: string;
  username: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  gender: string | null;
  auth_provider: "email" | "google";
  created_at: string | null;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  user: StorefrontUser | null;
}

export interface ForgotPasswordResponse {
  success: boolean;
  message: string;
  cooldown_seconds: number;
}

export interface VerifyOtpResponse {
  success: boolean;
  message: string;
  reset_token: string | null;
  remaining_attempts: number | null;
}

export interface StorefrontConfig {
  site_name: string;
  store_tagline: string | null;
  logo_url: string | null;
  favicon_url: string | null;
  support_email: string | null;
  support_phone: string | null;
  under_maintenance: boolean;
  maintenance_message: string | null;
}
