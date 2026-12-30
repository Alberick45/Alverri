export type IconProps = { className?: string };

const base = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function TodayIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.5M12 19v2.5M4.5 12H2M22 12h-2.5M5.1 5.1l1.8 1.8M17.1 17.1l1.8 1.8M18.9 5.1l-1.8 1.8M6.9 17.1 5.1 18.9" />
    </svg>
  );
}

export function ReminderIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5Z" />
      <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
    </svg>
  );
}

export function TreeIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <circle cx="6" cy="6" r="2" />
      <circle cx="18" cy="7" r="2" />
      <circle cx="12" cy="18" r="2" />
      <path d="M7.7 7.2l2.8 7.2M16.4 8.6l-2.9 5.8M8 6.2l8 .6" />
    </svg>
  );
}

export function StudyIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M4.5 6.5c0-1.1.9-2 2-2H19v13H7a2.5 2.5 0 0 0-2.5 2.5v-13.5Z" />
      <path d="M4.5 17.5A2.5 2.5 0 0 1 7 15h12" />
    </svg>
  );
}

export function BrainIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M9 4.5a2.5 2.5 0 0 0-4.3 1.7c0 .4.1.8.3 1.2A2.5 2.5 0 0 0 4 12c0 .8.4 1.6 1 2.1A2.5 2.5 0 0 0 7.5 18H9" />
      <path d="M15 4.5a2.5 2.5 0 0 1 4.3 1.7c0 .4-.1.8-.3 1.2A2.5 2.5 0 0 1 20 12c0 .8-.4 1.6-1 2.1a2.5 2.5 0 0 1-2.5 3.9H15" />
      <path d="M9 4.5v13.5M15 4.5v13.5M9 9h2M13 9h2M9 13h2M13 13h2" />
    </svg>
  );
}

export function LibraryIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H20v14H5.5A2.5 2.5 0 0 1 3 15.5z" />
      <path d="M7 4v14M10.5 8.5h5M10.5 12h4" />
    </svg>
  );
}

export function ImportIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M12 3v12" />
      <path d="m7 11 5 5 5-5" />
      <path d="M5 19h14" />
    </svg>
  );
}

export function ResearchIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <circle cx="11" cy="11" r="6" />
      <path d="m20 20-4.5-4.5" />
    </svg>
  );
}

export function BackupIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <path d="M12 4v10m0 0-4-4m4 4 4-4M5 18h14" />
    </svg>
  );
}

export function HelpIcon({ className }: IconProps) {
  return (
    <svg {...base} className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01" />
    </svg>
  );
}
