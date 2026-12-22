import React, { useRef } from 'react';
import './YearWheel.css';

const STEP = 31; // degrees between two years on the drum
const SWIPE = 28; // px of sideways movement that turns it

/**
 * Phone year picker: the desktop's glass year wheel laid on its side, so more
 * than one year is in reach of a thumb. Tap a year or swipe the wheel.
 */
const YearWheel = ({ years, active, onSelect, format = (year) => year }) => {
  const startX = useRef(0);
  const activeIndex = years.indexOf(active);
  const wide = format(active).length > 4;

  const onTouchEnd = (e) => {
    const moved = startX.current - e.changedTouches[0].clientX;
    if (Math.abs(moved) < SWIPE) return;
    const next = years[activeIndex + Math.sign(moved)];
    if (next) onSelect(next);
  };

  return (
    <nav
      className={`year-wheel ${wide ? 'year-wheel--wide' : ''}`}
      aria-label="Years"
      onTouchStart={(e) => { startX.current = e.touches[0].clientX; }}
      onTouchEnd={onTouchEnd}
    >
      <div className="year-wheel-drum">
        {years.map((year, index) => {
          const offset = index - activeIndex;
          const visible = Math.abs(offset) <= 2;
          return (
            <button
              key={year}
              type="button"
              aria-current={offset === 0 ? 'true' : undefined}
              style={{
                transform: `rotateY(${offset * STEP}deg) translateZ(var(--drum))`,
                opacity: visible ? 1 - Math.abs(offset) * 0.35 : 0,
                pointerEvents: visible ? 'auto' : 'none',
              }}
              onClick={() => onSelect(year)}
            >
              {format(year)}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default YearWheel;
