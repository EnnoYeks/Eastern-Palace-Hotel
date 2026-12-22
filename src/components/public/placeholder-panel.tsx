import type { ReactNode } from "react";

type PlaceholderPanelProps = {
  label: string;
  title: string;
  icon?: ReactNode;
  thumbnail?: string;
  thumbnailAlt?: string;
  children: ReactNode;
};

export function PlaceholderPanel({
  label,
  title,
  icon,
  thumbnail,
  thumbnailAlt = "",
  children,
}: PlaceholderPanelProps) {
  return (
    <article className="flex h-full flex-col rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs tracking-wide text-[var(--accent)]">{label}</p>
          <h2 className="font-display mt-2 text-2xl font-medium leading-tight text-[var(--foreground)] sm:text-[1.75rem]">
            {title}
          </h2>
        </div>
        {thumbnail ? (
          <img
            src={thumbnail}
            alt={thumbnailAlt}
            referrerPolicy="no-referrer"
            className="size-12 shrink-0 rounded-lg border border-white/10 object-cover"
          />
        ) : icon ? (
          <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-[var(--accent)]/25 bg-[var(--accent)]/10 text-[var(--accent-strong)]">
            {icon}
          </div>
        ) : null}
      </div>
      <div className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
        {children}
      </div>
    </article>
  );
}
