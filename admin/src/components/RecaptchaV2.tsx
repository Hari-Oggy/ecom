import { useEffect, useRef } from 'react';

interface RecaptchaWindow extends Window {
  grecaptcha?: {
    render: (
      container: HTMLElement,
      options: {
        sitekey: string;
        callback: (token: string) => void;
        'expired-callback': () => void;
        'error-callback': () => void;
      },
    ) => number;
    reset: (widgetId?: number) => void;
  };
  onLunaraRecaptchaLoad?: () => void;
}

interface RecaptchaV2Props {
  siteKey: string;
  onTokenChange: (token: string | null) => void;
  resetSignal?: number;
}

const SCRIPT_ID = 'google-recaptcha-v2-script';

/**
 * Reusable Google reCAPTCHA v2 checkbox widget.
 * Currently commented out in `LoginPage.tsx` and `src/handlers/admin_auth.rs`
 * during initial development. To enable:
 *   1. Set `VITE_RECAPTCHA_SITE_KEY` in `admin/.env.local`
 *   2. Set `RECAPTCHA_SECRET_KEY` in the backend `.env`
 *   3. Uncomment `<RecaptchaV2 ... />` in `LoginPage.tsx` and `verify_recaptcha_v2` in `admin_auth.rs`.
 */
export function RecaptchaV2({ siteKey, onTokenChange, resetSignal = 0 }: RecaptchaV2Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<number | null>(null);

  useEffect(() => {
    const win = window as RecaptchaWindow;

    const renderWidget = () => {
      if (!containerRef.current || !win.grecaptcha || widgetIdRef.current !== null) return;
      widgetIdRef.current = win.grecaptcha.render(containerRef.current, {
        sitekey: siteKey,
        callback: (token) => onTokenChange(token),
        'expired-callback': () => onTokenChange(null),
        'error-callback': () => onTokenChange(null),
      });
    };

    if (win.grecaptcha?.render) {
      renderWidget();
      return;
    }

    win.onLunaraRecaptchaLoad = renderWidget;
    if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = 'https://www.google.com/recaptcha/api.js?onload=onLunaraRecaptchaLoad&render=explicit';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }, [siteKey, onTokenChange]);

  useEffect(() => {
    const win = window as RecaptchaWindow;
    if (resetSignal > 0 && widgetIdRef.current !== null && win.grecaptcha?.reset) {
      win.grecaptcha.reset(widgetIdRef.current);
      onTokenChange(null);
    }
  }, [resetSignal, onTokenChange]);

  return (
    <div className="flex justify-center py-gutter-xs">
      <div ref={containerRef} />
    </div>
  );
}
