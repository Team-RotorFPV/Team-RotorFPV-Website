import React, { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useRunway } from './useRunway';
import { layoutFor, fitFactor, slotBox } from './runwayLayout';
import './DroneRunway.css';

// three/drei only download when the 3D queue is actually going to render.
const RunwayScene = lazy(() => import('./RunwayScene'));

// Accent per drone, in order. Tuned for the navy site background.
const ACCENTS = ['#38bdf8', '#64ffda', '#f5a524', '#ff7a59', '#a78bfa', '#f472b6'];
const accentFor = (i) => ACCENTS[i % ACCENTS.length];

// Shrink a single-line text element until it fits `available` px wide. Starts
// from its CSS size each time, so it grows back when there's room again.
function fitWidth(el, available) {
  if (!el || available <= 0) return;
  el.style.fontSize = '';
  const width = el.scrollWidth;
  if (width <= available) return;
  const size = parseFloat(window.getComputedStyle(el).fontSize);
  el.style.fontSize = `${Math.floor((size * available) / width)}px`;
}

const hasWebGL = () => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
};

/**
 * Scroll-driven drone runway: the current drone sits large in front while the
 * rest of the fleet queues behind it, receding back-left. Scrolling, dragging
 * sideways, the arrow keys or the index on the right move the queue forward.
 *
 * Desktop renders the real 3D models; phones and browsers without WebGL get
 * each drone's photo, moving through the same queue.
 */
