import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { ORIGINAL_HOME } from '../../lib/homeContent';
import { gateShape, passDistance } from '../../lib/raceGate';
import Wins from './Wins';
import './GateHero.css';

// One photo per word, then the trophy; the photos themselves come from the
// admin. `gate` is where the gate to the next photo stands (0 to 1 across the
// screen), which way it is turned, and the colour of its light.
const SCENES = [
  { photo: 'build', word: 'Build', gate: { at: [0.74, 0.42], yaw: 0.5, light: '#38bdf8' } },
  { photo: 'fly', word: 'Fly', gate: { at: [0.23, 0.42], yaw: -0.45, roll: 0.08, light: '#4ade80' } },
  { photo: 'crash', word: 'Crash', gate: { at: [0.24, 0.36], yaw: -0.4, light: '#f43f5e' } },
  { photo: 'repeat', word: 'Repeat', gate: { at: [0.76, 0.34], yaw: 0.4, light: '#fbbf24' } },
  { photo: 'wins' },
];
const CRASH = 2;
const LAST = SCENES.length - 1;

const REST = 0.2; // share of each beat before the next gate appears
const FAR = 4.2; // how far away a gate starts, in gate widths
const SETTLE = 0.8; // length of the last beat, where the trophy photo moves into the wins
const CRASH_TILT = -0.2;

const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const lerp = (a, b, t) => a + (b - a) * t;
// Scrolling lands on whole pixels, so allow for a hair short of a scene.
const sceneAt = (p) => Math.min(LAST, Math.floor(p + 0.004));
const ease = (t) => t * t * (3 - 2 * t);
// The rail as nested bands, light in the middle so it looks round, then the LED strip.
const RAIL_BANDS = [[0, 1, '#8794a3'], [0.12, 0.9, '#b9c4cf'], [0.24, 0.78, '#dfe6ec'], [0.38, 0.62, '#fff'], [-0.06, 0.2, 'var(--light)'], [0.03, 0.11, '#fff']];
// The inside of the frame, darker away from the light.
const SIDE_SHADES = [70, 58, 47, 37, 28, 20];
// The light's glow, as many faint bands of growing width.
const GLOW_BANDS = Array.from({ length: 12 }, (_, i) => 0.2 + (i / 11) ** 1.6 * 2.6);

const path = (points) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

// Size and move a photo or clip so it covers `box`, keeping its focus point in
// the middle. Until it has loaded there is nothing to place.
function fit(el, [fx, fy], box) {
  const w = el.naturalWidth || el.videoWidth;
  const h = el.naturalHeight || el.videoHeight;
  if (!w) return;
  const s = Math.max(box.w / w, box.h / h);
  const x = clamp(box.x + box.w / 2 - fx * w * s, box.x + box.w - w * s, box.x);
  const y = clamp(box.y + box.h / 2 - fy * h * s, box.y + box.h - h * s, box.y);
  el.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
}

// A photo or clip that did not load. One set in the admin, such as a dead link,
// gives way to the original. An original is asked for once more, because a weak
// connection can drop it halfway.
function showOriginal({ currentTarget: el }, original) {
  if (!el.src.endsWith(original)) {
    el.src = original;
  } else if (!el.dataset.retried) {
    el.dataset.retried = 'true';
    setTimeout(() => { el.src = original; }, 2000);
  }
}

/**
 * Desktop home hero: a flight through the team's own photos. Each one has a race
 * gate standing in it that shows the next; scrolling flies through. The last
 * gate opens on the trophy photo, which then shrinks into its place beside the
 * list of wins, so the hero turns into that section without a cut.
 *
 * `p` is the position on the course: photo i fills the screen at p = i.
 *
 * `content` is from homeContent(). While `loading`, the photos stay hidden so an
 * original never flashes up before the photo set in the admin.
 */
