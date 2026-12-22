import Link from "next/link";
import type { ReactNode } from "react";

type MediaCardProps = {
  image: string;
  imageAlt: string;
  meta: string;
  title: string;
  description: string;
  href: string;
  actionLabel: string;
  icon?: ReactNode;
  className?: string;
  aspectClass?: string;
};

export function MediaCard({
  image,
  imageAlt,
  meta,
  title,
  description,
  href,
  actionLabel,
  icon,
  className = "",
  aspectClass = "aspect-[4/3]",
}: MediaCardProps) {
  return (
    <Link
      href={href}
      className={`card-motion group flex h-full flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] hover:border-[var(--accent)]/45 ${className}`.trim()}
    >
      <div
        className={`relative w-full overflow-hidden bg-[linear-gradient(145deg,#20292b,#141a1c)] ${aspectClass}`}
      >
        <img
          src={image}
          alt={imageAlt}
          referrerPolicy="no-referrer"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101416]/60 via-transparent to-transparent"
        />
        {icon ? (
          <div className="absolute bottom-3 left-3 grid size-9 place-items-center rounded-lg border border-white/15 bg-[#101416]/65 text-[var(--accent-strong)] backdrop-blur-md">
            {icon}
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-6">
        <p className="text-xs tracking-wide text-[var(--muted)]">{meta}</p>
        <h3 className="font-display mt-2 text-2xl font-medium leading-tight text-[var(--foreground)] sm:text-[1.65rem]">
          {title}
        </h3>
        <p className="mt-2.5 flex-1 text-sm leading-relaxed text-[var(--muted)]">
          {description}
        </p>
        <div className="mt-5 flex items-center justify-between border-t border-[var(--line)] pt-4 text-xs font-semibold tracking-[0.1em] text-[var(--accent)] uppercase transition-colors group-hover:text-[var(--accent-strong)]">
          <span className="whitespace-nowrap">{actionLabel}</span>
          <span
            aria-hidden="true"
            className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
          >
            →
          </span>
        </div>
      </div>
    </Link>
  );
}

type InfoCardProps = {
  meta?: string;
  title: string;
  children: ReactNode;
  icon?: ReactNode;
  thumbnail?: string;
  thumbnailAlt?: string;
  href?: string;
  actionLabel?: string;
  className?: string;
};

export function InfoCard({
  meta,
  title,
  children,
  icon,
  thumbnail,
  thumbnailAlt = "",
  href,
  actionLabel,
  className = "",
}: InfoCardProps) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          {meta ? (
            <p className="text-xs tracking-wide text-[var(--accent)]">{meta}</p>
          ) : null}
          <h3 className="font-display mt-1.5 text-2xl font-medium leading-tight text-[var(--foreground)]">
            {title}
          </h3>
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

      <div className="mt-3 flex-1 text-sm leading-relaxed text-[var(--muted)]">
        {children}
      </div>

      {href && actionLabel ? (
        <div className="mt-5 flex items-center justify-between border-t border-[var(--line)] pt-4 text-xs font-semibold tracking-[0.1em] text-[var(--accent)] uppercase transition-colors group-hover:text-[var(--accent-strong)]">
          <span className="whitespace-nowrap">{actionLabel}</span>
          <span
            aria-hidden="true"
            className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
          >
            →
          </span>
        </div>
      ) : null}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={`card-motion group flex h-full flex-col rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 hover:border-[var(--accent)]/45 ${className}`.trim()}
      >
        {body}
      </Link>
    );
  }

  return (
    <article
      className={`flex h-full flex-col rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 ${className}`.trim()}
    >
      {body}
    </article>
  );
}
