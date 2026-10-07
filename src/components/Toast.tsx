"use client";

import { useEffect, useState } from "react";
import type { Flash } from "@/lib/flash";

const COLORS: Record<Flash["type"], { bg: string; icon: string }> = {
  success: { bg: "#16a34a", icon: "✓" },
  error:   { bg: "#dc2626", icon: "✕" },
  info:    { bg: "#0ea5e9", icon: "i" },
};

export function Toast({ flash }: { flash: Flash | null }) {
  const [visible, setVisible] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  const flashId = flash?.id;
  useEffect(() => {
    if (!flashId) return;
    // Skip if we already showed this exact flash id (e.g. user navigated back)
    let lastSeen: string | null = null;
    try { lastSeen = sessionStorage.getItem("flashLastId"); } catch {}
    if (lastSeen === flashId) return;

    const t1 = requestAnimationFrame(() => {
      try { sessionStorage.setItem("flashLastId", flashId); } catch {}
      setActiveId(flashId);
      setVisible(true);
    });
    const t2 = setTimeout(() => setVisible(false), 2800);
    const t3 = setTimeout(() => setActiveId(null), 3100);
    return () => {
      cancelAnimationFrame(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [flashId]);

  if (!flash || activeId !== flash.id) return null;

  const c = COLORS[flash.type] ?? COLORS.success;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        top: 20,
        right: 20,
        background: c.bg,
        color: "white",
        padding: "10px 16px 10px 14px",
        borderRadius: 10,
        fontSize: 13,
        fontWeight: 500,
        boxShadow: "0 6px 20px rgba(0,0,0,0.18)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        gap: 10,
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(-8px)",
        transition: "opacity 0.25s ease, transform 0.25s ease",
        pointerEvents: "none",
        maxWidth: 360,
      }}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 20,
          height: 20,
          borderRadius: "50%",
          background: "rgba(255,255,255,0.22)",
          fontSize: 12,
          fontWeight: 700,
          flexShrink: 0,
        }}
      >
        {c.icon}
      </span>
      <span>{flash.message}</span>
    </div>
  );
}
