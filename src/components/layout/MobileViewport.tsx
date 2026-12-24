"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Keeps the app in a real phone-sized canvas even when an Android browser
 * forces a desktop layout viewport ("Desktop site").
 *
 * In desktop-site mode, innerWidth can be much wider than screen.width.
 * The canvas is sized to the physical device's CSS width and CSS zoom
 * compensates for that forced layout viewport. Normal mobile and desktop
 * browsers retain their normal scale.
 */
export function MobileViewport({ children }: { children: ReactNode }) {
  const viewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const applyViewport = () => {
      const layoutWidth = Math.max(
        1,
        document.documentElement.clientWidth || window.innerWidth,
      );
      const layoutHeight = Math.max(
        1,
        window.innerHeight || document.documentElement.clientHeight,
      );
      const screenWidth = Math.max(1, window.screen.width || layoutWidth);
      const screenHeight = Math.max(1, window.screen.height || layoutHeight);
      const isHandset = Math.min(screenWidth, screenHeight) <= 600;
      const canvasWidth = isHandset ? Math.min(screenWidth, 430) : 430;
      const needsDesktopSiteCorrection =
        isHandset && layoutWidth > canvasWidth * 1.2;
      const scale = needsDesktopSiteCorrection
        ? layoutWidth / canvasWidth
        : 1;
      const canvasHeight = Math.ceil(layoutHeight / scale);

      viewport.style.width = `${canvasWidth}px`;
      viewport.style.maxWidth = `${canvasWidth}px`;
      viewport.style.marginInline = "auto";
      viewport.style.minHeight = `${canvasHeight}px`;
      viewport.style.setProperty(
        "--amd-mobile-viewport-height",
        `${canvasHeight}px`,
      );
      viewport.style.zoom = String(scale);
      viewport.dataset.viewportMode = needsDesktopSiteCorrection
        ? "desktop-site-corrected"
        : "device";
    };

    applyViewport();
    window.addEventListener("resize", applyViewport);
    window.addEventListener("orientationchange", applyViewport);

    return () => {
      window.removeEventListener("resize", applyViewport);
      window.removeEventListener("orientationchange", applyViewport);
    };
  }, []);

  return (
    <div ref={viewportRef} className="mobile-viewport">
      {children}
    </div>
  );
}
