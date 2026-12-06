import React, { Component, Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF, Environment } from '@react-three/drei';
import { recolorDrone, mergePartMeshes, MODEL_TILT_X, MODEL_YAW_OFFSET } from '../DroneViewer/droneMaterials';
import { layoutFor, fitFactor, slotBox } from './runwayLayout';

// Narrow field of view keeps the queue from looking fish-eyed at the edges.
const FOV = 30;
// The queue's colour fog fades into (the site background, --bg-primary).
const FOG_COLOR = '#0A192F';
// Tip every drone toward the camera so the top deck reads (radians).
const BASE_PITCH = 0.32;
// Extra yaw per slot, so a drone turns to face you as it comes forward.
const QUEUE_YAW = -0.55;
// Turntable speed of the current drone (radians / second).
const IDLE_SPIN = 0.32;
// How far a leaving drone closes in on the camera (fraction of its distance)
// and how much it climbs (world units) as it flies past.
const EXIT_APPROACH = 0.9;
const EXIT_RISE = 2.4;
// Propeller speed of the current drone (radians / second).
const PROP_SPEED = 26;
// Fallback click target around each drone's centre (bounding-sphere radii),
// for clicks that land in the gaps between parts.
const PICK_RADIUS = 0.45;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const damp = (current, goal, rate, dt) => current + (goal - current) * (1 - Math.exp(-rate * dt));
const reduceMotion = typeof window !== 'undefined'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const _v = new THREE.Vector3();
const _ray = new THREE.Ray();
const _sphere = new THREE.Sphere();
const _ndc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

// Screen-space slot → world position. The camera sits at the origin looking
// down -Z; a drone is normalised to a bounding sphere of radius 1, so its
// distance is whatever makes that sphere span the slot's pixel height.
function placeInSlot(object, box, width, height, tanHalf) {
  const d = height / (box.height * tanHalf);
  const worldPerPx = (2 * d * tanHalf) / height;
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  object.position.set((cx - width / 2) * worldPerPx, -(cy - height / 2) * worldPerPx, -d);
}

function setOpacity(materials, opacity) {
  for (const mat of materials) {
    mat.opacity = opacity;
    mat.transparent = opacity < 0.995;
  }
}

// "front left", "back right"… from a part name ("rear" counts as back).
function cornerOf(name) {
  const fb = name.includes('front') ? 'front' : (name.includes('back') || name.includes('rear')) ? 'back' : '';
  const lr = name.includes('left') ? 'left' : name.includes('right') ? 'right' : '';
  return fb && lr ? `${fb} ${lr}` : '';
}

// Pull each propeller out under its own pivot so it can spin in place.
//
// The pivot sits on the shaft of the motor at the same corner: a prop's
// bounding-box centre is NOT its hub for 3-blade or unevenly exported props,
// and spinning about it makes the prop wobble off the motor. The spin axis is
// the prop's flat side. Diagonal pairs turn
// opposite ways, like a real quad.
function rigPropellers(model) {
  model.updateMatrixWorld(true);
  const parts = model.children.map((node) => ({ node, name: (node.name || '').toLowerCase() }));
  const motors = parts.filter((p) => p.name.includes('motor') && !p.name.includes('mount'));
  const props = [];
  for (const { node, name } of parts) {
    if (!name.includes('propeller') || name.includes('guard')) continue;

    const box = new THREE.Box3().setFromObject(node);
    const size = box.getSize(new THREE.Vector3()).toArray();
    const sorted = [...size].sort((a, b) => a - b);
    // Trust the thinnest side only when the prop is clearly a flat disc;
    // otherwise (a 2-blade prop lying along an axis) use the CAD vertical, Z.
    const axisIndex = sorted[0] * 3 < sorted[1] ? size.indexOf(sorted[0]) : 2;
    const axis = new THREE.Vector3().setComponent(axisIndex, 1);

    const hub = box.getCenter(new THREE.Vector3());
    const corner = cornerOf(name);
    const motor = corner && motors.find((m) => cornerOf(m.name) === corner);
    if (motor) {
      // Shaft position in the prop's plane; keep the prop's own height.
      const shaft = new THREE.Box3().setFromObject(motor.node).getCenter(new THREE.Vector3());
      shaft.setComponent(axisIndex, hub.getComponent(axisIndex));
      hub.copy(shaft);
    }

    const pivot = new THREE.Group();
    pivot.position.copy(hub);
    model.add(pivot);
    node.position.sub(hub);
    pivot.add(node);
    const front = name.includes('front');
    const left = name.includes('left');
    props.push({ pivot, axis, dir: front === left ? 1 : -1 });
  }
  return props;
}