const GateHero = ({ content, loading, heroRef, children }) => {
  const trackRef = useRef(null);
  const focusRef = useRef([]);
  const [word, setWord] = useState(0);
  const [flying, setFlying] = useState(false);

  useEffect(() => {
    focusRef.current = SCENES.map((scene) => content.photos[scene.photo].focus);
  }, [content]);

  useEffect(() => {
    const stage = heroRef.current;
    const track = trackRef.current;
    const layers = [...stage.querySelectorAll('.gate-scene')];
    const photos = layers.map((layer) => layer.querySelector('img'));
    const dive = stage.querySelector('video');
    const gate = stage.querySelector('.gate-frame');
    const [back, legs, sides, rail, glow] = gate.children;
    const ambient = stage.querySelector('.gate-ambient');
    const wins = stage.querySelector('.hwins');
    const slot = wins.querySelector('.hwins-photo');
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let p = null;
    let last = 0;
    let frame = 0;
    let crashedAt = 0;

    const target = () => clamp((window.scrollY - track.offsetTop) / (track.offsetHeight - window.innerHeight)) * (LAST + SETTLE);

    const draw = (now) => {
      const vw = stage.clientWidth;
      const vh = stage.clientHeight;
      const i = sceneAt(p);
      const u = Math.max(0, p - i);
      const scene = SCENES[i];
      const next = SCENES[i + 1];
      const focus = focusRef.current;

      // Leaning with the cursor gives the photos and the gate different depths.
      const sway = (depth) => ({ x: -pointer.x * depth, y: -pointer.y * depth });
      const near = sway(26);

      // How far along the approach to the next gate.
      const g = next ? (i === 0 ? u : clamp((u - REST) / (1 - REST))) : 0;
      const appear = i === 0 ? 1 : ease(clamp(g / 0.16)); // it comes out of the distance
      const aim = next ? ease(clamp(g * 1.15)) : 0;
      const at = next && {
        x: lerp(scene.gate.at[0] * vw + near.x, vw / 2, aim),
        y: lerp(scene.gate.at[1] * vh + near.y, vh / 2, aim),
      };

      layers.forEach((layer, n) => { layer.style.visibility = n === i || (n === i + 1 && appear > 0) ? 'visible' : 'hidden'; });

      // The photo you are in.
      const tilt = i === CRASH ? CRASH_TILT * (1 - ease(clamp(u / 0.6))) : 0;
      const zoom = 1.03 + 0.5 * g * g;
      const far = sway(10);
      const box = { w: vw * zoom, h: vh * zoom };
      box.x = clamp((next ? lerp(vw / 2, at.x, aim) - lerp(0.5, scene.gate.at[0], aim) * box.w : (vw - box.w) / 2) + far.x, vw - box.w, 0);
      box.y = clamp((next ? lerp(vh / 2, at.y, aim) - lerp(0.5, scene.gate.at[1], aim) * box.h : (vh - box.h) / 2) + far.y, vh - box.h, 0);
      layers[i].style.zIndex = 1;
      layers[i].style.clipPath = 'none';
      // Tilted, it also has to be larger to still cover the corners.
      const cover = Math.cos(tilt) + Math.abs(Math.sin(tilt)) * Math.max(vw / vh, vh / vw);
      layers[i].style.transform = tilt ? `rotate(${tilt}rad) scale(${cover})` : 'none';

      // The gate, and the next photo through it.
      gate.style.opacity = next ? clamp(appear * 3) : 0;
      if (next) {
        const focal = vh * 1.2;
        const distance = FAR * (passDistance(vw, vh, focal) / FAR) ** (g ** 1.35);
        const straighten = 1 - ease(clamp(g / 0.85));
        const shape = gateShape({
          ...at, distance: distance / Math.max(appear, 0.01), focal, yaw: scene.gate.yaw * straighten, roll: (scene.gate.roll || 0) * straighten,
        });
        const layer = layers[i + 1];
        layer.style.zIndex = 2;
        layer.style.transform = 'none';
        layer.style.clipPath = `path('${path(shape.opening)}')`;
        // Seen through a gate, the next photo grows much more slowly than the gate.
        const w = Math.min(vw * 1.03, Math.max(lerp(0.5, 1.03, ease(g)) * vw, shape.scale * 1.35));
        const view = { w, h: (w / vw) * vh };
        view.x = lerp(at.x, vw / 2, aim) - view.w / 2;
        view.y = lerp(at.y, vh / 2, aim) - view.h / 2;
        const diving = i + 1 === CRASH;
        if (diving) fit(dive, [0.5, 0.5], view);
        fit(photos[i + 1], focus[i + 1], view);

        const ring = (bands) => bands.map(path).join('');
        gate.style.setProperty('--light', scene.gate.light);
        back.setAttribute('d', ring(shape.back));
        legs.setAttribute('d', ring(shape.legs));
        SIDE_SHADES.forEach((_, n) => sides.children[n].setAttribute('d', ring(shape.sides(n / SIDE_SHADES.length, 1))));
        RAIL_BANDS.forEach(([from, to], n) => rail.children[n].setAttribute('d', ring(shape.band(from, to))));
        GLOW_BANDS.forEach((r, n) => glow.children[n].setAttribute('d', ring(shape.band(0.07 - r, 0.07 + r))));
        glow.style.opacity = 1 - ease(clamp((g - 0.55) / 0.35)); // up close it would only be a haze
      }

      // The forest dive plays through the gate; passing it cuts to the wreck.
      const showDive = i === CRASH - 1;
      dive.style.visibility = showDive ? 'inherit' : 'hidden';
      if (showDive && g > 0 && dive.paused) dive.play().catch(() => {});
      else if (!(showDive && g > 0) && !dive.paused) dive.pause();

      const since = (now - crashedAt) / 420;
      const jolt = since < 1 ? (1 - since) ** 2 : 0;
      stage.style.setProperty('--jolt', jolt.toFixed(3));
      const hit = jolt && Math.sin(since * 34) * jolt;
      stage.querySelector('.gate-world').style.transform = hit ? `translate(${hit * 16}px, ${hit * -26}px) rotate(${hit * 1.4}deg) scale(${1 + jolt * 0.12})` : 'none';

      // The last beat: the trophy photo shrinks into the wins layout.
      const settle = i === LAST ? ease(clamp((u / SETTLE - 0.22) / 0.62)) : 0;
      if (i === LAST) {
        const s = slot.getBoundingClientRect();
        const o = stage.getBoundingClientRect();
        const to = { x: s.left - o.left, y: s.top - o.top, w: s.width, h: s.height };
        const c = { x: lerp(box.x, to.x, settle), y: lerp(box.y, to.y, settle), w: lerp(box.w, to.w, settle), h: lerp(box.h, to.h, settle) };
        const edge = [Math.max(0, c.y), Math.max(0, vw - c.x - c.w), Math.max(0, vh - c.y - c.h), Math.max(0, c.x)];
        layers[i].style.clipPath = `inset(${edge.map((v) => `${v}px`).join(' ')} round ${24 * settle}px)`;
        fit(photos[i], focus[i], c);
        fit(ambient, focus[i], to);
      } else {
        fit(photos[i], focus[i], box);
      }
      stage.style.setProperty('--settle', settle.toFixed(4));
      wins.toggleAttribute('data-shown', settle > 0.55);
    };

    const tick = (now) => {
      // A window that is still opening can have no size, and nothing can be placed in that.
      if (!stage.clientWidth || !window.innerHeight) {
        frame = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const goal = target();
      const before = p;
      if (p === null) p = goal;
      p += (goal - p) * (1 - Math.exp(-dt * 10));
      if (Math.abs(goal - p) < 0.0005) p = goal;
      pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-dt * 5));
      pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-dt * 5));
      if (before !== null && before < CRASH && p >= CRASH && p < CRASH + 0.5) crashedAt = now;
      setWord(sceneAt(p + 0.06)); // as the frame passes the edges of the screen
      setFlying(p > 0.06);
      draw(now);
      frame = requestAnimationFrame(tick);
    };

    const onPointerMove = (e) => {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    // Runs only while the hero is on screen.
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      } else dive.pause();
    });
    observer.observe(stage);
    stage.addEventListener('pointermove', onPointerMove);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      stage.removeEventListener('pointermove', onPointerMove);
    };
  }, [heroRef]);

  const flyTo = (position) => {
    const track = trackRef.current;
    const share = position / (LAST + SETTLE);
    window.scrollTo({ top: track.offsetTop + share * (track.offsetHeight - window.innerHeight), behavior: 'smooth' });
  };

  return (
    <div className="gate-track" ref={trackRef}>
      <div className="gate-stage" ref={heroRef} data-loading={loading || undefined}>
        <div className="gate-world" aria-hidden="true">
          {/* The trophy photo's own colours, glowing behind it once it has landed. */}
          <img className="gate-ambient" src={content.photos.wins.url} alt="" onError={(e) => showOriginal(e, ORIGINAL_HOME.photos.wins.url)} />
          {SCENES.map(({ photo }, i) => (
            <div key={photo} className="gate-scene">
              <img src={content.photos[photo].url} alt="" decoding="async" fetchPriority={i === 0 ? 'high' : 'auto'} onError={(e) => showOriginal(e, ORIGINAL_HOME.photos[photo].url)} />
              {i === CRASH && <video src={content.crashVideoUrl} muted loop playsInline preload={flying ? 'auto' : 'none'} onError={(e) => showOriginal(e, ORIGINAL_HOME.crashVideoUrl)} />}
            </div>
          ))}
          <svg className="gate-frame">
            <path className="gate-back" />
            <path className="gate-legs" />
            <g>{SIDE_SHADES.map((light) => <path key={light} fill={`color-mix(in srgb, var(--light) ${light}%, #39424d)`} />)}</g>
            <g>{RAIL_BANDS.map(([from, , colour]) => <path key={from} fill={colour} />)}</g>
            <g className="gate-glow">{GLOW_BANDS.map((r) => <path key={r} />)}</g>
          </svg>
        </div>

        {children}

        <Wins content={content} />

        <div className="gate-motto">
          <h1 className="sr-only">Team RotorFPV: Build. Fly. Crash. Repeat.</h1>
          <p className="gate-words">
            {SCENES.slice(0, LAST).map((scene, i) => (
              <button key={scene.word} type="button" aria-current={word === i ? 'step' : undefined} onClick={() => flyTo(i)}>
                {scene.word}<i>.</i>
              </button>
            ))}
          </p>
          {flying
            ? <button type="button" className="gate-cue" onClick={() => flyTo(LAST + SETTLE)}>Skip to our wins</button>
            : <p className="gate-cue"><ArrowDown size={18} aria-hidden="true" />Scroll to fly through</p>}
        </div>
      </div>
    </div>
  );
};

export default GateHero;
