import React, { useEffect, useRef } from 'react';
import './YearPill.css';

const COOLDOWN_MS = 300; // one year per flick of the wheel

/**
 * Desktop year picker on the achievements page: a small glass drum in the
 * corner. Scroll over it or click a year. `years` is sorted newest first.
 */
const YearPill = ({ years, active, onSelect }) => {
  const pillRef = useRef(null);
  const coolingRef = useRef(false);
  const activeIndex = years.indexOf(active);

  useEffect(() => {
    const pill = pillRef.current;
    const handleWheel = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const next = years[activeIndex + Math.sign(e.deltaY)];
      if (coolingRef.current || !next || next === active) return;
      coolingRef.current = true;
      setTimeout(() => { coolingRef.current = false; }, COOLDOWN_MS);
      onSelect(next);
    };
    pill.addEventListener('wheel', handleWheel, { passive: false });
    return () => pill.removeEventListener('wheel', handleWheel);
  }, [years, active, activeIndex, onSelect]);

  return (
    <nav className="fa-pill-container" ref={pillRef} aria-label="Years">
      <div className="fa-cylinder-container">
        {years.map((year, index) => {
          const offset = index - activeIndex;
          const isVisible = Math.abs(offset) <= 2;
          return (
            <button
              key={year}
              type="button"
              className="fa-cylinder-item"
              tabIndex={Math.abs(offset) < 2 ? undefined : -1}
              aria-current={offset === 0 ? 'true' : undefined}
              style={{
                transform: `rotateX(${-offset * 45}deg) translateZ(25px)`,
                opacity: isVisible ? 1 - Math.abs(offset) * 0.5 : 0,
                pointerEvents: isVisible ? 'auto' : 'none',
                color: offset === 0 ? '#ffffff' : '#888888',
              }}
              onClick={() => onSelect(year)}
            >
              {year}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default YearPill;
