import React, { useState, useEffect } from 'react';
import './Achievements.css';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { FPVCircuitProvider } from '../components/FPVCircuit/FPVCircuitProvider';
import { FPVExperience } from '../components/FPVCircuit/FPVExperience';
import Seo from '../components/Seo';

const Achievements = () => {
  const [achievements, setAchievements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    // If you want actual firebase data, keep this.
    // We are locking body scroll locally for the FPV experience via CSS.
    document.body.style.overflow = 'auto'; // ensure scroll is enabled
    document.documentElement.style.overflow = 'auto';

    const q = query(collection(db, 'achievements'), orderBy('order', 'desc'));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setAchievements(data);
      setLoadError(false);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching achievements: ", error);
      setLoadError(true);
      setLoading(false);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  if (loading) {
    return (
      <div className="achievements-loading" style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#00ffff', fontFamily: 'monospace', fontSize: '24px' }}>
        BOOTING O4 OSD...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="achievements-loading" role="alert" style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 24px', textAlign: 'center', color: '#E5E7EB', fontSize: '1.25rem' }}>
        Couldn't load the achievements. Please refresh to try again.
      </div>
    );
  }

  return (
    <div className="achievements-page-fpv">
      <Seo description="Fly through Team RotorFPV's achievements in an interactive 3D FPV circuit." />
      <FPVCircuitProvider rawAchievements={achievements}>
        {/* The canvas container is fixed, but the page itself is scrollable to drive progress */}
        <div className="fpv-canvas-container">
          <FPVExperience />
        </div>
        {/* Empty scrollable space */}
        <div className="fpv-scroll-space"></div>
      </FPVCircuitProvider>
    </div>
  );
};

export default Achievements;
