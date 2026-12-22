import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase';
import { cloudinaryWidth } from '../lib/cloudinary';
import ShinyText from './ShinyText';
import './MobileResults.css';

const COUNT = 3;

/**
 * The newest results on the phone home page, as glass cards: the first with a
 * large photo, the rest as rows. Cards keep their size while loading so the
 * page below doesn't jump. Shows nothing if the results can't be loaded.
 */
const MobileResults = () => {
  const [results, setResults] = useState(null);

  useEffect(() => {
    const newest = query(collection(db, 'achievements'), orderBy('order', 'desc'), limit(COUNT));
    return onSnapshot(newest, (snapshot) => {
      setResults(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error('Error fetching latest results:', error);
      setResults([]);
    });
  }, []);

  if (results?.length === 0) return null;
  const items = results || Array.from({ length: COUNT }, (_, i) => ({ id: i }));

  return (
    <section className="mresults" aria-busy={!results}>
      <h2 className="m-title"><ShinyText text="Latest Results" speed={3} /></h2>
      <ul>
        {items.map((item, i) => (
          <li key={item.id} className={`glass-form-card ${i === 0 ? 'mresults-lead' : ''}`}>
            <div className="mresults-photo">
              {item.images?.[0] && (
                <img src={cloudinaryWidth(item.images[0], i === 0 ? 900 : 400)} alt="" loading="lazy" decoding="async" />
              )}
            </div>
            <div className="mresults-text">
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </div>
          </li>
        ))}
      </ul>
      <Link to="/achievements" className="glass-form-card mresults-all">See every result since 2019</Link>
    </section>
  );
};

export default MobileResults;
