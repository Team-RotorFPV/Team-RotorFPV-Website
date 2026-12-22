import React, { useEffect, useRef, useState } from 'react';
import ErrorBoundary from '../ErrorBoundary';
import ShinyText from '../ShinyText';
import SponsorScene from './SponsorScene';
import './SponsorRig.css';

const LINES = 4; // most parts a label points at

/**
 * Sponsors next to a 3D Rheo. Picking one slides its parts out of the drone.
 * `suppliers` are sponsors that have an entry in SPONSOR_PARTS, with that
 * entry's `label` and `parts` added.
 */
const SponsorRig = ({ suppliers }) => {
  const [pickedId, setPickedId] = useState(suppliers[0].id);
  const [active, setActive] = useState(false);
  const stageRef = useRef(null);
  const linesRef = useRef(null);
  const picked = suppliers.find((s) => s.id === pickedId) || suppliers[0];

  // Draw only while it's on screen.
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting));
    observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="sponsor-rig">
      <h2 className="section-title"><ShinyText text="Our Sponsors on Rheo" speed={3} /></h2>
      <div className="sponsor-rig-grid">
        <ul>
          {suppliers.map((s) => (
            <li key={s.id}>
              <button type="button" className="m-glass" aria-pressed={s.id === picked.id} onClick={() => setPickedId(s.id)}>
                <img src={s.logo} alt="" />
                <span><strong>{s.name}</strong>{s.label}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="sponsor-rig-stage" ref={stageRef} aria-hidden="true">
          <ErrorBoundary fallback={<></>}>
            <SponsorScene
              url="/TRFPV_Assets/rheo.glb"
              words={picked.parts}
              still={window.matchMedia('(prefers-reduced-motion: reduce)').matches}
              active={active}
              linesRef={linesRef}
            />
            <svg ref={linesRef}>
              {Array.from({ length: LINES }, (_, i) => (
                <g key={i} style={{ display: 'none' }}>
                  <line x1="50%" y1="56" />
                  <circle r="3.5" />
                </g>
              ))}
            </svg>
            <p>{picked.label}</p>
          </ErrorBoundary>
        </div>
      </div>
    </section>
  );
};

export default SponsorRig;