export default function DroneRunway({ drones, isMobile, onExplore, paused }) {
  const count = drones.length;
  const last = count - 1;
  const use3D = useMemo(() => !isMobile && hasWebGL(), [isMobile]);

  const [ready, setReady] = useState(() => new Set());
  const [failed, setFailed] = useState(() => new Set());
  const [inView, setInView] = useState(true);

  const pausedRef = useRef(paused);
  useEffect(() => { pausedRef.current = paused; }, [paused]);

  const shotRefs = useRef([]);
  const aspects = useRef([]);
  const pointerRef = useRef({ x: 0, y: 0 });
  const pickRef = useRef(null);
  const frameRef = useRef(null);
  const tapRef = useRef(null);

  const { trackRef, pageRef, stageRef, posRef, active, goTo } = useRunway(count, {
    onFrame: (pos, force) => frameRef.current?.(pos, force),
    onTap: (x, y) => tapRef.current?.(x, y),
    blockedRef: pausedRef,
  });

  // Photo layer: positions every drone that is showing its photo rather than
  // its model (all of them without 3D; otherwise only while a model loads or
  // if it failed).
  const showsPhoto = useCallback(
    (i) => !use3D || failed.has(i) || !ready.has(i),
    [use3D, failed, ready],
  );
  const placePhotos = useCallback((pos) => {
    const stage = stageRef.current;
    if (!stage) return;
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const layout = layoutFor(w, h);
    const maxAspect = Math.max(1, ...aspects.current.filter(Boolean));
    const fit = fitFactor(layout, w, h, maxAspect);
    shotRefs.current.forEach((el, i) => {
      if (!el) return;
      if (!showsPhoto(i)) {
        el.style.visibility = 'hidden';
        el.style.opacity = '0';
        return;
      }
      const box = slotBox(i - pos, layout, w, h, fit, aspects.current[i] || 4 / 3);
      // A photo standing in for a model that's still loading stays dimmer.
      const loading = use3D && !failed.has(i);
      const opacity = box.opacity * (loading ? 0.45 : 1);
      el.style.width = `${box.width.toFixed(1)}px`;
      el.style.height = `${box.height.toFixed(1)}px`;
      el.style.transform = `translate3d(${box.left.toFixed(1)}px, ${box.top.toFixed(1)}px, 0)`;
      el.style.filter = box.blur < 0.2 ? 'none' : `blur(${box.blur.toFixed(1)}px)`;
      el.style.opacity = opacity.toFixed(3);
      el.style.visibility = opacity <= 0 ? 'hidden' : 'visible';
      el.style.zIndex = String(box.z);
    });
  }, [stageRef, showsPhoto, use3D, failed]);

  // Once every model is in, hide the photos and stop positioning them.
  const anyPhoto = drones.some((_, i) => showsPhoto(i));
  useEffect(() => {
    placePhotos(posRef.current);
    frameRef.current = anyPhoto ? placePhotos : null;
  }, [placePhotos, posRef, anyPhoto]);

  // Clicking the current drone opens the full 3D viewer; clicking a queued one
  // brings it forward.
  useEffect(() => {
    tapRef.current = (x, y) => {
      let index = null;
      if (use3D) index = pickRef.current?.(x, y) ?? null;
      if (index === null) {
        const hit = document.elementsFromPoint(x, y).find((el) => el.classList.contains('dr-shot'));
        if (hit && hit.style.visibility !== 'hidden') index = Number(hit.dataset.i);
      }
      if (index === null || Number.isNaN(index)) return;
      if (index === active) onExplore(drones[index]);
      else goTo(index);
    };
  }, [use3D, active, drones, goTo, onExplore]);

  // Stop rendering while the runway is scrolled away or the viewer is open.
  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    io.observe(track);
    return () => io.disconnect();
  }, [trackRef]);

  const onPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerRef.current.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
  };
  const onPointerLeave = () => { pointerRef.current.x = 0; pointerRef.current.y = 0; };

  const markReady = useCallback((i) => setReady((s) => (s.has(i) ? s : new Set(s).add(i))), []);
  const markFailed = useCallback((i) => setFailed((s) => (s.has(i) ? s : new Set(s).add(i))), []);

  const drone = drones[Math.min(active, last)];
  const accent = accentFor(active);
  const accents = useMemo(() => drones.map((_, i) => accentFor(i)), [drones]);
  const loadingModel = use3D && !ready.has(active) && !failed.has(active);

  // Long names ("SWAAYATT") must fit both the copy column and the stage.
  const copyRef = useRef(null);
  const nameRef = useRef(null);
  const ghostRef = useRef(null);
  const fitNames = useCallback(() => {
    const copy = copyRef.current;
    if (copy) {
      const cs = window.getComputedStyle(copy);
      fitWidth(nameRef.current, copy.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 16);
    }
    const stage = stageRef.current;
    if (stage) fitWidth(ghostRef.current, stage.clientWidth * 0.94);
  }, [stageRef]);
  useLayoutEffect(fitNames, [fitNames, active, drone.name]);
  useEffect(() => {
    const ro = new ResizeObserver(fitNames);
    if (copyRef.current) ro.observe(copyRef.current);
    if (stageRef.current) ro.observe(stageRef.current);
    document.fonts?.addEventListener('loadingdone', fitNames);
    return () => {
      ro.disconnect();
      document.fonts?.removeEventListener('loadingdone', fitNames);
    };
  }, [fitNames, stageRef]);

  return (
    <div className="dr-track" ref={trackRef} style={{ '--dr-count': count }}>
      <div
        className="dr-page"
        ref={pageRef}
        style={{ '--look-accent': accent }}
      >
        <div className="dr-main">
          <section className="dr-copy" ref={copyRef} aria-live="polite" aria-atomic="true">
            <h1 className="dr-title" key={`title-${active}`}>
              <span className="dr-name" ref={nameRef}>{drone.name}</span>
            </h1>

            {drone.longDescription && (
              <p className="dr-blurb" key={`blurb-${active}`}>{drone.longDescription}</p>
            )}

            <div className="dr-actions">
              <button type="button" className="dr-explore" onClick={() => onExplore(drone)}>
                {isMobile ? 'Look inside' : 'Explore in 3D'}
                <span className="dr-explore-arrow" aria-hidden="true">
                  <ArrowUpRight size={18} strokeWidth={2.25} />
                </span>
              </button>
              {isMobile && count > 1 && (
                <button type="button" className="dr-next m-glass" onClick={() => goTo((active + 1) % count)}>
                  Next: {drones[(active + 1) % count].name}
                </button>
              )}
            </div>

          </section>

          <div
            className="dr-stage"
            ref={stageRef}
            role="group"
            aria-label="Team drones. Scroll, drag sideways or use the arrow keys to change drone. Click the front drone to explore it."
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
          >
            <div className="dr-glow" aria-hidden="true" />
            <span className="dr-ghost" ref={ghostRef} aria-hidden="true">{drone.name}</span>
            <div className="dr-floor" aria-hidden="true" />

            {drones.map((d, i) => (
              <div
                key={d.id}
                className="dr-shot"
                data-i={i}
                aria-hidden="true"
                ref={(el) => { shotRefs.current[i] = el; }}
              >
                {d.image && (
                  <img
                    src={d.image}
                    alt=""
                    draggable={false}
                    decoding="async"
                    onLoad={(e) => {
                      const { naturalWidth: nw, naturalHeight: nh } = e.currentTarget;
                      if (nw && nh) aspects.current[i] = Math.min(1.6, Math.max(0.7, nw / nh));
                      placePhotos(posRef.current);
                    }}
                  />
                )}
              </div>
            ))}

            {use3D && (
              <Suspense fallback={null}>
                <RunwayScene
                  drones={drones}
                  accents={accents}
                  posRef={posRef}
                  pointerRef={pointerRef}
                  pickRef={pickRef}
                  active={inView && !paused}
                  onReady={markReady}
                  onFail={markFailed}
                />
              </Suspense>
            )}

            {loadingModel && (
              <p className="dr-loading" role="status">
                <span className="dr-loading-ring" aria-hidden="true" />
                Loading {drone.name} in 3D…
              </p>
            )}

          </div>

        </div>
      </div>
    </div>
  );
}
