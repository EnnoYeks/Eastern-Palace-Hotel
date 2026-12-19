import type { HTMLAttributes, ReactNode } from "react";

type StatusNoticeProps = HTMLAttributes<HTMLDivElement> & {
  title: string;
  children: ReactNode;
  tone?: "info" | "warning" | "success";
};

const tones = {
  info: "ui-notice-info",
  warning: "ui-notice-warning",
  success: "ui-notice-success",
} as const;

export function StatusNotice({
  title,
  children,
  tone = "info",
  className = "",
  ...props
}: StatusNoticeProps) {
  return (
    <aside
      className={`ui-notice ${tones[tone]} ${className}`.trim()}
      role={tone === "warning" ? "status" : "note"}
      {...props}
    >
      <p className="ui-notice-title">{title}</p>
      <div className="ui-notice-content">{children}</div>
    </aside>
  );
}
