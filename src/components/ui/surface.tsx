import type { HTMLAttributes } from "react";

type SurfaceProps = HTMLAttributes<HTMLDivElement> & {
  interactive?: boolean;
};

export function Surface({
  className = "",
  interactive = false,
  ...props
}: SurfaceProps) {
  return (
    <div
      className={`ui-surface ${interactive ? "ui-surface-interactive" : ""} ${className}`.trim()}
      {...props}
    />
  );
}
