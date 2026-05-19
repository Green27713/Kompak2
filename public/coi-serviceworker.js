/*
 * coi-serviceworker — injects COOP + COEP headers via a service worker
 * to enable SharedArrayBuffer (required by FFmpeg.wasm) in all contexts.
 * Based on https://github.com/gzuidhof/coi-serviceworker (MIT)
 */

/* ── Service worker context ── */
if (typeof window === "undefined") {
  self.addEventListener("install", () => self.skipWaiting());

  self.addEventListener("activate", (event) =>
    event.waitUntil(self.clients.claim())
  );

  self.addEventListener("fetch", (event) => {
    if (
      event.request.cache === "only-if-cached" &&
      event.request.mode !== "same-origin"
    ) return;

    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.status === 0) return response;
          const headers = new Headers(response.headers);
          headers.set("Cross-Origin-Opener-Policy", "same-origin");
          headers.set("Cross-Origin-Embedder-Policy", "require-corp");
          headers.set("Cross-Origin-Resource-Policy", "cross-origin");
          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
        })
        .catch(() => fetch(event.request))
    );
  });

/* ── Main thread context ── */
} else {
  (() => {
    if (window.crossOriginIsolated) return;
    if (!("serviceWorker" in navigator)) return;

    const RELOAD_FLAG = "__coi_reload__";
    const src = document.currentScript && document.currentScript.src;
    if (!src) return;

    navigator.serviceWorker.register(src).then((reg) => {
      // Mark that we're expecting to reload so we don't loop
      const alreadyReloading = sessionStorage.getItem(RELOAD_FLAG);

      function doReload() {
        if (alreadyReloading) return;
        sessionStorage.setItem(RELOAD_FLAG, "1");
        window.location.reload();
      }

      if (reg.active) {
        // SW already installed from a prior visit but page still not isolated
        // (e.g. server headers were removed by proxy). Reload to let SW intercept.
        doReload();
        return;
      }

      // Wait for the service worker to activate and claim this client
      navigator.serviceWorker.addEventListener("controllerchange", doReload);

      // Safety fallback: if controllerchange never fires, reload after 2 s
      setTimeout(() => {
        if (!window.crossOriginIsolated) doReload();
      }, 2000);
    }).catch((err) => {
      console.warn("[coi-sw] Registration failed:", err);
    });

    // Clear the reload flag on confirmed isolation so subsequent visits
    // don't skip registration unnecessarily
    if (window.crossOriginIsolated) {
      sessionStorage.removeItem(RELOAD_FLAG);
    }
  })();
}
