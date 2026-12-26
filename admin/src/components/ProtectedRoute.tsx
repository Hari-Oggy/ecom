import { type ReactNode, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { admin, checkedSession, checkSession } = useAuthStore();

  useEffect(() => {
    if (!checkedSession) {
      void checkSession();
    }
  }, [checkedSession, checkSession]);

  if (!checkedSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface text-light-on-surface-variant font-mono text-mono-sm">
        Verifying admin session...
      </div>
    );
  }

  if (!admin) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
