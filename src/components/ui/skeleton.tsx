import type { HTMLAttributes } from "react";

type SkeletonProps = HTMLAttributes<HTMLDivElement> & {
  lines?: number;
};

export function Skeleton({
  lines = 1,
  className = "",
  ...props
}: SkeletonProps) {
  const count = Math.max(1, Math.min(6, Math.floor(lines)));

  return (
    <div
      aria-hidden="true"
      className={`ui-skeleton-group ${className}`.trim()}
      {...props}
    >
      {Array.from({ length: count }, (_, index) => (
        <span
          className="ui-skeleton"
          key={index}
          style={{ width: index === count - 1 && count > 1 ? "68%" : "100%" }}
        />
      ))}
    </div>
  );
}
