import { useEffect, useRef, useState, useCallback } from 'react';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// How long scrolling must pause before the runway snaps to the nearest drone.
const SNAP_DELAY_MS = 160;
// Exponential easing rate toward the scroll target, per millisecond.
const EASE_RATE = 0.009;

/**
 * Scroll-driven runway position.
 *
 * The page is a tall track with a sticky, viewport-high stage inside it.
 * Scrolling through the track moves a fractional position from 0 to count-1
 * (one drone per step). The position eases toward the scroll target every
 * frame, snaps to the nearest drone when scrolling stops, and can also be
 * driven by dragging the stage sideways or the arrow keys.
 *
 * `posRef.current` holds the eased position (read it every frame);
 * `active` is the nearest whole index (React state, for the copy/UI).
 *
 * Options (all read through refs, so they may change between renders):
 *   onFrame(pos, force)  called whenever the eased position changes
 *   onTap(x, y)          called on a click/tap that wasn't a drag
 *   blockedRef           while `.current` is true, keys are ignored
 */
export function useRunway(count, { onFrame, onTap, blockedRef } = {}) {
  const trackRef = useRef(null);
  const pageRef = useRef(null);
  const stageRef = useRef(null);
  const posRef = useRef(0);
  const goToRef = useRef(() => {});
  const [active, setActive] = useState(0);

  const onFrameRef = useRef(onFrame);
  const onTapRef = useRef(onTap);
  useEffect(() => {
    onFrameRef.current = onFrame;
    onTapRef.current = onTap;
  });

  useEffect(() => {
    const track = trackRef.current;
    const page = pageRef.current;
    const stage = stageRef.current;
    if (!count || !track || !page || !stage) return undefined;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const last = count - 1;
    const ac = new AbortController();
    const opts = { signal: ac.signal };
    const passive = { signal: ac.signal, passive: true };

    let pos = 0;
    let target = 0;
    let lastTime = 0;
    let force = true;
    let shownIndex = -1;
    let raf = 0;

    const geometry = () => ({
      top: track.getBoundingClientRect().top + window.scrollY,
      range: Math.max(1, track.offsetHeight - page.offsetHeight),
    });
    const indexAt = (scrollY) => {
      if (last === 0) return 0;
      const { top, range } = geometry();
      return clamp((scrollY - top) / range, 0, 1) * last;
    };
    const scrollFor = (index) => {
      const { top, range } = geometry();
      return last === 0 ? top : top + (clamp(index, 0, last) / last) * range;
    };
    const goTo = (index) => {
      window.scrollTo({ top: scrollFor(index), behavior: reduceMotion ? 'auto' : 'smooth' });
    };
    goToRef.current = goTo;

    const frame = (now) => {
      const dt = Math.min(50, now - lastTime) || 16;
      lastTime = now;
      const prev = pos;
      pos = reduceMotion ? target : pos + (target - pos) * (1 - Math.exp(-dt * EASE_RATE));
      if (Math.abs(target - pos) < 4e-4) pos = target;
      posRef.current = pos;
      if (pos !== prev || force) {
        onFrameRef.current?.(pos, force);
        force = false;
        const index = clamp(Math.round(pos), 0, last);
        if (index !== shownIndex) {
          shownIndex = index;
          setActive(index);
        }
      }
      raf = requestAnimationFrame(frame);
    };

    // Snap to the nearest drone once scrolling settles, favouring the
    // direction of travel so a small nudge is enough to move on.
    let snapTimer = 0;
    let touching = false;
    let dragging = false;
    let lastScrollY = window.scrollY;
    let direction = 0;
    const snap = () => {
      if (dragging || touching || last === 0) return;
      const { top, range } = geometry();
      const y = window.scrollY;
      if (y <= top + 1 || y >= top + range - 1) return;
      const at = indexAt(y);
      const base = Math.floor(at);
      const frac = at - base;
      const step = range / last;
      if (frac * step < 2 || (1 - frac) * step < 2) return;
      let to = Math.round(at);
      if (direction > 0) to = frac > 0.06 ? base + 1 : base;
      else if (direction < 0) to = frac < 0.94 ? base : base + 1;
      goTo(to);
    };
    const scheduleSnap = () => {
      window.clearTimeout(snapTimer);
      snapTimer = window.setTimeout(snap, SNAP_DELAY_MS);
    };

    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      if (y !== lastScrollY) direction = y > lastScrollY ? 1 : -1;
      lastScrollY = y;
      target = indexAt(y);
      scheduleSnap();
    }, passive);
    window.addEventListener('touchstart', () => {
      touching = true;
      window.clearTimeout(snapTimer);
    }, passive);
    const touchEnd = () => { touching = false; scheduleSnap(); };
    window.addEventListener('touchend', touchEnd, passive);
    window.addEventListener('touchcancel', touchEnd, passive);
    window.addEventListener('resize', () => { force = true; }, opts);

    // Sideways drag on the stage scrubs through the drones.
    let pressed = false;
    let axis = null;
    let startX = 0;
    let startY = 0;
    let startIndex = 0;
    const dragScale = () => Math.max(160, stage.clientWidth * 0.35);
    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('a, button')) return;
      pressed = true;
      axis = null;
      startX = e.clientX;
      startY = e.clientY;
      startIndex = indexAt(window.scrollY);
    }, opts);
    window.addEventListener('pointermove', (e) => {
      if (!pressed) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!axis && Math.max(Math.abs(dx), Math.abs(dy)) > 6) axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (axis === 'y') { pressed = false; return; }
      if (axis !== 'x' || last === 0) return;
      dragging = true;
      stage.classList.add('is-dragging');
      const next = clamp(startIndex - dx / dragScale(), 0, last);
      target = next;
      window.scrollTo({ top: scrollFor(next), behavior: 'auto' });
    }, opts);
    window.addEventListener('pointerup', (e) => {
      if (!pressed) return;
      pressed = false;
      stage.classList.remove('is-dragging');
      if (axis === 'x') {
        dragging = false;
        goTo(Math.round(indexAt(window.scrollY)));
        return;
      }
      if (stage.contains(e.target)) onTapRef.current?.(e.clientX, e.clientY);
    }, opts);
    window.addEventListener('pointercancel', () => {
      pressed = false;
      dragging = false;
      stage.classList.remove('is-dragging');
      scheduleSnap();
    }, opts);

    // Arrow keys step through the drones while the runway is on screen.
    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (blockedRef?.current) return;
      const step = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1
        : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0;
      if (!step) return;
      const el = e.target;
      if (el && el !== document.body && el !== document.documentElement && !page.contains(el)) return;
      if (el?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      const { top, range } = geometry();
      const y = window.scrollY;
      if (y < top - 2 || y > top + range + 2) return;
      const to = Math.round(indexAt(y)) + step;
      if (to < 0 || to > last) return;
      e.preventDefault();
      goTo(to);
    }, opts);

    target = pos = indexAt(window.scrollY);
    posRef.current = pos;
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(snapTimer);
      ac.abort();
      goToRef.current = () => {};
    };
  }, [count, blockedRef]);

  const goTo = useCallback((index) => goToRef.current(index), []);

  return { trackRef, pageRef, stageRef, posRef, active, goTo };
}
