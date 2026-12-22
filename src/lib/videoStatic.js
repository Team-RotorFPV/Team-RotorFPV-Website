// Analog video noise, for when a drone's feed drops out. Painted on a small
// canvas and scaled up, so the grain is coarse like the real thing.
export const STATIC_FRAME_MS = 60;

export function paintStatic(ctx, image) {
  const { data, width, height } = image;
  for (let y = 0; y < height; y++) {
    const tear = Math.random() < 0.04 ? 80 : 0; // a brighter tearing line
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const v = 30 + Math.random() * 130 + tear;
      data[i] = v;
      data[i + 1] = v + 6;
      data[i + 2] = v + 14;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}
