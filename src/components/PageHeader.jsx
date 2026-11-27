export default function PageHeader({ title, subtitle, badge, children }) {
  return (
    <header className="flex items-center justify-between gap-4 pb-5">
      <div className="flex items-center gap-4">
        <div>
          <h1 className="text-[26px] font-bold leading-tight tracking-tight">{title}</h1>
          {subtitle && <p className="mt-0.5 text-muted">{subtitle}</p>}
        </div>
        {badge}
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </header>
  );
}
