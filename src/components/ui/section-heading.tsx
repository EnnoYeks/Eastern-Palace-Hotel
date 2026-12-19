import type { HTMLAttributes, ReactNode } from "react";

type SectionHeadingProps = HTMLAttributes<HTMLDivElement> & {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
};

export function SectionHeading({
  eyebrow,
  title,
  description,
  className = "",
  ...props
}: SectionHeadingProps) {
  return (
    <div className={`ui-section-heading ${className}`.trim()} {...props}>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h2>{title}</h2>
      {description ? (
        <div className="ui-section-description">{description}</div>
      ) : null}
    </div>
  );
}
