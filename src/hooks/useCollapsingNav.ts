import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  KEY_SCROLL_MS,
  OWN_SCROLL_GAP_MS,
  scrollKeyCounts,
  trackScroll,
} from '../lib/navCollapse';
import { usePhoneWidth } from './usePhoneWidth';

/** Where a key press landed, which decides whether it scrolls the page (see scrollKeyCounts). */
function keyTarget(target: EventTarget | null): 'field' | 'control' | 'page' {
  if (!(target instanceof Element)) return 'page';
  if (target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) {
    return 'field';
  }
  if (target.closest('button, a[href], summary, [role="button"], [role="tab"], [role="menuitem"]')) {
    return 'control';
  }
  return 'page';
}

/**
 * Whether a phone bottom bar is collapsed into its round logo button, and the refs and the
 * expand action that bar needs (docs/specs/collapsible-nav.md).
 *
 * The bar collapses when the reader's own scroll goes down and expands at the top of the page or
 * when the logo is tapped. The state lives only here, so a reload, a new screen or a width change
 * starts expanded (BR-9, BR-10). `screenKey` names the screen the bar is for, and
 * `keepExpanded` holds it open while the tour points at it or New's menu is open above it.
 */
export function useCollapsingNav(
  screenKey: string,
  keepExpanded: boolean,
): {
  collapsed: boolean;
  barRef: RefObject<HTMLDivElement>;
  logoRef: RefObject<HTMLButtonElement>;
  expand: () => void;
} {
  const phone = usePhoneWidth();
  const [collapsed, setCollapsed] = useState(false);
  const [key, setKey] = useState(screenKey);
  const barRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLButtonElement>(null);
  // Set when the logo is activated, so focus follows the bar to the active tab.
  const focusTab = useRef(false);

  // A bar that appears for another screen starts expanded (BR-9, Q1).
  if (key !== screenKey) {
    setKey(screenKey);
    setCollapsed(false);
  }
  // Desktop never collapses, and the tour, a guide and New's menu keep the bar open (BR-1, BR-7,
  // BR-11). Done while rendering, so the commit that starts the tour already has the bar expanded.
  if (collapsed && (!phone || keepExpanded)) setCollapsed(false);

  useEffect(() => {
    if (!phone || keepExpanded) return;

    let track = { lastY: window.scrollY, down: 0 };
    let touching = false;
    let dragged = false;
    let pressing = false;
    let ownUntil = 0;

    // A touch drag is the reader's scroll, and so is the momentum after it. Touch events are used
    // rather than pointer events because iOS fires pointercancel as soon as a pan starts.
    const onTouchStart = () => {
      touching = true;
      dragged = false;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length > 0) return;
      touching = false;
      // A tap without a drag sets nothing, so a scroll the app makes after the tap (Add item,
      // opening a card) isn't counted as the reader's.
      if (dragged) ownUntil = performance.now() + OWN_SCROLL_GAP_MS;
    };
    // A mouse or pen pressing the scrollbar.
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') pressing = true;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') pressing = false;
    };
    const onWheel = () => {
      ownUntil = performance.now() + OWN_SCROLL_GAP_MS;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (scrollKeyCounts(e, keyTarget(e.target))) {
        ownUntil = Math.max(ownUntil, performance.now() + KEY_SCROLL_MS);
      }
    };
    const onScroll = () => {
      const t = performance.now();
      const own = touching || pressing || t <= ownUntil;
      if (own) {
        if (touching) dragged = true;
        // Momentum, wheel and key scrolls keep counting for as long as their steps keep coming.
        else ownUntil = Math.max(ownUntil, t + OWN_SCROLL_GAP_MS);
      }
      const next = trackScroll(track, window.scrollY, own);
      track = next.track;
      if (next.verdict === 'expand') setCollapsed(false);
      // A modal dialog over the page never lets the page behind it collapse the bar (BR-12), for
      // example the iPhone keyboard moving it.
      else if (next.verdict === 'collapse' && !document.querySelector('dialog[open]')) {
        setCollapsed(true);
      }
    };

    const passive = { passive: true } as const;
    window.addEventListener('touchstart', onTouchStart, passive);
    window.addEventListener('touchend', onTouchEnd, passive);
    window.addEventListener('touchcancel', onTouchEnd, passive);
    window.addEventListener('pointerdown', onPointerDown, passive);
    window.addEventListener('pointerup', onPointerUp, passive);
    window.addEventListener('pointercancel', onPointerUp, passive);
    window.addEventListener('wheel', onWheel, passive);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, passive);
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll);
    };
  }, [phone, keepExpanded]);

  // A control in a collapsed bar never holds focus (BR-13). The logo is visible from the first
  // frame of a collapse and the tabs are still visible while they fade, so both moves can focus.
  useEffect(() => {
    if (collapsed) {
      if (barRef.current?.contains(document.activeElement)) {
        logoRef.current?.focus({ preventScroll: true });
      }
    } else if (focusTab.current || document.activeElement === logoRef.current) {
      // Also covers the logo being focused when the page reaches the top or the window widens, so
      // focus never stays on a logo that is about to be hidden.
      focusTab.current = false;
      barRef.current
        ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
        ?.focus({ preventScroll: true });
    }
  }, [collapsed]);

  const expand = useCallback(() => {
    focusTab.current = true;
    setCollapsed(false);
  }, []);

  return { collapsed, barRef, logoRef, expand };
}