function RunwayDrone({ index, url, posRef, pointerRef, registry, onReady }) {
  const { scene } = useGLTF(url, '/draco/');
  const slotRef = useRef();
  const attitudeRef = useRef();
  const yawRef = useRef();
  const motion = useRef({ spin: 0, propSpeed: 0, roll: 0, pitch: 0, fade: 0, opacity: -1, lastPos: null });

  const { model, materials, center, radius, props } = useMemo(() => {
    const clone = scene.clone(true);
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    clone.scale.set(1, 1, 1);
    clone.updateMatrixWorld(true);
    const mats = recolorDrone(clone);
    mergePartMeshes(clone);
    const bounds = new THREE.Box3().setFromObject(clone);
    const c = bounds.getCenter(new THREE.Vector3());
    const r = bounds.getBoundingSphere(new THREE.Sphere()).radius || 1;
    const rigged = rigPropellers(clone);
    for (const m of mats) m.opacity = 0;
    return { model: clone, materials: mats, center: c, radius: r, props: rigged };
  }, [scene]);

  // useFrame mutates these every frame; keep them behind a ref.
  const rigRef = useRef(null);
  useEffect(() => {
    rigRef.current = { materials, props };
    registry.set(index, slotRef.current);
    onReady(index);
    return () => {
      registry.delete(index);
      rigRef.current = null;
      materials.forEach((m) => m.dispose());
    };
  }, [index, registry, onReady, materials, props]);

  useFrame((state, delta) => {
    const slot = slotRef.current;
    const rig = rigRef.current;
    if (!slot || !rig) return;
    const { width, height } = state.size;
    if (!width || !height) return;
    const dt = Math.min(delta, 0.05);
    const m = motion.current;
    const pos = posRef.current;
    const offset = index - pos;

    const layout = layoutFor(width, height);
    const box = slotBox(offset, layout, width, height, fitFactor(layout, width, height));
    m.fade = Math.min(1, m.fade + dt * 1.6); // fade in once the model arrives
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(state.camera.fov / 2));
    let exitFade = 1;
    if (offset < 0) {
      // Leaving: fly straight at the viewer and up over their head, growing
      // as it closes in, rather than sliding off the side.
      const e = clamp(-offset, 0, 1);
      placeInSlot(slot, slotBox(0, layout, width, height, fitFactor(layout, width, height)), width, height, tanHalf);
      slot.position.multiplyScalar(1 - EXIT_APPROACH * e ** 1.2);
      slot.position.y += EXIT_RISE * e * e;
      exitFade = Math.min(1, (1 - e) / 0.55);
    } else {
      placeInSlot(slot, box, width, height, tanHalf);
    }
    const opacity = (offset < 0 ? exitFade : box.opacity) * m.fade;
    slot.visible = opacity > 0.002;
    if (!slot.visible) return;

    // 1 for the current drone, 0 once it's a full slot away.
    const live = 1 - clamp(Math.abs(offset), 0, 1);
    const t = state.clock.elapsedTime;

    if (!reduceMotion) {
      // Hover bob, like the floating shoe on the original runway.
      slot.position.y += Math.sin(t * 1.25 + index * 1.7) * 0.06 * live;
      // Turntable while current; settle back to the resting angle when queued.
      if (live > 0.5) m.spin += dt * IDLE_SPIN;
      else m.spin = damp(m.spin, Math.round(m.spin / (Math.PI * 2)) * Math.PI * 2, 1.5, dt);
    }

    // Bank into the move while the runway is travelling.
    const velocity = m.lastPos === null ? 0 : (pos - m.lastPos) / Math.max(dt, 1e-3);
    m.lastPos = pos;
    m.roll = damp(m.roll, clamp(-velocity * 0.35, -0.35, 0.35), 6, dt);

    // Lean slightly toward the pointer (current drone only).
    const pointer = pointerRef.current;
    m.pitch = damp(m.pitch, pointer.y * 0.14 * live, 4, dt);
    const lean = damp(attitudeRef.current.rotation.z, m.roll - pointer.x * 0.1 * live, 4, dt);

    attitudeRef.current.rotation.set(BASE_PITCH + m.pitch, 0, lean);
    yawRef.current.rotation.y = MODEL_YAW_OFFSET + QUEUE_YAW * clamp(offset, -1, 3) + m.spin;

    // Spool the props up on the current drone, down when it leaves.
    m.propSpeed = damp(m.propSpeed, reduceMotion ? 0 : PROP_SPEED * live, 2.5, dt);
    if (m.propSpeed > 0.01) {
      for (const p of rig.props) p.pivot.rotateOnAxis(p.axis, m.propSpeed * p.dir * dt);
    }

    if (Math.abs(opacity - m.opacity) > 0.002) {
      m.opacity = opacity;
      setOpacity(rig.materials, opacity);
    }
  });

  // slot (queue position, normalised size) → attitude (pitch, bank) → yaw →
  // Z-up fix → centre → model.
  return (
    <group ref={slotRef} visible={false}>
      <group scale={1 / radius}>
        <group ref={attitudeRef}>
          <group ref={yawRef}>
            <group rotation={[MODEL_TILT_X, 0, 0]}>
              <group position={[-center.x, -center.y, -center.z]}>
                <primitive object={model} />
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

// Fog distance follows the viewport so the queue always fades the same way,
// and the rim light takes on the current drone's accent colour.
function Atmosphere({ posRef, accents }) {
  const rimRef = useRef();
  const target = useMemo(() => new THREE.Color(), []);
  useFrame((state, delta) => {
    const { width, height } = state.size;
    if (!width || !height) return;
    const layout = layoutFor(width, height);
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(state.camera.fov / 2));
    const front = 1 / (layout.size[1] * fitFactor(layout, width, height) * tanHalf);
    const { fog } = state.scene;
    if (fog) {
      fog.near = front + 0.6;
      fog.far = front * 5;
    }
    if (rimRef.current && accents.length) {
      target.set(accents[clamp(Math.round(posRef.current), 0, accents.length - 1)]);
      rimRef.current.color.lerp(target, 1 - Math.exp(-4 * Math.min(delta, 0.05)));
    }
  });
  return <directionalLight ref={rimRef} position={[-6, 3, -4]} intensity={1.1} color={accents[0] || '#9ec5ff'} />;
}

