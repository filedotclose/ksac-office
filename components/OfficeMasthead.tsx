import type { ReactNode } from "react";

export default function OfficeMasthead({
  label,
  title,
  children,
  className = "",
}: {
  label: string;
  title: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`office-masthead ${className}`}>
      <div className="office-facets" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="office-masthead-copy">
        <p className="office-eyebrow">{label}</p>
        <h1 className="office-masthead-title">{title}</h1>
        {children && <div className="mt-3 max-w-prose text-sm text-[#dce8dc] sm:text-base">{children}</div>}
      </div>
    </header>
  );
}
