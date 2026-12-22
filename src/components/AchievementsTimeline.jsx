import React, { useEffect, useRef, useState } from 'react';
import ShinyText from './ShinyText';
import YearWheel from './YearWheel';
import { cloudinaryWidth } from '../lib/cloudinary';
import './AchievementsTimeline.css';

/**
 * Phone achievements: every year on one page, newest first, with the
 * glass year wheel to jump between them. `years` is sorted newest first.
 */
const AchievementsTimeline = ({ achievements, years }) => {
  const [current, setCurrent] = useState(years[0]);
  const sectionRefs = useRef({});

  // The current year is the last one whose heading has passed under the wheel.
  useEffect(() => {
    const update = () => {
      const line = 200;
      const passed = years.filter((year) => sectionRefs.current[year]?.getBoundingClientRect().top <= line);
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      setCurrent(atEnd ? years[years.length - 1] : passed[passed.length - 1] || years[0]);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [years]);

  const goTo = (year) => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sectionRefs.current[year]?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  return (
    <div className="atl">
      <h1 className="m-title"><ShinyText text="Achievements" speed={3} /></h1>
      <YearWheel years={years} active={current} onSelect={goTo} />
      {years.map((year) => (
        <section key={year} className="atl-year" ref={(el) => { sectionRefs.current[year] = el; }} aria-labelledby={`year-${year}`}>
          <h2 id={`year-${year}`}>{year}</h2>
          <ul>
            {achievements.filter((a) => a.year === year).map((item) => (
              // A result without a photo gets a glass card in its place.
              <li key={item.id} className={item.images?.[0] ? undefined : 'm-glass'}>
                <h3>{item.title}</h3>
                {item.images?.[0] && (
                  <img src={cloudinaryWidth(item.images[0], 900)} alt="" loading="lazy" decoding="async" />
                )}
                <p>{item.description}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};

export default AchievementsTimeline;
