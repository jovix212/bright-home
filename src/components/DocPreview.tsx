"use client";

import { useEffect, useRef, useState } from "react";

/** Side padding of the preview canvas: tighter on phones. */
const PAD_X = (width: number) => (width < 480 ? 12 : 20);

// A4 dimensions at 96 dpi
const A4_W = 794;
const A4_H = 1123;

const ZOOM_MIN  = 0.3;
const ZOOM_MAX  = 1.1;
const ZOOM_STEP = 0.1;
const ZOOM_DEFAULT = 0.68;

export function DocPreview({ children }: { children: React.ReactNode }) {
  const [zoom, setZoom] = useState(ZOOM_DEFAULT);
  const [fit, setFit] = useState(ZOOM_DEFAULT);
  const touched = useRef(false);
  const canvas = useRef<HTMLDivElement>(null);

  // Open at a size that shows the whole page width, so nothing is cut off on a
  // phone; stop following the width once someone zooms by hand.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const measure = () => {
      const room = el.clientWidth - 2 * PAD_X(el.clientWidth);
      const next = Math.max(ZOOM_MIN, Math.min(ZOOM_DEFAULT, +(room / A4_W).toFixed(2)));
      setFit(next);
      if (!touched.current) setZoom(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const zoomIn  = () => { touched.current = true; setZoom((z) => Math.min(+(z + ZOOM_STEP).toFixed(2), ZOOM_MAX)); };
  const zoomOut = () => { touched.current = true; setZoom((z) => Math.max(+(z - ZOOM_STEP).toFixed(2), ZOOM_MIN)); };
  const reset   = () => { touched.current = false; setZoom(fit); };

  return (
    <div
      style={{ display: "flex", flexDirection: "column", minHeight: 0 }}
      className="rounded-2xl border border-border bg-[var(--surface)] overflow-hidden"
    >
      {/* ── Toolbar ── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 16px",
          borderBottom: "1px solid var(--border)",
          background: "var(--surface-soft)",
          flexShrink: 0,
        }}
      >
        <span style={{ fontSize: 11, color: "var(--muted-soft)", letterSpacing: "0.05em", textTransform: "uppercase", fontWeight: 500 }}>
          Document preview
        </span>

        {/* Zoom controls */}
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <ZoomBtn onClick={zoomOut} disabled={zoom <= ZOOM_MIN} title="Zoom out">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </ZoomBtn>

          <button
            onClick={reset}
            style={{
              fontSize: 11,
              fontVariantNumeric: "tabular-nums",
              minWidth: 44,
              textAlign: "center",
              padding: "3px 6px",
              borderRadius: 5,
              border: "1px solid var(--border)",
              background: "var(--surface)",
              color: "var(--muted)",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
            title="Reset zoom"
          >
            {Math.round(zoom * 100)}%
          </button>

          <ZoomBtn onClick={zoomIn} disabled={zoom >= ZOOM_MAX} title="Zoom in">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </ZoomBtn>
        </div>
      </div>

      {/* ── Preview canvas — self-contained scroll, does not bleed to page ── */}
      <div
        ref={canvas}
        className="bh-doc-canvas"
        style={{
          overflow: "auto",
          background: "#e8e8e4",
          display: "flex",
          // "safe" keeps the left edge reachable when the sheet is wider than the box.
          justifyContent: "safe center",
          alignItems: "flex-start",
          height: "min(620px, 70vh)",
          /* Prevents scroll from bubbling to the page when
             this container hits top/bottom — Chrome, Edge, Safari 15.4+ */
          overscrollBehavior: "contain",
        }}
      >
        {/*
          Outer wrapper takes the VISUAL (scaled) dimensions so the scroll
          container knows the real content size.
          Inner div holds the actual A4 content, scaled from top-left.
          This approach works identically in Chrome, Edge, and Safari.
        */}
        <div
          style={{
            position: "relative",
            width:  A4_W * zoom,
            height: A4_H * zoom,
            flexShrink: 0,
          }}
        >
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width:  A4_W,
              height: A4_H,
              transformOrigin: "top left",
              transform: `scale(${zoom})`,
              /* Shadow on the paper itself */
              boxShadow: "0 2px 8px rgba(0,0,0,0.10), 0 12px 32px rgba(0,0,0,0.10)",
            }}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Small zoom button ── */
function ZoomBtn({
  onClick,
  disabled,
  title,
  children,
}: {
  onClick: () => void;
  disabled: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: 28,
        height: 28,
        borderRadius: 6,
        border: "1px solid var(--border)",
        background: "var(--surface)",
        color: disabled ? "var(--muted-soft)" : "var(--foreground)",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.45 : 1,
        transition: "background 0.12s",
        fontFamily: "inherit",
      }}
    >
      {children}
    </button>
  );
}
