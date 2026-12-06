import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useIsMobile } from '../hooks/useIsMobile';
import ShinyText from '../components/ShinyText';
import DroneRunway from '../components/DroneRunway/DroneRunway';
import Seo from '../components/Seo';
import ErrorBoundary from '../components/ErrorBoundary';
import './Drones.css';

// The full-screen viewer pulls in three/drei — load it only when a drone is opened.
const DroneExperience = lazy(() => import('../components/DroneViewer/DroneExperience'));

const Drones = () => {
  const [drones, setDrones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selected, setSelected] = useState(null);
  const [mobileNotice, setMobileNotice] = useState(false);
  const isMobile = useIsMobile();

  // The full viewer is desktop-only (heavy + scroll/orbit doesn't map to touch),
  // so on phones opening a drone shows a notice instead of launching it.
  const openDrone = useCallback((drone) => {
    if (isMobile) setMobileNotice(true);
    else setSelected(drone);
  }, [isMobile]);

  useEffect(() => {
    const qDrones = query(collection(db, 'drones'), orderBy('order', 'asc'));
    const unsub = onSnapshot(qDrones, (snapshot) => {
      const all = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((d) => d.isActive !== false && d.modelUrl);
      setDrones(all);
      setLoadError(false);
      setLoading(false);
    }, (error) => {
      console.error('Error fetching drones:', error);
      setLoadError(true);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  return (
    <div className="drones-page">
      <Seo description="Explore Team RotorFPV's custom-built racing drones in interactive 3D — frames, motors, and electronics designed and assembled by the team." />

      {drones.length > 0 ? (
        <DroneRunway
          drones={drones}
          isMobile={isMobile}
          onExplore={openDrone}
          paused={!!selected || mobileNotice}
        />
      ) : (
        <div className="drones-content">
          <h2 className="drones-title">
            <ShinyText text="Drones" speed={3} />
          </h2>
          {!loading && loadError && (
            <p className="drones-empty">Couldn't load drones right now. Please refresh to try again.</p>
          )}
          {!loading && !loadError && (
            <p className="drones-empty">No drones to show yet. Check back soon!</p>
          )}
        </div>
      )}

      {selected && (
        <ErrorBoundary
          onReset={() => setSelected(null)}
          fallback={
            <div className="drone-mobile-notice" role="alert" onClick={() => setSelected(null)}>
              <div className="drone-mobile-notice-box" onClick={(e) => e.stopPropagation()}>
                <div className="drone-mobile-notice-icon">⚠️</div>
                <h3>Couldn't load the 3D viewer</h3>
                <p>The model failed to load. Please check your connection and try again.</p>
                <button type="button" className="drone-mobile-notice-btn" onClick={() => setSelected(null)}>Close</button>
              </div>
            </div>
          }
        >
          <Suspense fallback={null}>
            <DroneExperience
              modelUrl={selected.modelUrl}
              name={selected.name}
              description={selected.longDescription || selected.description || ''}
              components={selected.components || []}
              onClose={() => setSelected(null)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {mobileNotice && (
        <div
          className="drone-mobile-notice"
          role="dialog"
          aria-modal="true"
          onClick={() => setMobileNotice(false)}
        >
          <div className="drone-mobile-notice-box" onClick={(e) => e.stopPropagation()}>
            <div className="drone-mobile-notice-icon">🖥️</div>
            <h3>Best viewed on desktop</h3>
            <p>The interactive 3D drone viewer isn’t available on mobile. Open this page on a laptop or desktop to explore the model.</p>
            <button
              type="button"
              className="drone-mobile-notice-btn"
              onClick={() => setMobileNotice(false)}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Drones;
