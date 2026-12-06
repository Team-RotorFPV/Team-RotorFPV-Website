// Where each drone sits in the runway queue.
//
// Slot 0 is the drone that just left (exiting off the right edge), slot 1 is
// the current drone (big, front), slots 2..6 are the queue receding back-left:
// smaller, higher, softer. A drone's slot is `offset + 1`, where offset is its
// index minus the (fractional) current position, so values interpolate
// smoothly while scrolling between drones.
//
// All values are fractions of the stage: x = horizontal centre / width,
// bottom = bottom edge / height, size = height / height.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const LANDSCAPE = {
  x:       [1.25, 0.52, 0.18, 0.11, 0.07, 0.04, 0.02],
  bottom:  [1.17, 1.03, 0.53, 0.46, 0.415, 0.39, 0.37],
  size:    [1.28, 1.08, 0.4, 0.29, 0.22, 0.17, 0.14],
  blur:    [0, 0, 0.8, 2, 3.5, 5, 6.5], // px, image mode only
  opacity: [1, 1, 1, 0.85, 0.65, 0.4, 0],
  fill: 0.98, // the current drone may use this much of the stage width
};

export const PORTRAIT = {
  x:       [1.3, 0.5, 0.3, 0.2, 0.13, 0.08, 0.04],
  bottom:  [0.98, 0.85, 0.375, 0.33, 0.3, 0.28, 0.265],
  size:    [0.9, 0.74, 0.23, 0.17, 0.14, 0.115, 0.09],
  blur:    LANDSCAPE.blur,
  opacity: LANDSCAPE.opacity,
  fill: 0.96,
};

export const layoutFor = (width, height) => (width < height * 0.9 ? PORTRAIT : LANDSCAPE);

// Shrink factor so the current drone never overflows a narrow stage.
export function fitFactor(layout, width, height, maxAspect = 1) {
  return Math.min(1, (layout.fill * width) / (maxAspect * layout.size[1] * height));
}

/**
 * Pixel box for an item `offset` slots from the current one, on a stage of
 * `width` x `height`. `aspect` is width / height of the item.
 * Returns { left, top, width, height, blur, opacity, z }.
 */
export function slotBox(offset, layout, width, height, fit, aspect = 1) {
  const r = clamp(offset + 1, 0, 6);
  const i0 = Math.floor(r);
  const i1 = Math.min(6, i0 + 1);
  const t = r - i0;
  const at = (arr) => arr[i0] + (arr[i1] - arr[i0]) * t;

  const h = at(layout.size) * height * fit;
  const w = h * aspect;
  let left = at(layout.x) * width - w / 2;
  const top = at(layout.bottom) * height - h;
  let opacity = at(layout.opacity);

  // Leaving: slide from the current spot out past the right edge, fading only
  // over the last third of the move.
  if (offset < 0) {
    const e = Math.min(1, -offset);
    const from = layout.x[1] * width - w / 2;
    left = from + (width + 24 - from) * e;
    opacity = Math.min(1, (1 - e) / 0.35);
  }

  return {
    left,
    top,
    width: w,
    height: h,
    blur: at(layout.blur),
    opacity,
    z: 100 - Math.round(offset * 10),
  };
}
