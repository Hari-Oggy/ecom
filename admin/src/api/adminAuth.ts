import type {
  AdminAuthResponse,
  AdminLoginPayload,
  ForgotPasswordResponse,
  VerifyOtpResponse,
} from '../types/auth';

const API_BASE = '/api/admin/auth';

async function requestJson<T>(path: string, init?: RequestInit): Promise<{ status: number; data: T }> {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  let data: T;
  try {
    data = (await response.json()) as T;
  } catch {
    throw new Error('Unexpected response from server.');
  }

  return { status: response.status, data };
}

export const adminAuthApi = {
  login(payload: AdminLoginPayload) {
    return requestJson<AdminAuthResponse>('/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  me() {
    return requestJson<AdminAuthResponse>('/me', { method: 'GET' });
  },

  logout() {
    return requestJson<AdminAuthResponse>('/logout', { method: 'POST' });
  },

  googleLoginUrl() {
    return `${API_BASE}/google`;
  },

  requestResetOtp(identifier: string) {
    return requestJson<ForgotPasswordResponse>('/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    });
  },

  verifyResetOtp(identifier: string, otp: string) {
    return requestJson<VerifyOtpResponse>('/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ identifier, otp }),
    });
  },

  resetPassword(resetToken: string, newPassword: string) {
    return requestJson<AdminAuthResponse>('/reset-password', {
      method: 'POST',
      body: JSON.stringify({ reset_token: resetToken, new_password: newPassword }),
    });
  },
};
