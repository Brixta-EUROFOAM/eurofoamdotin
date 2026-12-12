"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import MattressStack from "@/components/store/MattressStack";
import Stamp from "@/components/store/Stamp";
import { AUTO_SLIDES, AutoSlideView, type AutoSlide } from "@/components/store/GallerySlides";
import type { Mattress } from "@/lib/catalog";
import { productThumbnail, productImageProps, productImageRatio } from "@/lib/product-image-variants";
import { OPTIONS_EVENT, optionPhoto, type OptionsDetail } from "@/lib/option-photos";

type Slide = { kind: "photo"; src: string } | { kind: AutoSlide };

/*
  Product gallery: your photos + slides drawn from the product's data
  (layers, trial, sizes, delivery). Arrows, swipe, "2 / 8" counter and a
  full-screen view, like the big mattress sites.
*/
export default function ProductGallery({
  mattress,
  trialNights,
  customSizes,
}: {
  mattress: Mattress;
  trialNights: number;
  customSizes?: boolean;
}) {
  // an upgrade picked in the buy box can swap the main photo (e.g. latex layers)
  const [upgradePhoto, setUpgradePhoto] = useState<string | null>(null);
  const shown = useRef<string | null>(null);
  useEffect(() => {
    const onPick = (e: Event) => {
      const d = (e as CustomEvent<OptionsDetail>).detail;
      if (!d || d.slug !== mattress.slug) return;
      const src = optionPhoto(mattress.slug, d.picked);
      if (src === shown.current) return;
      shown.current = src;
      setUpgradePhoto(src);
      setI(0);
    };
    window.addEventListener(OPTIONS_EVENT, onPick);
    return () => window.removeEventListener(OPTIONS_EVENT, onPick);
  }, [mattress.slug]);

  const photos = Array.from(new Set([mattress.image, ...(mattress.gallery || [])].filter(Boolean)));
  if (upgradePhoto && photos.length) photos[0] = upgradePhoto;
  const on =(k: AutoSlide) => (mattress.slides ? mattress.slides.includes(k) : true) && ((k !== "inside" && k !== "cutaway") || mattress.layers.length > 0);
  const auto = AUTO_SLIDES.map((a) => a.id).filter(on);

  // main photo (or the 3D cutaway if there's no photo), layer breakdown, trial, more photos, sizes, delivery
  const slides: Slide[] = [];
  if (photos[0]) slides.push({ kind: "photo", src: photos[0] });
  if (auto.includes("cutaway") && mattress.layers.length) slides.push({ kind: "cutaway" });
  if (auto.includes("inside")) slides.push({ kind: "inside" });
  if (auto.includes("trial")) slides.push({ kind: "trial" });
  for (const src of photos.slice(1)) slides.push({ kind: "photo", src });
  if (auto.includes("sizes")) slides.push({ kind: "sizes" });
  if (auto.includes("delivery")) slides.push({ kind: "delivery" });
  if (!slides.length) slides.push({ kind: "inside" });

  const [i, setI] = useState(0);
  // frame takes the shape of the main photo (square photos → square frame, tall → 4:5)
  const [ratio, setRatio] = useState<string | null>(
    () => productImageRatio(photos[0])
  );
  useEffect(() => {
    if (!photos[0]) return;
    const knownRatio = productImageRatio(photos[0]);
    if (knownRatio) {
      setRatio(knownRatio);
      return;
    }
    const im = new Image();
    im.onload = () => {
      const r = im.naturalWidth / im.naturalHeight;
      setRatio(r > 0.95 ? "1 / 1" : "4 / 5");
    };
    im.src = photos[0];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos[0]]);
  const [full, setFull] = useState(false);
  const n = slides.length;
  const go = useCallback((d: number) => setI((x) => (x + d + n) % n), [n]);
  const touch = useRef<number | null>(null);
  const badge = mattress.photoBadge !== false;

  useEffect(() => {
    if (!full) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", k);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", k);
      document.documentElement.style.overflow = "";
    };
  }, [full, go]);

  const swipe = {
    onTouchStart: (e: React.TouchEvent) => (touch.current = e.touches[0].clientX),
    onTouchEnd: (e: React.TouchEvent) => {
      if (touch.current === null) return;
      const dx = e.changedTouches[0].clientX - touch.current;
      if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      touch.current = null;
    },
  };

  const render = (s: Slide, fullSize = false) =>
    s.kind === "photo" ? (
      <div className="g-slide g-slide--photo">
        <span className="g-slide-fill" style={{ backgroundImage: `url("${productThumbnail(s.src)}")` }} aria-hidden="true" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          {...(fullSize ? { src: s.src } : productImageProps(s.src))}
          alt={`${mattress.name} mattress product photograph`}
          loading="eager"
          fetchPriority="high"
          decoding="async"
        />
        {badge ? (
          <Stamp className="g-slide-badge" ring="Sleep on it at home" center={String(trialNights)} sub="nights" tone="indigo" size={110} rotate={-8} />
        ) : null}
      </div>
    ) : (
      <AutoSlideView kind={s.kind} mattress={mattress} trialNights={trialNights} customSizes={customSizes} />
    );

  const label = (s: Slide) => (s.kind === "photo" ? "Photo" : AUTO_SLIDES.find((a) => a.id === s.kind)?.label || s.kind);

  return (
    <div className="g-gallery">
      <div className="g-gallery-main g-gallery-main--slides" style={ratio ? { aspectRatio: ratio } : undefined} {...swipe}>
        <div className="g-gallery-track" style={{ transform: `translateX(-${i * 100}%)` }}>
          {slides.map((s, k) => (
            <div className="g-gallery-cell" key={k} aria-hidden={k !== i} role="group" aria-roledescription="slide" aria-label={`${k + 1} of ${n}: ${label(s)}`}>
              {k === i ? render(s) : null}
            </div>
          ))}
        </div>
        {n > 1 ? (
          <>
            <button type="button" className="g-gal-arrow g-gal-arrow--prev" onClick={() => go(-1)} aria-label="Previous image">
              ‹
            </button>
            <button type="button" className="g-gal-arrow g-gal-arrow--next" onClick={() => go(1)} aria-label="Next image">
              ›
            </button>
          </>
        ) : null}
        <span className="g-gal-count" aria-live="polite">
          {i + 1} / {n}
        </span>
        <button type="button" className="g-gal-full" onClick={() => setFull(true)} aria-label="View full screen">
          ⤢
        </button>
      </div>

      {n > 1 ? (
        <div className="g-gallery-thumbs" role="group" aria-label="Product images">
          {slides.map((s, k) => (
            <button key={k} type="button" aria-pressed={k === i} aria-current={k === i} aria-label={`${k + 1}: ${label(s)}`} onClick={() => setI(k)} title={label(s)}>
              {s.kind === "photo" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={productThumbnail(s.src)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  width={80}
                  height={100}
                />
              ) : s.kind === "inside" ? (
                <div style={{ padding: "14px 8px" }}>
                  <MattressStack layers={mattress.layers} />
                </div>
              ) : (
                <div className="g-thumb-slide" style={{ display: "grid", placeItems: "center", fontSize: ".7rem", padding: 4 }}>{label(s)}</div>
              )}
            </button>
          ))}
        </div>
      ) : null}

      {full && typeof document !== "undefined" ? createPortal(
        <div className="g-lightbox" role="dialog" aria-modal="true" aria-label={`${mattress.name} images`} {...swipe}>
          <button type="button" className="g-lightbox-x" onClick={() => setFull(false)} aria-label="Close">
            ×
          </button>
          <div className="g-lightbox-stage" onClick={(e) => e.target === e.currentTarget && setFull(false)}>
            <div className="g-lightbox-frame" style={ratio ? { aspectRatio: ratio } : undefined}>{render(slides[i], true)}</div>
          </div>
          {n > 1 ? (
            <>
              <button type="button" className="g-gal-arrow g-gal-arrow--prev" onClick={() => go(-1)} aria-label="Previous image">
                ‹
              </button>
              <button type="button" className="g-gal-arrow g-gal-arrow--next" onClick={() => go(1)} aria-label="Next image">
                ›
              </button>
            </>
          ) : null}
          <span className="g-gal-count g-gal-count--lb">
            {i + 1} / {n}
          </span>
        </div>,
        document.body
      ) : null}
    </div>
  );
}
