"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PublicBanner } from "@/types/storefront";

interface HeroSlide {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  desktopUrl: string;
  desktopMediaType: "image" | "video";
  desktopPoster?: string;
  mobileUrl?: string;
  mobileMediaType?: "image" | "video";
  mobilePoster?: string;
  focalClass: string;
}

function mapBannerToSlide(b: PublicBanner, siteName: string): HeroSlide {
  return {
    id: b.id,
    badge: siteName,
    title: b.title || siteName,
    subtitle: b.subtitle || "",
    ctaLabel: b.cta_label || "Explore Collection",
    ctaHref: b.redirect_url || "#trending",
    desktopUrl: b.image_video,
    desktopMediaType: b.media_type === "video" ? "video" : "image",
    desktopPoster: b.thumbnail_url ?? undefined,
    mobileUrl: b.mobile_image_video ?? undefined,
    mobileMediaType:
      b.mobile_media_type === "video" ? "video" : b.mobile_image_video ? "image" : undefined,
    mobilePoster: b.mobile_thumbnail_url ?? undefined,
    focalClass: "object-[74%_15%]",
  };
}

interface HeroBannerCarouselProps {
  liveBanners: PublicBanner[];
  siteName: string;
  storeTagline?: string | null;
  isLoading: boolean;
}

