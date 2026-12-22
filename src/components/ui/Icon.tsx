import sprite from "../../assets/ui-icons.svg?raw";

/**
 * The shared UI icon set (apps/ui/ui-icons.svg): one sprite, 24 px grid,
 * 1.75 px stroke, currentColor. A control sets the colour once; only the
 * active control takes the product accent.
 *
 * The sprite is inlined once by <UiIconSprite /> so `<use href="#i-*">`
 * resolves locally — no extra request, no path assumptions.
 */
export type IconName =
  | "plus"
  | "table"
  | "link"
  | "play"
  | "terminal"
  | "download"
  | "file-text"
  | "clock"
  | "sparkles"
  | "sliders"
  | "x"
  | "chevron-right"
  | "alert"
  | "check";

interface IconProps {
  name: IconName;
  /** 16 in dense rows and compact toolbars, 20 in buttons. */
  size?: number;
  className?: string;
  /** Accessible label; omit when the control already has a visible text label. */
  title?: string;
}

export function Icon({ name, size = 16, className = "", title }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className}`}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <use href={`#i-${name}`} />
    </svg>
  );
}

/** Mounted once (App root) so every <use> reference resolves. */
export function UiIconSprite() {
  return <div hidden aria-hidden="true" dangerouslySetInnerHTML={{ __html: sprite }} />;
}

/** Progress indicator at the icon stroke weight (2 px ring, no third-party glyph). */
export function Spinner({ size = 16, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={`inline-block shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
