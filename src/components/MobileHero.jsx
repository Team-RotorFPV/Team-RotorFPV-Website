import React, { useEffect, useRef, useState } from 'react';
import VariableProximity from './VariableProximity';
import './MobileHero.css';

const REEL = '/TRFPV_Assets/hero-reel-mobile.mp4';
const POSTER = '/TRFPV_Assets/hero-reel-mobile.jpg';

// The reel is four clips of BEAT seconds each, one per word of the motto.
const WORD_COUNT = 4;
const BEAT = 2.6;
const CRASH = 2;
// How far into the crash clip the drone hits the ground and the feed drops out.
const SIGNAL_LOST = 1.75;

const STATIC_W = 130;
const STATIC_H = 280;
const STATIC_FRAME_MS = 60;

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Analog video noise: grey snow with a few brighter tearing lines.
function paintStatic(ctx, image) {
  const { data } = image;
  for (let y = 0; y < STATIC_H; y++) {
    const tear = Math.random() < 0.04 ? 80 : 0;
    for (let x = 0; x < STATIC_W; x++) {
      const i = (y * STATIC_W + x) * 4;
      const v = 30 + Math.random() * 130 + tear;
      data[i] = v;
      data[i + 1] = v + 6;
      data[i + 2] = v + 14;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

/**
 * Phone home page hero: the desktop's motto over the page's fixed video. A
 * phone has no cursor to swell the letters, so the swell flies through each
 * word while that word's clip plays. A finger on the screen takes it over.
 *
 * `videoSrc` is the video set in the admin, if there is one; it replaces the
 * reel. `heroRef` and `children` (the event ticker) come from the page.
 */
const MobileHero = ({ videoSrc, onVideoError, heroRef, children }) => {
  const videoRef = useRef(null);
  const staticRef = useRef(null);
  const quoteRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const touchingRef = useRef(false);
  const [signalLost, setSignalLost] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    const ctx = staticRef.current?.getContext('2d');
    const words = quoteRef.current?.querySelectorAll('.word, .highlight');
    if (!playing || !video || !ctx || !words) return undefined;
    const image = ctx.createImageData(STATIC_W, STATIC_H);
    let raf = 0;
    let painted = 0;
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const inView = window.scrollY < window.innerHeight * 0.6;
      const t = video.currentTime;
      const current = Math.floor(t / BEAT) % WORD_COUNT;
      const lost = inView && current === CRASH && t % BEAT > SIGNAL_LOST;
      setSignalLost(lost);
      if (!inView) return;

      if (lost && now - painted > STATIC_FRAME_MS) {
        paintStatic(ctx, image);
        painted = now;
      }

      if (!touchingRef.current) {
        const hero = heroRef.current.getBoundingClientRect();
        const word = words[current].getBoundingClientRect();
        const across = 0.1 + 0.8 * ((t % BEAT) / BEAT);
        const { x, y } = pointerRef.current;
        pointerRef.current = {
          x: x + (word.left - hero.left + word.width * across - x) * 0.12,
          y: y + (word.top - hero.top + word.height / 2 - y) * 0.12,
        };
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, heroRef]);

  // Chrome can start an autoplaying video without a `play` event, so read the
  // state from the video instead of trusting any one event.
  const syncPlaying = (e) => setPlaying(!e.currentTarget.paused);
  const setTouching = (touching) => { touchingRef.current = touching; };

  return (
    <div
      className="home-container"
      ref={heroRef}
      onTouchStart={() => setTouching(true)}
      onTouchEnd={() => setTouching(false)}
      onTouchCancel={() => setTouching(false)}
    >
      <div className="video-background">
        <video
          key={videoSrc || REEL}
          ref={videoRef}
          src={videoSrc || REEL}
          poster={videoSrc ? undefined : POSTER}
          autoPlay={!prefersReducedMotion()}
          loop
          muted
          playsInline
          onPlaying={syncPlaying}
          onTimeUpdate={syncPlaying}
          onPause={syncPlaying}
          onError={onVideoError}
        />
        <canvas
          ref={staticRef}
          className={`mhero-static ${signalLost ? 'is-on' : ''}`}
          width={STATIC_W}
          height={STATIC_H}
          aria-hidden="true"
        />
        <div className="video-overlay" />
      </div>

      {children}

      <div className="hero-content">
        <h1 className={`brand-font hero-quote ${signalLost ? 'is-crashed' : ''}`} ref={quoteRef}>
          <VariableProximity
            label='"Build . Fly . Crash . Repeat"'
            fromFontVariationSettings="'wght' 200, 'opsz' 9"
            toFontVariationSettings="'wght' 700, 'opsz' 40"
            containerRef={heroRef}
            positionRef={pointerRef}
            radius={130}
            falloff="exponential"
          />
        </h1>
      </div>
    </div>
  );
};

export default MobileHero;
