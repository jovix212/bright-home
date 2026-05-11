export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="px-10 pt-10 pb-6">
      {/* Constrained to same width as page content so button aligns with list edges */}
      <div className="max-w-5xl mx-auto flex items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[var(--foreground)] tracking-[-0.02em] leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm text-[var(--muted)] mt-1.5">{subtitle}</p>
          )}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
