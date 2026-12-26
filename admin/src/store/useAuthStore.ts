import { create } from 'zustand';
import { adminAuthApi } from '../api/adminAuth';
import type {
  AdminLoginPayload,
  AdminProfile,
  AuthView,
  ForgotStep,
  StatusBanner,
} from '../types/auth';

interface AuthState {
  admin: AdminProfile | null;
  checkedSession: boolean;
  loading: boolean;
  authView: AuthView;
  forgotStep: ForgotStep;
  resetIdentifier: string;
  resetToken: string | null;
  resendCooldown: number;
  remainingAttempts: number | null;
  banner: StatusBanner | null;

  setAuthView: (view: AuthView) => void;
  setBanner: (banner: StatusBanner | null) => void;
  setResetIdentifier: (identifier: string) => void;
  setForgotStep: (step: ForgotStep) => void;
  tickCooldown: () => void;
  resetForgotFlow: () => void;

  checkSession: () => Promise<void>;
  login: (payload: AdminLoginPayload) => Promise<boolean>;
  logout: () => Promise<void>;
  requestOtp: (identifier: string) => Promise<boolean>;
  verifyOtp: (otp: string) => Promise<boolean>;
  completeReset: (newPassword: string) => Promise<boolean>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  admin: null,
  checkedSession: false,
  loading: false,
  authView: 'login',
  forgotStep: 'request',
  resetIdentifier: '',
  resetToken: null,
  resendCooldown: 0,
  remainingAttempts: null,
  banner: null,

  setAuthView: (view) => set({ authView: view, banner: null }),
  setBanner: (banner) => set({ banner }),
  setResetIdentifier: (identifier) => set({ resetIdentifier: identifier }),
  setForgotStep: (step) => set({ forgotStep: step, banner: null }),

  tickCooldown: () => {
    const current = get().resendCooldown;
    if (current > 0) {
      set({ resendCooldown: current - 1 });
    }
  },

  resetForgotFlow: () =>
    set({
      authView: 'login',
      forgotStep: 'request',
      resetToken: null,
      remainingAttempts: null,
      resendCooldown: 0,
      banner: null,
    }),

  checkSession: async () => {
    try {
      const { status, data } = await adminAuthApi.me();
      if (status === 200 && data.success && data.admin) {
        set({ admin: data.admin, checkedSession: true });
        return;
      }
      set({ admin: null, checkedSession: true });
    } catch {
      set({ admin: null, checkedSession: true });
    }
  },

  login: async (payload) => {
    set({ loading: true, banner: null });
    try {
      const { status, data } = await adminAuthApi.login(payload);
      if (status === 200 && data.success && data.admin) {
        set({
          admin: data.admin,
          checkedSession: true,
          loading: false,
          banner: {
            kind: 'success',
            title: 'Signed In',
            text: `Welcome back, ${data.admin.username}. Redirecting to your console...`,
          },
        });
        return true;
      }
      set({
        loading: false,
        banner: {
          kind: 'error',
          title: 'Sign-In Failed',
          text: data.message || 'Invalid username/email or password.',
        },
      });
      return false;
    } catch {
      set({
        loading: false,
        banner: {
          kind: 'error',
          title: 'Connection Error',
          text: 'Could not reach the admin authentication server. Confirm the Rust backend is running.',
        },
      });
      return false;
    }
  },

  logout: async () => {
    set({ loading: true });
    try {
      await adminAuthApi.logout();
    } finally {
      set({
        admin: null,
        loading: false,
        authView: 'login',
        forgotStep: 'request',
        resetToken: null,
        banner: {
          kind: 'info',
          title: 'Signed Out',
          text: 'Your admin session has been cleared safely.',
        },
      });
    }
  },

  requestOtp: async (identifier) => {
    set({ loading: true, banner: null });
    try {
      const { status, data } = await adminAuthApi.requestResetOtp(identifier);
      if (status === 200 && data.success) {
        set({
          loading: false,
          resetIdentifier: identifier.trim(),
          forgotStep: 'otp',
          resendCooldown: data.cooldown_seconds || 60,
          remainingAttempts: null,
          banner: {
            kind: 'info',
            title: 'Verification Code Sent',
            text: data.message,
          },
        });
        return true;
      }
      set({
        loading: false,
        banner: {
          kind: 'error',
          title: 'Request Failed',
          text: data.message || 'Could not dispatch a verification code.',
        },
      });
      return false;
    } catch {
      set({
        loading: false,
        banner: {
          kind: 'error',
          title: 'Connection Error',
          text: 'Unable to reach the server to request a reset code.',
        },
      });
      return false;
    }
  },

  verifyOtp: async (otp) => {
    const identifier = get().resetIdentifier;
    set({ loading: true, banner: null });
    try {
      const { status, data } = await adminAuthApi.verifyResetOtp(identifier, otp);
      if (status === 200 && data.success && data.reset_token) {
        set({
          loading: false,
          resetToken: data.reset_token,
          forgotStep: 'reset',
          remainingAttempts: null,
          banner: {
            kind: 'success',
            title: 'Code Verified',
            text: data.message,
          },
        });
        return true;
      }
      set({
        loading: false,
        remainingAttempts: data.remaining_attempts,
        banner: {
          kind: 'error',
          title: status === 429 ? 'Code Locked' : 'Verification Failed',
          text: data.message || 'Incorrect or expired verification code.',
        },
      });
      return false;
    } catch {
      set({
        loading: false,
        banner: {
          kind: 'error',
          title: 'Connection Error',
          text: 'Unable to verify the code right now. Please try again.',
        },
      });
      return false;
    }
  },

  completeReset: async (newPassword) => {
    const token = get().resetToken;
    if (!token) {
      set({
        forgotStep: 'request',
        banner: {
          kind: 'error',
          title: 'Reset Session Expired',
          text: 'Please request a fresh verification code to continue.',
        },
      });
      return false;
    }
    set({ loading: true, banner: null });
    try {
      const { status, data } = await adminAuthApi.resetPassword(token, newPassword);
      if (status === 200 && data.success) {
        set({
          loading: false,
          resetToken: null,
          forgotStep: 'done',
          banner: {
            kind: 'success',
            title: 'Password Updated',
            text: data.message,
          },
        });
        return true;
      }
      set({
        loading: false,
        banner: {
          kind: 'error',
          title: 'Reset Failed',
          text: data.message || 'Could not update password.',
        },
      });
      return false;
    } catch {
      set({
        loading: false,
        banner: {
          kind: 'error',
          title: 'Connection Error',
          text: 'Unable to reset your password right now.',
        },
      });
      return false;
    }
  },
}));
