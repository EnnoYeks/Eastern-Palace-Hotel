import type { ReactNode } from "react";

type PlaceholderPanelProps = {
  label: string;
  title: string;
  children: ReactNode;
};

export function PlaceholderPanel({
  label,
  title,
  children,
}: PlaceholderPanelProps) {
  return (
    <section className="border-t border-[var(--line)] py-9 sm:py-11">
      <p className="eyebrow mb-3">{label}</p>
      <h2 className="text-2xl font-light leading-snug sm:text-3xl">{title}</h2>
      <div className="mt-4 max-w-3xl text-sm leading-7 text-[var(--muted)] sm:text-base">
        {children}
      </div>
    </section>
  );
}
