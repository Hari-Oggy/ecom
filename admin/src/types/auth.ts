export interface AdminProfile {
  id: number;
  username: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  has_google_linked: boolean;
  last_login_at: string | null;
}

export interface AdminAuthResponse {
  success: boolean;
  message: string;
  admin: AdminProfile | null;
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

export interface AdminLoginPayload {
  identifier: string;
  password: string;
  remember_me: boolean;
  recaptcha_token?: string | null;
}

export type AuthView = 'login' | 'forgot';
export type ForgotStep = 'request' | 'otp' | 'reset' | 'done';

export interface StatusBanner {
  kind: 'success' | 'error' | 'info';
  title: string;
  text: string;
}
