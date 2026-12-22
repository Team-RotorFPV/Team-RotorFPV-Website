import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform, useVelocity } from 'motion/react';
import ShinyText from './ShinyText';
import YearPill from './YearPill';
import YearWheel from './YearWheel';
import { cloudinaryWidth } from '../lib/cloudinary';
import { getResult } from '../lib/results';
import './AchievementsTimeline.css';

/** The line down the middle of the desktop page. The drone stays level with the
    middle of the screen, so it flies down the line as the page scrolls. */
const FlightLine = () => {
  const reduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const speed = useVelocity(scrollY);
  const pitch = useSpring(useTransform(speed, [-3000, 3000], [48, -48]), { stiffness: 140, damping: 18 });

  return (
    <div className="atl-line" aria-hidden="true">
      <div className="atl-drone">
        <motion.img src="/TRFPV_Assets/JUSTLOGO.png" alt="" style={reduceMotion ? undefined : { rotateX: pitch, transformPerspective: 260 }} />
      </div>
    </div>
  );
};

/**
 * Every year's achievements on one page, newest first. Phones get one column
 * and the year wheel; the desktop gets a flight line with the year on the left
 * and its results on the right. `years` is sorted newest first; `startYear`
 * opens the page on that year.
 */
const AchievementsTimeline = ({ achievements, years, isMobile, startYear }) => {
  const [current, setCurrent] = useState(years[0]);
  const rootRef = useRef(null);
  const sectionRefs = useRef({});

  // The current year is the last one whose heading has passed under the wheel
  // on phones, or reached the drone on the desktop.
  useEffect(() => {
    const update = () => {
      const line = isMobile ? 200 : window.innerHeight / 2 + 1;
      const passed = years.filter((year) => sectionRefs.current[year]?.getBoundingClientRect().top <= line);
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      setCurrent(atEnd ? years[years.length - 1] : passed[passed.length - 1] || years[0]);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [years, isMobile]);

  // The interactive view opens on the same year.
  useEffect(() => {
    try { sessionStorage.setItem('shared_year', current); } catch { /* storage blocked */ }
  }, [current]);

  useEffect(() => {
    if (startYear && startYear !== years[0]) sectionRefs.current[startYear]?.scrollIntoView();
    // Only when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Light up each result once the drone has passed it.
  useEffect(() => {
    if (isMobile) return undefined;
    const observer = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
      target.toggleAttribute('data-passed', isIntersecting);
    }), { rootMargin: '1000000px 0px -50% 0px' });
    rootRef.current.querySelectorAll('.atl-year li').forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [achievements, isMobile]);

  const goTo = useCallback((year) => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sectionRefs.current[year]?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  }, []);

  const Picker = isMobile ? YearWheel : YearPill;

  return (
    <div className="atl" ref={rootRef}>
      <h1 className="atl-title"><ShinyText text="Achievements" speed={3} /></h1>
      <Picker years={years} active={current} onSelect={goTo} />
      <div className="atl-years">
        {!isMobile && <FlightLine />}
        {years.map((year) => (
          <section
            key={year}
            className={`atl-year ${year === current ? 'is-current' : ''}`}
            ref={(el) => { sectionRefs.current[year] = el; }}
            aria-labelledby={`year-${year}`}
          >
            <h2 id={`year-${year}`}>{year}</h2>
            <ul>
              {achievements.filter((a) => a.year === year).map((item) => {
                const result = !isMobile && getResult(item);
                return (
                  // A result without a photo gets a glass card in its place.
                  <li key={item.id} className={item.images?.[0] ? undefined : 'm-glass'}>
                    <h3>{item.title}</h3>
                    {result && <strong className="result-text">{result}</strong>}
                    {item.images?.[0] && (
                      <img src={cloudinaryWidth(item.images[0], isMobile ? 900 : 1200)} alt="" loading="lazy" decoding="async" />
                    )}
                    <p>{item.description}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
};

export default AchievementsTimeline;