// Expose a click → drone-index lookup to the DOM layer: the nearest drone
// whose parts are under the pointer, else one whose core the click is near.
function Picker({ pickRef, registry }) {
  const { camera, gl } = useThree();
  useEffect(() => {
    pickRef.current = (clientX, clientY) => {
      const rect = gl.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      _ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      _raycaster.setFromCamera(_ndc, camera);
      _ray.copy(_raycaster.ray);
      let best = null;
      let bestDist = Infinity;
      for (const [index, group] of registry) {
        if (!group?.visible) continue;
        const hit = _raycaster.intersectObject(group, true)[0];
        if (hit && hit.distance < bestDist) { bestDist = hit.distance; best = index; }
      }
      if (best !== null) return best;
      for (const [index, group] of registry) {
        if (!group?.visible) continue;
        group.getWorldPosition(_sphere.center);
        _sphere.radius = PICK_RADIUS;
        if (!_ray.intersectSphere(_sphere, _v)) continue;
        const dist = _v.distanceTo(_ray.origin);
        if (dist < bestDist) { bestDist = dist; best = index; }
      }
      return best;
    };
    return () => { pickRef.current = null; };
  }, [camera, gl, pickRef, registry]);
  return null;
}

// One broken model shouldn't take the whole runway down; the DOM layer shows
// that drone's photo instead.
class ModelBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) {
    console.error('Runway drone model failed to load:', error);
    this.props.onFail(this.props.index);
  }
  render() { return this.state.failed ? null : this.props.children; }
}

/**
 * All runway drones in one transparent canvas over the stage. Positions come
 * from the shared runway layout, so the 3D queue moves exactly like the photo
 * fallback would.
 */
export default function RunwayScene({ drones, accents, posRef, pointerRef, pickRef, active, onReady, onFail }) {
  const registry = useMemo(() => new Map(), []);
  return (
    <Canvas
      className="dr-canvas"
      camera={{ fov: FOV, position: [0, 0, 0], near: 0.1, far: 400 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      dpr={[1, 1.5]}
      frameloop={active ? 'always' : 'never'}
      onCreated={({ camera }) => camera.lookAt(0, 0, -1)}
    >
      <fog attach="fog" args={[FOG_COLOR, 6, 30]} />
      <ambientLight intensity={0.45} />
      <hemisphereLight color="#cfe8ff" groundColor="#101018" intensity={0.5} />
      <directionalLight position={[5, 8, 6]} intensity={1.4} />
      <Atmosphere posRef={posRef} accents={accents} />
      <Picker pickRef={pickRef} registry={registry} />
      <Suspense fallback={null}>
        <Environment preset="warehouse" environmentIntensity={0.8} />
      </Suspense>
      {drones.map((drone, i) => (
        <ModelBoundary key={drone.id} index={i} onFail={onFail}>
          <Suspense fallback={null}>
            <RunwayDrone
              index={i}
              url={drone.modelUrl}
              posRef={posRef}
              pointerRef={pointerRef}
              registry={registry}
              onReady={onReady}
            />
          </Suspense>
        </ModelBoundary>
      ))}
    </Canvas>
  );
}
