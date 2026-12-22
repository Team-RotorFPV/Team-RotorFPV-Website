import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { homeContent } from '../lib/homeContent';

// How long to hold back the original photos while the settings load.
const PATIENCE_MS = 1500;

/**
 * The home page's content, live: a change saved in the admin shows up on pages
 * that are already open. `loading` is true until the settings have arrived or
 * have taken too long; `content` is then the originals.
 */
export default function useHomeContent() {
  const [settings, setSettings] = useState();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const done = () => setLoading(false);
    const patience = setTimeout(done, PATIENCE_MS);
    const unsubscribe = onSnapshot(doc(db, 'settings', 'home'), (snapshot) => {
      setSettings(snapshot.data());
      done();
    }, (error) => {
      console.error('Error fetching home settings:', error);
      done();
    });
    return () => {
      clearTimeout(patience);
      unsubscribe();
    };
  }, []);

  return { content: useMemo(() => homeContent(settings), [settings]), loading };
}
