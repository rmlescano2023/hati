import type { ReactNode } from 'react';

type Props = {
  className?: string;
};

/**
 * Line icons for the tab bars, the New Session button, the rename pencils and
 * the account menu's Profile item, the direction arrows on Collection, the
 * remove control in Profile, the clear button inside the Expenses form's boxes,
 * the "?" button, the Tutorials item, the New menu's rows and the dev tools' launcher.
 * Stroked in currentColor, so each one takes the colour of the text beside it,
 * including a tab's active colour. Decorative: the label next to them, or the
 * button's own aria-label, carries the name.
 */
function Icon({ className, children }: Props & { children: ReactNode }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      {children}
    </svg>
  );
}

export function HomeIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1Z" />
    </Icon>
  );
}

export function HistoryIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </Icon>
  );
}

/** A receipt with a tick: money that has been collected. */
export function CollectionIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21Z" />
      <path d="m9 11.5 2 2 4-4" />
    </Icon>
  );
}

/** Two people: a session, everything a group spent together. */
export function SessionIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="9" cy="8" r="3.25" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M15.5 4.9a3.25 3.25 0 0 1 0 6.2" />
      <path d="M17 13.7a5.5 5.5 0 0 1 3.5 5.3" />
    </Icon>
  );
}

export function ProfileIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </Icon>
  );
}

export function FriendsIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.5 19.5a5.5 5.5 0 0 1 11 0" />
      <path d="M15.5 5.7a3 3 0 0 1 0 5.6" />
      <path d="M17 14.4a5.5 5.5 0 0 1 3.5 5.1" />
    </Icon>
  );
}

export function ExpensesIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v2.5" />
      <rect x="4" y="7.5" width="16" height="11.5" rx="2" />
      <path d="M16 13.25h.01" />
    </Icon>
  );
}

export function BreakdownIcon(props: Props) {
  return (
    <Icon {...props}>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 10h16M4 15h16M10 4v16" />
    </Icon>
  );
}

export function SummaryIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M5 20V14M12 20V9M19 20V4" />
    </Icon>
  );
}

export function PlusIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  );
}

export function HelpIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.25a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6" />
      <path d="M12 17h.01" />
    </Icon>
  );
}

export function TutorialsIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 6.5C10.5 5.3 8.5 4.75 4 5v13c4.5-.25 6.5.3 8 1.5 1.5-1.2 3.5-1.75 8-1.5V5c-4.5-.25-6.5.3-8 1.5z" />
      <path d="M12 6.5v13" />
    </Icon>
  );
}

export function BellIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z" />
      <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
    </Icon>
  );
}

export function PencilIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M4 20h4L19 9a2.83 2.83 0 0 0-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </Icon>
  );
}

export function ArrowDownIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 5v14" />
      <path d="m6 13 6 6 6-6" />
    </Icon>
  );
}

export function ArrowUpIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 19V5" />
      <path d="m6 11 6-6 6 6" />
    </Icon>
  );
}

export function CloseIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  );
}

/**
 * A counter-clockwise arrow, the usual reset symbol, which empties the box it
 * sits in. Its shape is nothing like CloseIcon or the plain × of an order
 * line's Remove button on purpose, so a clear is never mistaken for a remove.
 */
export function ClearIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5" />
      <path d="M4 4v4.5h4.5" />
    </Icon>
  );
}

/** Angle brackets and a slash, "</>": the dev tools' launcher. */
export function DevToolsIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="m8 7-5 5 5 5" />
      <path d="m16 7 5 5-5 5" />
      <path d="m14 4-4 16" />
    </Icon>
  );
}
