import React from 'react';
import { Environment, Lightformer } from '@react-three/drei';

/** Lights for a drone on the site's navy background. Built here, so no
    environment image has to be downloaded. */
const StudioLights = () => (
  <>
    <hemisphereLight color="#cfe8ff" groundColor="#101018" intensity={0.8} />
    <directionalLight position={[5, 8, 6]} intensity={1.7} />
    <directionalLight position={[-6, 3, -4]} intensity={2} color="#38bdf8" />
    <Environment resolution={128} frames={1}>
      <Lightformer intensity={2.5} position={[0, 4, 2]} rotation={[-Math.PI / 2, 0, 0]} scale={[8, 4, 1]} />
      <Lightformer intensity={1.4} position={[4, 1, 3]} rotation={[0, -Math.PI / 3, 0]} scale={[3, 5, 1]} />
      <Lightformer intensity={1} position={[-4, 1, -3]} rotation={[0, Math.PI / 1.4, 0]} scale={[3, 5, 1]} />
    </Environment>
  </>
);

export default StudioLights;
