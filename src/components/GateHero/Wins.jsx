import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../../firebase';
import { cropAt } from '../../lib/homeContent';
import { getEventName, getResult } from '../../lib/results';
import ShinyText from '../ShinyText';
import './Wins.css';

const ROWS = 6;

/**
 * The trophy photo beside the latest wins. Inside GateHero the photo is the last
 * one of the flight and lands in `.hwins-photo`, which stays empty; anywhere
 * else pass `photo` to show it here. `content` is from homeContent().
 */
const Wins = ({ content, photo }) => {
  const [achievements, setAchievements] = useState([]);

  useEffect(() => onSnapshot(
    query(collection(db, 'achievements'), orderBy('order', 'desc')),
    (snapshot) => setAchievements(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (error) => console.error('Error fetching results:', error),
  ), []);

  const { wins } = content.photos;
  const results = useMemo(() => achievements
    .map((a) => ({ id: a.id, year: a.year, event: getEventName(a), result: getResult(a) }))
    .filter((win) => win.result)
    .sort((a, b) => b.year - a.year)
    .slice(0, ROWS), [achievements]);

  return (
    <section className="hwins" aria-labelledby="our-wins">
      <div className="hwins-photo">
        {photo && <img src={wins.url} alt={`Team RotorFPV: ${content.winsTitle}, ${content.winsDetail}`} style={cropAt(wins.focus)} loading="lazy" />}
        <p className="m-glass"><strong className="result-text">{content.winsTitle}</strong>{content.winsDetail}</p>
      </div>
      <div className="hwins-list">
        <h2 id="our-wins"><ShinyText text="Our Wins" speed={3} /></h2>
        <ol>
          {results.map((win) => (
            <li key={win.id}>
              <span className="hwins-year">{win.year}</span>
              <span className="hwins-event">{win.event}</span>
              <span className="result-text">{win.result}</span>
            </li>
          ))}
        </ol>
        <Link to="/achievements">See every result</Link>
      </div>
    </section>
  );
};

export default Wins;
