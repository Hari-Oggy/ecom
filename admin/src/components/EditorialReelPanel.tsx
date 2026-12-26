import { useEffect, useState } from 'react';
import { adminSettingsApi } from '../api/adminSettings';

interface ReelSlide {
  id: string;
  media_type: 'image' | 'video';
  src: string;
  poster?: string;
  alt: string;
  label: string;
}

const DEFAULT_SLIDES: ReelSlide[] = [
  {
    id: 'default-1',
    media_type: 'image',
    src: '/console/images/lookbook_saree_1.jpg',
    alt: 'Woman wearing deep burgundy Banarasi silk saree',
    label: 'Banarasi Silk Saree',
  },
  {
    id: 'default-2',
    media_type: 'image',
    src: '/console/images/lookbook_chudithar_1.jpg',
    alt: 'Woman wearing dusty rose Chanderi silk chudithar',
    label: 'Chanderi Silk Chudithar',
  },
  {
    id: 'default-3',
    media_type: 'image',
    src: '/console/images/lookbook_saree_2.jpg',
    alt: 'Woman wearing emerald organza saree',
    label: 'Emerald Organza Saree',
  },
];

export function EditorialReelPanel() {
  const [slides, setSlides] = useState<ReelSlide[]>(DEFAULT_SLIDES);
  const [siteName, setSiteName] = useState('Lunara');
  const [logoUrl, setLogoUrl] = useState('/console/uploads/lunara-fashion_-elegant-feminine-logo-ca07cf.png');
  const [headline, setHeadline] = useState('Manage woven collections, cut-length stock, and storefront routes');
  const [subtext, setSubtext] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setPlaying(false);
    }
    void adminSettingsApi.getPublicLoginMedia().then((res) => {
      if (!res.ok || !res.data) return;
      if (res.data.site_name) setSiteName(res.data.site_name);
      if (res.data.logo_url) setLogoUrl(res.data.logo_url);
      if (res.data.admin_login_headline) setHeadline(res.data.admin_login_headline);
      if (res.data.admin_login_subtext) setSubtext(res.data.admin_login_subtext);
      if (res.data.media.length > 0) {
        setSlides(
          res.data.media.map((m, idx) => ({
            id: m.id,
            media_type: m.media_type,
            src: m.url,
            poster: m.thumbnail_url ?? undefined,
            alt: m.label || `Lunara slide ${idx + 1}`,
            label: m.label || `Lookbook ${idx + 1}`,
          })),
        );
        setActiveIndex(0);
      }
    });
  }, []);

  useEffect(() => {
    if (!playing || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [playing, slides.length]);

  const currentSlide = slides[activeIndex % slides.length] ?? DEFAULT_SLIDES[0];

  return (
    <aside className="lg:col-span-5 relative overflow-hidden bg-light-surface-container-low border-b lg:border-b-0 lg:border-r border-light-outline-variant p-gutter-lg lg:p-gutter-xl flex flex-col justify-between min-h-[260px] lg:min-h-screen">
      {/* Background dynamic image/video reel */}
      <div className="absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        {slides.map((slide, idx) =>
          slide.media_type === 'video' ? (
            <video
              key={slide.id}
              src={slide.src}
              poster={slide.poster}
              muted
              loop
              autoPlay
              playsInline
              className={`absolute inset-0 w-full h-full object-cover object-top transition-opacity duration-1000 ${
                idx === activeIndex ? 'reel-frame-active' : 'reel-frame-idle'
              }`}
            />
          ) : (
            <img
              key={slide.id}
              src={slide.src}
              alt={slide.alt}
              className={`absolute inset-0 w-full h-full object-cover object-top transition-opacity duration-1000 ${
                idx === activeIndex ? 'reel-frame-active' : 'reel-frame-idle'
              }`}
            />
          ),
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-light-surface-container-low/80 via-light-surface-container-low/20 to-light-surface-container-low/45" />
      </div>

      {/* Top brand header & pause/play control */}
      <div className="relative z-10 flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm rounded-full bg-light-surface-container-lowest/85 backdrop-blur-sm border border-light-outline-variant/70 pl-1.5 pr-gutter-md py-1">
          <div className="w-9 h-9 rounded-full bg-light-surface-container-lowest border border-light-outline-variant p-1 flex items-center justify-center shrink-0 overflow-hidden">
            <img
              src={logoUrl}
              alt={siteName}
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="font-headline text-title-md text-light-primary leading-tight">{siteName}</div>
            <div className="font-body text-body-sm text-light-on-surface-variant leading-tight">Admin Console</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-pressed={!playing}
          aria-label={playing ? `Pause lookbook reel (${currentSlide.label})` : `Play lookbook reel (${currentSlide.label})`}
          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low font-mono text-mono-sm transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
            {playing ? 'pause_circle' : 'play_circle'}
          </span>
          <span className="hidden sm:inline">{currentSlide.label}</span>
        </button>
      </div>

      {/* Bottom editorial card */}
      <div className="relative z-10 mt-auto pt-gutter-xl hidden lg:block">
        <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest/95 p-gutter-md flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-sm text-light-secondary uppercase">
            {siteName} &bull; Operator Portal
          </span>
          <h2 className="font-headline text-headline-md text-light-on-surface">{headline}</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {subtext || (
              <>
                Protected operator gateway backed by PostgreSQL{' '}
                <span className="font-mono text-mono-sm">super_admins</span> and HttpOnly{' '}
                <span className="font-mono text-mono-sm">ecommerce_session</span> cookies.
              </>
            )}
          </p>
        </div>
      </div>
    </aside>
  );
}
