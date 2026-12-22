import React, { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigationType, Navigate } from 'react-router-dom';
import { useIsMobile } from './hooks/useIsMobile';
import Navbar from './components/Navbar';
import MobileNav from './components/MobileNav';
import Footer from './components/Footer';
import ViewDropdown from './components/ViewDropdown';
import ErrorBoundary from './components/ErrorBoundary';
import { API_URL } from './lib/apiUrl';

// The Silk background is a decorative full-screen WebGL shader that pulls in
// three.js. Lazy-load it so the 1.4 MB three chunk streams in AFTER first paint
// instead of blocking the initial render of every page.
const Silk = lazy(() => import('./components/Silk'));

// Pages are route-split so heavy dependencies (three.js, the FPV circuit) only
// download when their page is actually visited — the Home/Events/Board pages no
// longer pay for the 3D bundle on first load.
const Home = lazy(() => import('./pages/Home'));
const Achievements = lazy(() => import('./pages/Achievements'));
const Events = lazy(() => import('./pages/Events'));
const Drones = lazy(() => import('./pages/Drones'));
const Admin = lazy(() => import('./pages/Admin'));
const Gallery = lazy(() => import('./pages/Gallery'));
const Board = lazy(() => import('./pages/Board'));
const SponsorUs = lazy(() => import('./pages/SponsorUs'));
const FormalAchievements = lazy(() => import('./pages/FormalAchievements'));

// The interactive FPV experience is desktop-only — on phones it's heavy and the
// scroll-driven flight doesn't translate to touch, so we fall back to the formal
// achievements page (the default achievements view on mobile).
function InteractiveAchievementsRoute() {
  const isMobile = useIsMobile();
  if (isMobile) return <Navigate to="/achievements" replace />;
  return <Achievements />;
}

function AppContent() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const isMobile = useIsMobile();
  const isInteractiveAchievementsPage = location.pathname === '/interactive-achievements';
  // The drones runway is a full-screen scroll experience that ends on the last
  // drone; a footer below it would scroll the pinned stage away.
  const hideFooter = isInteractiveAchievementsPage || location.pathname === '/drones';

  // Record a page view on every route change. Fire-and-forget: failures never
  // affect the page. The admin dashboard is excluded so staff visits aren't
  // counted as traffic. The backend resolves the real IP + geolocation.
  useEffect(() => {
    if (location.pathname.startsWith('/admin')) return;
    fetch(`${API_URL}/api/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: location.pathname }),
      keepalive: true,
    }).catch(() => {});
  }, [location.pathname]);

  // Start a newly opened page at the top. Back/forward keeps the browser's own
  // position, and a link with a #hash is scrolled to by the page that owns it.
  useEffect(() => {
    if (navigationType !== 'POP' && !location.hash) window.scrollTo(0, 0);
  }, [location.pathname, location.hash, navigationType]);

  // The home page's video covers the background completely, so don't run the
  // shader behind it.
  const showSilk = location.pathname !== '/';

  return (
    <>
      <div className="app-background">
        {/* Only decoration: without it, the page must still show. */}
        {showSilk && (
          <ErrorBoundary fallback={<></>}>
            <Suspense fallback={null}>
              <Silk
                speed={3.7}
                scale={1}
                color="#022e5223"
                noiseIntensity={1.3}
                rotation={0}
              />
            </Suspense>
          </ErrorBoundary>
        )}
      </div>
      {isMobile ? <MobileNav /> : <Navbar />}
      <ViewDropdown />
      <main>
        <ErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={null}>
            <Routes>
              <Route path="/" element={<Home />} />
            <Route path="/gallery" element={<Gallery />} />
            <Route path="/achievements" element={<FormalAchievements />} />
            <Route path="/interactive-achievements" element={<InteractiveAchievementsRoute />} />
            <Route path="/board" element={<Board />} />
            <Route path="/sponsor-us" element={<SponsorUs />} />
            <Route path="/events" element={<Events />} />
            <Route path="/drones" element={<Drones />} />
            {/* The contact form moved to the home page; keep old links working. */}
            <Route path="/contact" element={<Navigate to="/#contact" replace />} />
            <Route path="/admin" element={<Admin />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
      {!hideFooter && <Footer />}
    </>
  );
}

function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}

export default App;
