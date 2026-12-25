import { spaceQueryClient } from "@hatch/space-sdk/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./theme.css";

// Last line of defence against a black screen: if anything in the game
// throws while rendering (older webview, missing API), show a readable
// fallback with a reload button instead of an empty dark page.
class BootBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    console.error("404 Runner render failed", error);
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 14,
          padding: 24,
          textAlign: "center",
          background:
            "radial-gradient(120% 90% at 50% 0%, #1b2560 0%, #0a1030 45%, #240b2e 100%)",
          color: "#e8f6ff",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        }}
      >
        <div style={{ fontSize: 40, fontWeight: 800, color: "#fff" }}>404 RUNNER</div>
        <p style={{ fontSize: 14, lineHeight: 1.6, color: "#c7d2f5", maxWidth: 320, margin: 0 }}>
          The game hit a snag while starting on this device. Tap reload — it
          usually clears right away.
        </p>
        <button
          type="button"
          onClick={() => location.reload()}
          style={{
            padding: "12px 26px",
            border: 0,
            borderRadius: 14,
            background: "#00e5ff",
            color: "#02141a",
            font: "inherit",
            fontSize: 14,
            fontWeight: 800,
            letterSpacing: "0.14em",
            cursor: "pointer",
          }}
        >
          ↻ RELOAD GAME
        </button>
        <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.24em", color: "rgba(255,255,255,0.45)" }}>
          MADE BY MAHANT · 404 LAB TECH
        </div>
      </div>
    );
  }
}

const rootEl = document.querySelector<HTMLElement>("[data-generated-space-root]");
if (!rootEl) {
  throw new Error("missing generated space root element");
}

// If you edit this file: keep `<QueryClientProvider client={spaceQueryClient}>`
// wrapping the app (every space shares the SDK's QueryClient), and keep
// BOTH the `hatch-space-root` class AND the `data-hatch-space-root`
// attribute on the outer div. The SDK styles select on
// `.hatch-space-root[data-hatch-space-root]` to apply mobile safe-area
// insets (notches, gesture bars, etc.), correct viewport sizing, and the
// hosting header/chrome offsets — dropping either breaks layout silently.
try {
  createRoot(rootEl).render(
    <StrictMode>
      <QueryClientProvider client={spaceQueryClient}>
        <div className="hatch-space-root" data-hatch-space-root>
          <BootBoundary>
            <App />
          </BootBoundary>
        </div>
      </QueryClientProvider>
    </StrictMode>,
  );
  // Tell the inline boot watchdog (index.html) the bundle arrived and
  // executed, so it never auto-retries a game that is already starting.
  (window as Window & { __runnerBooted?: boolean }).__runnerBooted = true;
} catch (error) {
  // Bundle executed but mounting threw before React could replace the
  // poster: surface it on the poster instead of loading forever. The
  // watchdog's reload button (cache-busting) stays available.
  console.error("404 Runner mount failed", error);
  const msg = document.getElementById("boot-msg");
  if (msg) {
    msg.textContent =
      "The game hit a snag while starting on this device. Tap reload — it usually clears right away.";
  }
  const btn = document.getElementById("boot-reload");
  if (btn) btn.style.display = "block";
  throw error;
}

// Webfonts swap in well after first paint — never compete with the game
// bundle/assets on a slow connection, never block the game screen on a
// font CDN. If the fetch fails (offline, blocked), system faces stay.
window.setTimeout(() => {
  try {
    const fontLink = document.createElement("link");
    fontLink.rel = "stylesheet";
    fontLink.href =
      "https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=JetBrains+Mono:wght@400;600;800&display=swap";
    document.head.appendChild(fontLink);
  } catch {
    // Fonts are decoration; the game runs fine without them.
  }
}, 1500);
