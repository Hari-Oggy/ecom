import { useEffect, useState } from 'react';

interface ReelSlide {
  src: string;
  alt: string;
  label: string;
}

const REEL_SLIDES: ReelSlide[] = [
  {
    src: '/console/images/lookbook_saree_1.jpg',
    alt: 'Woman wearing deep burgundy Banarasi silk saree',
    label: 'Banarasi Silk Saree',
  },
  {
    src: '/console/images/lookbook_chudithar_1.jpg',
    alt: 'Woman wearing dusty rose Chanderi silk chudithar',
    label: 'Chanderi Silk Chudithar',
  },
  {
    src: '/console/images/lookbook_saree_2.jpg',
    alt: 'Woman wearing emerald organza saree',
    label: 'Emerald Organza Saree',
  },
];

export function EditorialReelPanel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setPlaying(false);
    }
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % REEL_SLIDES.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [playing]);

  const currentSlide = REEL_SLIDES[activeIndex];

  return (
    <aside className="lg:col-span-5 relative overflow-hidden bg-light-surface-container-low border-b lg:border-b-0 lg:border-r border-light-outline-variant p-gutter-lg lg:p-gutter-xl flex flex-col justify-between min-h-[260px] lg:min-h-screen">
      {/* Background lookbook reel */}
      <div className="absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        {REEL_SLIDES.map((slide, idx) => (
          <img
            key={slide.src}
            src={slide.src}
            alt={slide.alt}
            className={`absolute inset-0 w-full h-full object-cover object-top transition-opacity duration-1000 ${
              idx === activeIndex ? 'reel-frame-active' : 'reel-frame-idle'
            }`}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-t from-light-surface-container-low/80 via-light-surface-container-low/20 to-light-surface-container-low/45" />
      </div>

      {/* Top brand header & pause/play control */}
      <div className="relative z-10 flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm rounded-full bg-light-surface-container-lowest/85 backdrop-blur-sm border border-light-outline-variant/70 pl-1.5 pr-gutter-md py-1">
          <div className="w-9 h-9 rounded-full bg-light-surface-container-lowest border border-light-outline-variant p-1 flex items-center justify-center shrink-0 overflow-hidden">
            <img
              src="/console/uploads/lunara-fashion_-elegant-feminine-logo-ca07cf.png"
              alt="Lunara Fashion"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="font-headline text-title-md text-light-primary leading-tight">Lunara</div>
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
            Lunara Atelier &bull; Operator Portal
          </span>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Manage woven collections, cut-length stock, and storefront routes
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Protected operator gateway backed by PostgreSQL{' '}
            <span className="font-mono text-mono-sm">super_admins</span> and HttpOnly{' '}
            <span className="font-mono text-mono-sm">ecommerce_session</span> cookies.
          </p>
        </div>
      </div>
    </aside>
  );
}
