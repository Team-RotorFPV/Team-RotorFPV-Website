// The race gate in the home hero, as plain geometry. It copies the team's white
// practice gates: a square opening, tube rails, two legs with feet.
//
// Sizes are in openings (the hole is 1 wide). `gateShape` puts it in front of a
// camera and returns screen-space polygons, ready for an SVG.

const HW = 0.5; // half the opening
const HH = 0.52;
const RAIL = 0.065;
const DEPTH = 0.075;
const LEG = 0.3;
const FOOT = 0.2;

const rect = (hw, hh, z) => [[-hw, -hh, z], [hw, -hh, z], [hw, hh, z], [-hw, hh, z]];

/** How close the camera must be for the opening to be wider than the screen. */
export const passDistance = (width, height, focal) => (
  focal / (Math.max(width, height / (2 * HH)) * 1.06) - DEPTH
);

export function gateShape({ x, y, distance, focal, yaw = 0, roll = 0 }) {
  const [cy, sy, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(roll), Math.sin(roll)];
  const project = ([px, py, pz]) => {
    const rx = px * cy + pz * sy;
    const depth = distance - px * sy + pz * cy;
    const k = focal / Math.max(depth, 0.02);
    return [x + (rx * cr - py * sr) * k, y + (rx * sr + py * cr) * k];
  };
  const all = (points) => points.map(project);
  const quad = (a, b, c, d) => all([a, b, c, d]);

  const inner = rect(HW, HH, 0);

  const top = HH + RAIL;
  const legs = [-1, 1].flatMap((side) => {
    const a = side * HW;
    const b = side * (HW + RAIL);
    return [
      quad([a, top, 0], [b, top, 0], [b, top + LEG, 0], [a, top + LEG, 0]),
      // The foot points away from the camera and towards it.
      quad([a, top + LEG, DEPTH + FOOT], [b, top + LEG, DEPTH + FOOT], [b, top + LEG, -FOOT], [a, top + LEG, -FOOT]),
      quad([a, top + LEG, -FOOT], [b, top + LEG, -FOOT], [b, top + LEG + RAIL, -FOOT], [a, top + LEG + RAIL, -FOOT]),
    ];
  });

  return {
    opening: all(inner),
    // A band around the frame, measured in rail widths from the edge of the
    // opening: 0 to 1 is the rail, below 0 is inside the opening.
    band: (from, to, z = 0) => [to, from].map((r) => all(rect(HW + r * RAIL, HH + r * RAIL, z))),
    back: [1, 0].map((r) => all(rect(HW + r * RAIL, HH + r * RAIL, DEPTH))),
    // The inside of the frame (top, right, bottom, left) between two depths, 0 to 1.
    sides: (from, to) => {
      const [a, b] = [from, to].map((t) => rect(HW, HH, t * DEPTH));
      return [0, 1, 2, 3].map((i) => quad(a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]));
    },
    legs,
    scale: focal / Math.max(distance, 0.02),
  };
}
