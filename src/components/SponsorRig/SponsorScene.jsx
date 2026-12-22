import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { buildDrone } from '../DroneViewer/droneRig';
import { MODEL_TILT_X, MODEL_YAW_OFFSET } from '../DroneViewer/droneMaterials';
import StudioLights from '../DroneViewer/StudioLights';

const SLIDE = 0.34; // how far a sponsor's part slides out, in drone radiuses
const TURN = 0.25; // radians a second
const _v = new THREE.Vector3();

// A drone whose parts can slide out one sponsor at a time.
function buildRig(scene) {
  const drone = buildDrone(scene);
  const parts = drone.parts.map((part) => {
    const meshes = [];
    part.node.traverse((o) => { if (o.isMesh) meshes.push({ mesh: o, own: o.material }); });
    return { ...part, meshes, out: part.away.clone().normalize().multiplyScalar(drone.radius * SLIDE), slid: 0, target: 0 };
  });
  const ghost = new THREE.MeshStandardMaterial({
    color: '#2a6fb5', emissive: '#0d3a6b', roughness: 0.6, transparent: true, opacity: 0.16, depthWrite: false,
  });
  return { ...drone, parts, ghost, picked: [] };
}

// The picked sponsor's parts keep their colours; the rest turn to blue glass.
function pickParts(rig, words) {
  for (const part of rig.parts) {
    // The loader swaps the spaces in part names for underscores.
    const name = part.name.replaceAll('_', ' ');
    part.target = words.some((word) => name.includes(word)) ? 1 : 0;
    for (const { mesh, own } of part.meshes) mesh.material = part.target ? own : rig.ghost;
  }
  rig.picked = rig.parts.filter((part) => part.target);
}

function slideParts(rig, still, dt) {
  for (const part of rig.parts) {
    part.slid = still ? part.target : THREE.MathUtils.damp(part.slid, part.target, 5, dt);
    part.node.position.copy(part.home).addScaledVector(part.out, part.slid);
  }
}

function Rheo({ url, words, still, linesRef }) {
  const { scene } = useGLTF(url, '/draco/');
  const yawRef = useRef();
  const rig = useMemo(() => buildRig(scene), [scene]);
  // useFrame changes it every frame; keep it behind a ref.
  const rigRef = useRef(null);

  useEffect(() => {
    rigRef.current = rig;
    return () => {
      rigRef.current = null;
      rig.ghost.dispose();
      rig.materials.forEach((m) => m.dispose());
    };
  }, [rig]);

  useEffect(() => { pickParts(rigRef.current, words); }, [rig, words]);

  useFrame(({ camera, size }, delta) => {
    if (!rigRef.current) return;
    const dt = Math.min(delta, 0.05);
    slideParts(rigRef.current, still, dt);
    if (!still) yawRef.current.rotation.y += TURN * dt;

    [...(linesRef.current?.children || [])].forEach((group, i) => {
      const part = rigRef.current.picked[i];
      group.style.display = part ? '' : 'none';
      if (!part) return;
      _v.copy(part.mid).applyMatrix4(part.node.matrixWorld).project(camera);
      const x = ((_v.x + 1) / 2) * size.width;
      const y = ((1 - _v.y) / 2) * size.height;
      const [line, dot] = group.children;
      line.setAttribute('x2', x);
      line.setAttribute('y2', y);
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', y);
    });
  });

  return (
    <group ref={yawRef} rotation={[0, MODEL_YAW_OFFSET - 0.6, 0]} scale={1 / rig.radius}>
      <group rotation={[MODEL_TILT_X, 0, 0]}>
        <group position={[-rig.center.x, -rig.center.y, -rig.center.z]}>
          <primitive object={rig.model} />
        </group>
      </group>
    </group>
  );
}

/** Rheo turning slowly, with the parts whose names contain any of `words`
    pulled out and in colour. Also moves the SVG lines in `linesRef`. */
export default function SponsorScene({ active, ...rheo }) {
  return (
    <Canvas
      camera={{ fov: 30, position: [0, 1.3, 3.55] }}
      dpr={[1, 1.5]}
      gl={{ alpha: true, antialias: true }}
      frameloop={active ? 'always' : 'never'}
      onCreated={({ camera }) => camera.lookAt(0, 0.12, 0)}
    >
      <StudioLights />
      <React.Suspense fallback={null}>
        <Rheo {...rheo} />
      </React.Suspense>
    </Canvas>
  );
}
