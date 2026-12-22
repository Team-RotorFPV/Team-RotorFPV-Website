import React, { useState, useEffect, useMemo } from 'react';
import './FormalAchievements.css';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import Seo from '../components/Seo';
import AchievementsTimeline from '../components/AchievementsTimeline';
import { useIsMobile } from '../hooks/useIsMobile';

const FormalAchievements = () => {
  const [achievements, setAchievements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [chosenYear, setSelectedYear] = useState('');
  const isMobile = useIsMobile();
  const pillRef = React.useRef(null);
  const isWheelScrollingRef = React.useRef(false);

  useEffect(() => {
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

    return () => unsubscribe();
  }, []);

  const availableYears = useMemo(() => {
    const years = achievements.map(a => a.year).filter(Boolean);
    return [...new Set(years)].sort((a, b) => b - a);
  }, [achievements]);

  // Until someone picks a year: the year shared from the other achievements
  // view if it exists here, otherwise the newest. Derived, not set in an effect.
  const defaultYear = useMemo(() => {
    let sharedYear = null;
    try { sharedYear = sessionStorage.getItem('shared_year'); } catch { /* storage blocked */ }
    return sharedYear && availableYears.includes(sharedYear) ? sharedYear : (availableYears[0] || '');
  }, [availableYears]);
  const selectedYear = chosenYear || defaultYear;

  const activeIndex = availableYears.indexOf(selectedYear);

  useEffect(() => {
    if (selectedYear) {
      sessionStorage.setItem('shared_year', selectedYear);
    }
  }, [selectedYear]);

  useEffect(() => {
    const pill = pillRef.current;
    if (!pill || availableYears.length === 0) return;

    const handleWheel = (e) => {
      e.preventDefault();
      e.stopPropagation();
      
      if (isWheelScrollingRef.current) return;
      
      const currentIndex = activeIndex;
      let nextIndex = currentIndex;
      
      if (e.deltaY > 0 && currentIndex < availableYears.length - 1) {
        nextIndex = currentIndex + 1; // Scroll down goes to older years
      } else if (e.deltaY < 0 && currentIndex > 0) {
        nextIndex = currentIndex - 1; // Scroll up goes to newer years
      }
      
      if (nextIndex !== currentIndex && nextIndex >= 0 && nextIndex < availableYears.length) {
        isWheelScrollingRef.current = true;
        setSelectedYear(availableYears[nextIndex]);
        
        // Cooldown
        setTimeout(() => {
          isWheelScrollingRef.current = false;
        }, 300); 
      }
    };

    pill.addEventListener('wheel', handleWheel, { passive: false });
    return () => pill.removeEventListener('wheel', handleWheel);
  }, [activeIndex, availableYears]);

  const filteredAchievements = achievements.filter(a => a.year === selectedYear);

  if (loading) {
    return (
      <div className="formal-achievements-loading">
        LOADING ACHIEVEMENTS...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="formal-achievements-loading formal-achievements-error" role="alert">
        Couldn't load the achievements. Please refresh to try again.
      </div>
    );
  }

  const seo = <Seo description="Team RotorFPV's competition results and milestones — championships, records, and awards across years of FPV drone racing at VIT." />;

  if (isMobile && availableYears.length > 0) {
    return (
      <>
        {seo}
        <AchievementsTimeline achievements={achievements} years={availableYears} />
      </>
    );
  }

  return (
    <div className="formal-achievements-page">
      {seo}
      {/* The 3D Rotating Year Dropdown Pill */}
      {availableYears.length > 0 && (
        <div className="fa-pill-container" ref={pillRef}>
          <div className="fa-cylinder-container">
            {availableYears.map((year, index) => {
              const offset = index - activeIndex;
              const isVisible = Math.abs(offset) <= 2;

              return (
                <div
                  key={year}
                  className="fa-cylinder-item"
                  style={{
                    transform: `rotateX(${-offset * 45}deg) translateZ(25px)`,
                    opacity: isVisible ? 1 - Math.abs(offset) * 0.5 : 0,
                    pointerEvents: isVisible ? 'auto' : 'none',
                    color: offset === 0 ? '#ffffff' : '#888888'
                  }}
                  onClick={() => setSelectedYear(year)}
                >
                  {year}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="formal-achievements-list">
        {filteredAchievements.map((data, index) => (
          <div key={data.id || index} className="formal-achievement-item">
            {/* LEFT COLUMN: Title */}
            <div className="fa-col fa-title-col">
              <h2>{data.title}</h2>
            </div>

            {/* CENTER COLUMN: Visual Focus */}
            <div className="fa-col fa-visual-col">
              {data.images && data.images.length > 0 && data.images[0] ? (
                <div className="fa-image-wrapper">
                  <img src={data.images[0]} alt={data.title} />
                </div>
              ) : (
                <div className="fa-placeholder">
                  <div className="fa-placeholder-inner" />
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Description */}
            <div className="fa-col fa-desc-col">
              <p>{data.description}</p>
            </div>
          </div>
        ))}
        {filteredAchievements.length === 0 && (
          <div className="fa-no-data">No achievements found for this year.</div>
        )}
      </div>
    </div>
  );
};

export default FormalAchievements;
