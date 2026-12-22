import React from 'react';
import { cropAt } from '../../../lib/homeContent';

const clamp = (n) => Math.min(1, Math.max(0, n));
const KEYS = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] };

/**
 * Click the part of a photo that must stay on screen when it is cropped. The
 * previews show what that keeps: `shapes` is a list of { name, ratio }. `value`
 * is [x, y] from 0 to 1.
 */
const FocusPicker = ({ src, value, onChange, shapes }) => {
  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    onChange([(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height].map((n) => Math.round(clamp(n) * 100) / 100));
  };
  const nudge = (e) => {
    const step = KEYS[e.key];
    if (!step) return;
    e.preventDefault();
    onChange(value.map((n, i) => Math.round(clamp(n + step[i]) * 100) / 100));
  };

  return (
    <div className="admin-field">
      <span className="admin-label" id="admin-focus-label">Keep this point in view</span>
      <div className="admin-focus">
        <button
          type="button"
          className="admin-focus-photo"
          aria-labelledby="admin-focus-label"
          aria-describedby="admin-focus-hint"
          onPointerDown={pick}
          onPointerMove={(e) => { if (e.buttons === 1) pick(e); }}
          onKeyDown={nudge}
        >
          <img src={src} alt="" draggable="false" />
          <i style={{ left: `${value[0] * 100}%`, top: `${value[1] * 100}%` }} />
        </button>
        {shapes.map(({ name, ratio }) => (
          <figure key={name}>
            <img src={src} alt="" style={{ ...cropAt(value), aspectRatio: ratio, width: ratio < 1 ? 76 : 150 }} />
            <figcaption>{name}</figcaption>
          </figure>
        ))}
      </div>
      <p className="admin-hint" id="admin-focus-hint">Click or drag on the photo. The page crops it, and this point always stays visible.</p>
    </div>
  );
};

export default FocusPicker;
