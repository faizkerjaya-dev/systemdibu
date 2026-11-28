import Link from 'next/link';

export function PageHeader({ title, subtitle, crumbs = [], actions }: {
  title: string;
  subtitle?: string;
  crumbs?: Array<{ label: string; href?: string }>;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        {crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-1 text-xs text-quiet">
            {crumbs.map((c, i) => (
              <span key={i}>
                {c.href ? <Link href={c.href} className="hover:underline">{c.label}</Link> : c.label}
                {i < crumbs.length - 1 && ' / '}
              </span>
            ))}
          </nav>
        )}
        <h1 className="font-display text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-quiet">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-14 text-center">
      <p className="font-semibold">{title}</p>
      {body && <p className="max-w-md text-sm text-quiet">{body}</p>}
      {action}
    </div>
  );
}
