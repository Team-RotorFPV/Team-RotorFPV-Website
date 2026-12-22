import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import GlassSurface from './GlassSurface';
import './MobileNav.css';

const LINKS = [
  { name: 'Home', path: '/' },
  { name: 'Drones', path: '/drones' },
  { name: 'Achievements', path: '/achievements' },
  { name: 'Gallery', path: '/gallery' },
  { name: 'Events', path: '/events' },
  { name: 'Board', path: '/board' },
  { name: 'Sponsor Us', path: '/sponsor-us' },
  { name: 'Contact', path: '/#contact' },
];

// The desktop navbar's liquid glass. `displace` blurs what is behind it: just
// enough on the bar for text not to fight the icons, more under the menu links.
const GLASS = { width: '100%', height: '100%', brightness: 50, opacity: 0.93, blur: 11, backgroundOpacity: 0.15, saturation: 1.2 };

const MobileNav = () => {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const toggleRef = useRef(null);
  const close = () => setOpen(false);

  // While the menu is open, the page behind it must not scroll or take focus.
  useEffect(() => {
    if (!open) return undefined;
    const behind = document.querySelectorAll('main, footer');
    behind.forEach((el) => { el.inert = true; });
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      behind.forEach((el) => { el.inert = false; });
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <>
      {open && <div className="mnav-scrim" onClick={close} aria-hidden="true" />}

      <header className="mnav">
        <GlassSurface {...GLASS} borderRadius={50} displace={1.8} className="mnav-glass">
          <Link to="/" className="mnav-logo" onClick={close}>
            <img src="/TRFPV_Assets/JUSTLOGO.png" alt="RotorFPV Logo" width="60" height="60" />
          </Link>
          <button
            ref={toggleRef}
            type="button"
            className="mnav-toggle"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X size={30} aria-hidden="true" /> : <Menu size={30} aria-hidden="true" />}
          </button>
        </GlassSurface>
      </header>

      <nav id="mobile-menu" className={`mnav-panel ${open ? 'open' : ''}`} aria-label="Main" inert={!open}>
        <GlassSurface {...GLASS} borderRadius={28} displace={9} className="mnav-panel-glass">
          <ul>
            {LINKS.map(({ name, path }) => (
              <li key={path}>
                <Link to={path} aria-current={pathname === path ? 'page' : undefined} onClick={close}>
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </GlassSurface>
      </nav>
    </>
  );
};

export default MobileNav;
