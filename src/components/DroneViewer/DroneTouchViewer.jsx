import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls, useGLTF } from '@react-three/drei';
import { recolorDrone, mergePartMeshes, MODEL_TILT_X, MODEL_YAW_OFFSET } from './droneMaterials';

// How far each part travels when fully apart, as a multiple of its distance
// from the middle of the drone.
const SPREAD = 1.1;

function Model({ url, apartRef }) {
  const { scene } = useGLTF(url, '/draco/');
  const groupRef = useRef();
  const apart = useRef(0);

  const { model, parts, center, radius } = useMemo(() => {
    const clone = scene.clone(true);
    recolorDrone(clone);
    mergePartMeshes(clone);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const c = box.getCenter(new THREE.Vector3());
    return {
      model: clone,
      center: c,
      radius: box.getBoundingSphere(new THREE.Sphere()).radius || 1,
      parts: clone.children.map((node) => ({
        node,
        home: node.position.clone(),
        away: new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3()).sub(c),
      })),
    };
  }, [scene]);

  useFrame((_, delta) => {
    const next = THREE.MathUtils.damp(apart.current, apartRef.current, 10, Math.min(delta, 0.05));
    if (Math.abs(next - apart.current) < 1e-5) return;
    apart.current = next;
    for (const part of parts) part.node.position.copy(part.home).addScaledVector(part.away, next * SPREAD);
    // Shrink as it opens up, so every part stays in view.
    groupRef.current.scale.setScalar(1 / (radius * (1 + next * SPREAD * 0.75)));
  });

  return (
    <group ref={groupRef} scale={1 / radius} rotation={[0, MODEL_YAW_OFFSET, 0]}>
      <group rotation={[MODEL_TILT_X, 0, 0]}>
        <group position={[-center.x, -center.y, -center.z]}>
          <primitive object={model} />
        </group>
      </group>
    </group>
  );
}

/**
 * A drone you can turn with a finger. `apartRef.current` (0 to 1) says how far
 * its parts are pulled apart. The lights are built here, so nothing but the
 * model itself is downloaded.
 */
export default function DroneTouchViewer({ url, apartRef, autoRotate }) {
  return (
    <Canvas camera={{ fov: 30, position: [0, 1.5, 3.9] }} dpr={[1, 2]} gl={{ alpha: true, antialias: true }}>
      <hemisphereLight color="#cfe8ff" groundColor="#101018" intensity={0.8} />
      <directionalLight position={[5, 8, 6]} intensity={1.6} />
      <directionalLight position={[-6, 3, -4]} intensity={1.1} color="#38bdf8" />
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2.5} position={[0, 4, 2]} rotation={[-Math.PI / 2, 0, 0]} scale={[8, 4, 1]} />
        <Lightformer intensity={1.4} position={[4, 1, 3]} rotation={[0, -Math.PI / 3, 0]} scale={[3, 5, 1]} />
        <Lightformer intensity={1} position={[-4, 1, -3]} rotation={[0, Math.PI / 1.4, 0]} scale={[3, 5, 1]} />
      </Environment>
      <Model url={url} apartRef={apartRef} />
      <OrbitControls enablePan={false} enableDamping autoRotate={autoRotate} autoRotateSpeed={1.4} minDistance={2} maxDistance={6} />
    </Canvas>
  );
}
