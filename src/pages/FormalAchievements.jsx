import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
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
  const isMobile = useIsMobile();
  const location = useLocation();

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

  // Arriving from the interactive view: open on the year it was showing.
  const startYear = useMemo(() => {
    if (!location.state?.keepYear) return null;
    try { return sessionStorage.getItem('shared_year'); } catch { return null; /* storage blocked */ }
  }, [location.state]);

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

  return (
    <>
      <Seo description="Team RotorFPV's competition results and milestones — championships, records, and awards across years of FPV drone racing at VIT." />
      {availableYears.length > 0 ? (
        <AchievementsTimeline achievements={achievements} years={availableYears} isMobile={isMobile} startYear={startYear} />
      ) : (
        <div className="formal-achievements-loading formal-achievements-error">No achievements yet.</div>
      )}
    </>
  );
};

export default FormalAchievements;
