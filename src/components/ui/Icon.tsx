import type { ReactNode, SVGAttributes } from 'react';

export type IconName =
  | 'home' | 'plus' | 'camera' | 'image' | 'list' | 'scale' | 'settings' | 'edit' | 'trash'
  | 'check' | 'x' | 'chevron-left' | 'chevron-right' | 'bell' | 'sparkles' | 'info' | 'warning'
  | 'download' | 'upload' | 'refresh';

const PATHS: Record<IconName, ReactNode> = {
  home: <path d="M3.5 11 12 3.5l8.5 7.5M5.5 9.5V20h5v-6h3v6h5V9.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  camera: (<><path d="M4 8h3l1.8-2.5h6.4L17 8h3v11H4z" /><circle cx="12" cy="13.5" r="3.5" /></>),
  image: (<><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><circle cx="9" cy="10" r="1.6" /><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5" /></>),
  list: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  scale: (<><rect x="3.5" y="4" width="17" height="16" rx="4" /><path d="M8 10.5a4.5 4.5 0 0 1 8 0M12 10.5l1.8-2" /></>),
  settings: (<><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.5" /><circle cx="8" cy="17" r="2.5" /></>),
  edit: <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17zM14.5 7.5l3 3" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.5h10L18 7M9 7V4.5h6V7" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <path d="m6 6 12 12M18 6 6 18" />,
  'chevron-left': <path d="m14.5 5-7 7 7 7" />,
  'chevron-right': <path d="m9.5 5 7 7-7 7" />,
  bell: <path d="M6 17v-6a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4" />,
  sparkles: <path d="m11 3 1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />,
  info: (<><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.8h.01" /></>),
  warning: <path d="M12 3.5 21.5 20h-19zM12 10v4.5M12 17.4h.01" />,
  download: <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />,
  upload: <path d="M12 16V5M7 9.5l5-5 5 5M5 20h14" />,
  refresh: <path d="M20 11a8 8 0 0 0-14.3-4.2L4 9M4 4v5h5M4 13a8 8 0 0 0 14.3 4.2L20 15M20 20v-5h-5" />,
};

export interface IconProps extends Omit<SVGAttributes<SVGSVGElement>, 'name'> {
  name: IconName;
  /** px size (default 24). */
  size?: number;
  /** Accessible name. If omitted the icon is decorative (aria-hidden). */
  label?: string;
}

/** Stroke icon set, 24x24 grid, uses currentColor. */
export function Icon({ name, size = 24, label, className, ...rest }: IconProps) {
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}
