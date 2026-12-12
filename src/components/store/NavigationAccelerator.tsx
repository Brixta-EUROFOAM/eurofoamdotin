"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";

const PUBLIC_ROUTES = [
  "/",
  "/mattresses",
  "/sleep-quiz",
];

const ALLOWED_ROUTES = new Set([
  ...PUBLIC_ROUTES,
  "/cart",
  "/account",
  "/checkout",
  "/wishlist",
  "/compare",
  "/size-guide",
]);

export default function NavigationAccelerator() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const warmed = new Set<string>();

    const connection = (
      navigator as Navigator & {
        connection?: {
          saveData?: boolean;
          effectiveType?: string;
        };
      }
    ).connection;

    const constrained =
      connection?.saveData ||
      ["slow-2g", "2g"].includes(
        connection?.effectiveType || ""
      );

    function warm(href: string) {
      if (href === pathname || warmed.has(href)) return;
      warmed.add(href);
      router.prefetch(href);
    }

    function onIntent(event: Event) {
      if (!(event.target instanceof Element)) return;

      const link = event.target.closest("a[href]");
      if (!link) return;

      const url = new URL(
        link.getAttribute("href") || "",
        window.location.origin
      );

      if (url.origin !== window.location.origin) return;
      if (url.search || url.hash) return;

      if (
        ALLOWED_ROUTES.has(url.pathname) ||
        /^\/mattresses\/gadda-(regular|pro|ultimate)$/
          .test(url.pathname)
      ) {
        warm(url.pathname);
      }
    }

    const events = [
      "pointerover",
      "pointerdown",
      "focusin",
    ];

    events.forEach(event =>
      document.addEventListener(event, onIntent, {
        passive: true,
      })
    );

    const timers: number[] = [];

    function preload() {
      if (constrained) return;

      PUBLIC_ROUTES.forEach((route, index) => {
        timers.push(window.setTimeout(
          () => warm(route),
          index * 600
        ));
      });
    }

    let idle: number | undefined;
    let fallback: number | undefined;

    if (typeof window.requestIdleCallback === "function") {
      idle = window.requestIdleCallback(preload, {
        timeout: 2500,
      });
    } else {
      fallback = window.setTimeout(preload, 1800);
    }

    return () => {
      events.forEach(event =>
        document.removeEventListener(event, onIntent)
      );

      timers.forEach(timer => window.clearTimeout(timer));

      if (idle !== undefined) {
        window.cancelIdleCallback(idle);
      }

      if (fallback !== undefined) {
        window.clearTimeout(fallback);
      }
    };
  }, [router, pathname]);

  return null;
}
