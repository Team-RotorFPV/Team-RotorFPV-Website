import test from 'node:test';
import assert from 'node:assert/strict';
import { gateShape, passDistance } from './raceGate.js';

test('at passing distance the whole frame is outside the screen', () => {
  for (const [width, height] of [[1280, 720], [1920, 1080], [2560, 1080], [820, 1180]]) {
    const focal = height * 1.2;
    const distance = passDistance(width, height, focal);
    assert.ok(distance > 0, `${width}x${height} never reaches the gate`);
    const { back } = gateShape({ x: width / 2, y: height / 2, distance, focal });
    const [[left, top], , [right, bottom]] = back[1]; // the inner edge of the frame's far side
    assert.ok(left <= 0 && top <= 0 && right >= width && bottom >= height, `${width}x${height} still shows the frame`);
  }
});

test('a gate turned to the side has its far edge shorter than its near edge', () => {
  const { opening } = gateShape({ x: 0, y: 0, distance: 4, focal: 900, yaw: 0.5 });
  const near = opening[2][1] - opening[1][1];
  const far = opening[3][1] - opening[0][1];
  assert.ok(near > far);
});
