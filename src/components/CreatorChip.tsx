import { signInName } from "@/lib/teacher-code";

export interface CreatorBadge {
  id: string;
  email: string;
  name: string;
  active: boolean;
}

function firstWord(name: string): string {
  return name.split(/\s+/)[0] || name;
}

const COLORS = [
  { bg: "var(--brand-soft, #e8f8f4)", fg: "var(--brand-dark, #1a8a75)" },
  { bg: "#fff1e6", fg: "#9a4d00" },
  { bg: "#e6f6ee", fg: "#0f6c3d" },
  { bg: "#fde9f0", fg: "#8a1d4d" },
  { bg: "#eef2ff", fg: "#3730a3" },
  { bg: "#f0fdf4", fg: "#166534" },
];

function colorFor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
}

export function CreatorChip({
  user,
  prefix = "by",
  size = "sm",
}: {
  user: CreatorBadge | undefined;
  prefix?: string;
  size?: "sm" | "md";
}) {
  if (!user) return <span className="text-[var(--muted-soft)] text-xs">—</span>;

  const label = firstWord(user.name);
  const initial = label.charAt(0).toUpperCase();
  const c = colorFor(user.id);
  const dotSize = size === "md" ? 22 : 18;
  const dotFontSize = size === "md" ? 12 : 11;

  return (
    <span
      title={`${user.name} (${signInName(user.email)})`}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        fontSize: size === "md" ? 12 : 11,
        color: "var(--muted)",
        whiteSpace: "nowrap",
      }}
    >
      <span
        style={{
          width: dotSize,
          height: dotSize,
          background: c.bg,
          color: c.fg,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 700,
          fontSize: dotFontSize,
          lineHeight: 1,
          flexShrink: 0,
        }}
      >
        {initial}
      </span>
      <span>
        {prefix} <span style={{ fontWeight: 500, color: "var(--foreground)" }}>{label}</span>
      </span>
    </span>
  );
}
