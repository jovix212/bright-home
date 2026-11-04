export function PageHeader({
  title,
  subtitle,
  actions,
  wide = false,
  narrow = false,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  wide?: boolean;
  narrow?: boolean;
}) {
  return (
    <div className={`ops-page-header ${narrow && !wide ? "max-w-3xl" : "max-w-7xl"} mx-auto w-full min-w-0 pt-8 pb-6`}>
      <div className="flex flex-wrap items-end justify-between gap-4 min-w-0">
        <div className="min-w-0 flex-1 basis-48">
          <h1 className="text-[28px] font-semibold text-[var(--foreground)] tracking-[-0.02em] leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm text-[var(--muted)] mt-1.5">{subtitle}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">{actions}</div>}
      </div>
    </div>
  );
}
