import { useSyncExternalStore } from 'react';

/** The phone breakpoint, as every mobile style uses it (docs/mobile-breakpoints.md). */
const PHONE = '(max-width: 640px)';

const subscribe = (onChange: () => void) => {
  const list = window.matchMedia(PHONE);
  list.addEventListener('change', onChange);
  return () => list.removeEventListener('change', onChange);
};

const isPhone = () => window.matchMedia(PHONE).matches;

/** Whether the window is at phone width, kept current as it's resized. */
export function usePhoneWidth(): boolean {
  return useSyncExternalStore(subscribe, isPhone, () => false);
}