export function HeroBannerCarousel({
  liveBanners,
  siteName,
  storeTagline,
  isLoading,
}: HeroBannerCarouselProps) {
  const slides = liveBanners.map((b) => mapBannerToSlide(b, siteName));

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused || slides.length <= 1) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [isPaused, slides.length]);

  if (slides.length === 0) {
    return (
      <section
        aria-label="Storefront hero"
        className="relative w-full bg-primary overflow-hidden min-h-[380px] md:min-h-[480px] flex items-center"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_75%_30%,rgba(198,159,99,0.22),transparent_55%)]"
        />
        <div className="relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 lg:px-12 py-16">
          {isLoading ? (
            <div className="max-w-xl flex flex-col gap-4 animate-pulse" aria-hidden="true">
              <div className="h-6 w-36 rounded-full bg-white/15" />
              <div className="h-12 w-full rounded-xl bg-white/15" />
              <div className="h-12 w-3/4 rounded-xl bg-white/15" />
              <div className="h-5 w-2/3 rounded-lg bg-white/10" />
            </div>
          ) : (
            <div className="max-w-xl flex flex-col gap-4">
              <span className="self-start rounded-full bg-surface-container-lowest/95 border border-champagne-gold px-4 py-1 text-xs font-semibold tracking-wide text-primary">
                {siteName}
              </span>
              <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-on-primary text-balance">
                {storeTagline || siteName}
              </h1>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href="#trending"
                  className="min-h-[48px] inline-flex items-center justify-center rounded-full bg-surface-container-lowest text-primary hover:bg-surface-container-low border border-champagne-gold px-7 py-3 text-sm font-semibold transition-colors"
                >
                  Explore Collection
                </a>
                <a
                  href="#bulk-enquiry"
                  className="min-h-[48px] inline-flex items-center justify-center rounded-full bg-primary/60 border border-on-primary/55 text-on-primary hover:bg-primary/80 px-6 py-3 text-sm font-semibold transition-colors"
                >
                  Book Bridal Consultation
                </a>
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  const safeIndex = activeIndex % slides.length;
  const current = slides[safeIndex];

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % slides.length);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured collections"
      className="relative w-full bg-primary overflow-hidden md:min-h-[600px] lg:min-h-[660px]"
    >
      {/* Mobile-first clean image frame (model face 100% unobstructed); Desktop absolute full-bleed */}
      <div className="relative w-full aspect-[4/3.6] sm:aspect-[16/10] md:aspect-auto md:absolute md:inset-0 overflow-hidden">
        {slides.map((slide, idx) => {
          const active = idx === safeIndex;
          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${idx + 1} of ${slides.length}`}
              aria-hidden={!active}
              className={`absolute inset-0 transition-opacity duration-700 ease-out ${
                active ? "opacity-100 z-0" : "opacity-0 pointer-events-none -z-10"
              }`}
            >
              {/* Desktop media */}
              {slide.desktopMediaType === "video" ? (
                <video
                  src={slide.desktopUrl}
                  poster={slide.desktopPoster}
                  muted
                  loop
                  autoPlay={!isPaused && active}
                  playsInline
                  className={`${slide.mobileUrl ? "hidden md:block" : "block"} w-full h-full object-cover ${slide.focalClass}`}
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={slide.desktopUrl}
                  alt={slide.title}
                  className={`${slide.mobileUrl ? "hidden md:block" : "block"} w-full h-full object-cover ${slide.focalClass}`}
                />
              )}

              {/* Mobile override media when supplied */}
              {slide.mobileUrl &&
                (slide.mobileMediaType === "video" ? (
                  <video
                    src={slide.mobileUrl}
                    poster={slide.mobilePoster}
                    muted
                    loop
                    autoPlay={!isPaused && active}
                    playsInline
                    className="md:hidden w-full h-full object-cover object-top"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={slide.mobileUrl}
                    alt={slide.title}
                    className="md:hidden w-full h-full object-cover object-top"
                  />
                ))}

              <div
                aria-hidden="true"
                className="hidden md:block absolute inset-0 bg-gradient-to-r from-scrim/85 via-primary/48 to-transparent"
              />
              <div
                aria-hidden="true"
                className="md:hidden absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-primary to-transparent"
              />
            </div>
          );
        })}
      </div>

      {/* Slide copy & CTAs: stacked cleanly below photo on mobile; left-aligned editorial overlay on md+ */}
      <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-7 pb-16 md:py-12 md:pb-20 md:min-h-[600px] lg:min-h-[660px] flex flex-col justify-center">
        <div className="max-w-xl flex flex-col gap-3.5 sm:gap-4 lunara-enter" key={current.id}>
          <span className="self-start rounded-full bg-surface-container-lowest/95 border border-champagne-gold px-4 py-1 text-xs font-semibold tracking-wide text-primary">
            {current.badge}
          </span>
          <h1 className="font-display text-3xl sm:text-5xl lg:text-[56px] lg:leading-[64px] font-semibold tracking-tight text-on-primary text-balance">
            {current.title}
          </h1>
          {current.subtitle && (
            <p className="text-sm sm:text-base leading-6 sm:leading-7 text-inverse-on-surface/92 max-w-lg">
              {current.subtitle}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {current.ctaHref.startsWith("http") ? (
              <a
                href={current.ctaHref}
                className="min-h-[48px] inline-flex items-center justify-center rounded-full bg-surface-container-lowest text-primary hover:bg-surface-container-low border border-champagne-gold px-7 py-3 text-sm font-semibold transition-colors shadow-[var(--shadow-bloom)]"
              >
                {current.ctaLabel}
              </a>
            ) : (
              <Link
                href={current.ctaHref}
                className="min-h-[48px] inline-flex items-center justify-center rounded-full bg-surface-container-lowest text-primary hover:bg-surface-container-low border border-champagne-gold px-7 py-3 text-sm font-semibold transition-colors shadow-[var(--shadow-bloom)]"
              >
                {current.ctaLabel}
              </Link>
            )}
            <a
              href="#bulk-enquiry"
              className="min-h-[48px] inline-flex items-center justify-center rounded-full bg-primary/60 md:bg-primary/50 backdrop-blur-sm border border-on-primary/55 text-on-primary hover:bg-primary/80 px-6 py-3 text-sm font-semibold transition-colors"
            >
              Book Bridal Consultation
            </a>
          </div>
        </div>
      </div>

      {/* Polite status region */}
      <p className="sr-only" role="status" aria-live="polite">
        Slide {safeIndex + 1} of {slides.length}: {current.title}
      </p>

      {/* Accessible Controls (Pause/Play, Prev/Next, Markers) */}
      {slides.length > 1 && (
        <div className="absolute bottom-5 inset-x-0 z-20 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2" role="group" aria-label="Choose a hero slide">
            {slides.map((s, idx) => {
              const active = idx === safeIndex;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Go to slide ${idx + 1}: ${s.title}`}
                  aria-current={active ? "true" : undefined}
                  onClick={() => setActiveIndex(idx)}
                  className="p-2 flex items-center justify-center rounded-full focus-visible:outline-white"
                >
                  <span
                    className={`block h-2 rounded-full transition-all ${
                      active
                        ? "w-8 bg-champagne-gold ring-2 ring-white/50"
                        : "w-2.5 bg-white/55 hover:bg-white/85"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              aria-label={isPaused ? "Play slideshow" : "Pause slideshow"}
              className="min-h-[36px] rounded-full bg-surface-container-lowest/90 hover:bg-surface-container-lowest border border-outline-variant px-3.5 py-1.5 text-xs font-semibold text-primary transition-colors"
            >
              {isPaused ? "Play" : "Pause"}
            </button>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous slide"
              className="w-9 h-9 rounded-full bg-surface-container-lowest/90 hover:bg-surface-container-lowest border border-outline-variant text-primary flex items-center justify-center transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next slide"
              className="w-9 h-9 rounded-full bg-surface-container-lowest/90 hover:bg-surface-container-lowest border border-outline-variant text-primary flex items-center justify-center transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
