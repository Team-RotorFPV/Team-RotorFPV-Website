import React, { useState, useEffect, useMemo, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { collection, query, orderBy, onSnapshot, doc } from 'firebase/firestore';
import { db } from '../firebase';
import Masonry from '../components/Masonry';
import ScrollFloat from '../components/ScrollFloat';
import PhotoViewer from '../components/PhotoViewer';
import Seo from '../components/Seo';
import { useIsMobile } from '../hooks/useIsMobile';
import { cloudinaryWidth } from '../lib/cloudinary';
import './Gallery.css';

gsap.registerPlugin(ScrollTrigger);

const Gallery = () => {
  const [galleryItems, setGalleryItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [heroImgUrl, setHeroImgUrl] = useState(null);
  const [loadingHero, setLoadingHero] = useState(true);
  const isMobile = useIsMobile();

  // The grid waits for every photo to load, so phones get smaller copies.
  const gridItems = useMemo(
    () => (isMobile ? galleryItems.map((item) => ({ ...item, img: cloudinaryWidth(item.img, 500) })) : galleryItems),
    [galleryItems, isMobile],
  );

  const wrapperRef = useRef(null);
  const heroImgRef = useRef(null);
  const heroTextRef = useRef(null);
  const galleryContentRef = useRef(null);

  useLayoutEffect(() => {
    if (loadingHero) return;
    // The hero image is optional (none set in the admin); the rest must exist.
    if (!wrapperRef.current || !heroTextRef.current || !galleryContentRef.current) return;

    let ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: wrapperRef.current,
          start: 'top top',
          end: '+=400vh',
          scrub: true,
          pin: true,
          anticipatePin: 1,
        }
      });

      if (heroImgRef.current) {
        tl.to(heroImgRef.current, {
          scale: 1.1,
          opacity: 0,
          filter: 'blur(10px)',
          ease: 'none',
          duration: 1
        }, 0);
      }
      // The dark foot behind the title on phones (Gallery.css) goes with it.
      tl.fromTo(wrapperRef.current, { '--gallery-hero-shade': 1 }, { '--gallery-hero-shade': 0, ease: 'none', duration: 1 }, 0);
      // Fade the hero text (title + scroll hint) in sync with the image
      tl.to(heroTextRef.current, {
        opacity: 0,
        ease: 'none',
        duration: 1
      }, 0)
      .fromTo(galleryContentRef.current, {
        autoAlpha: 0,
        scale: 0.95,
        pointerEvents: 'none',
      }, {
        autoAlpha: 1,
        scale: 1,
        ease: 'power1.out',
        duration: 1
      }, 0)
      // Only allow clicks on the grid once it has substantially appeared,
      // so you can't click hidden images through the hero photo.
      .set(galleryContentRef.current, { pointerEvents: 'auto' }, 0.85);

    }, wrapperRef.current);

    return () => ctx.revert();
  }, [loadingHero]);

  const handleMasonryLayoutComplete = React.useCallback(() => {
    ScrollTrigger.refresh();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'gallery'), orderBy('order', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setGalleryItems(data);
      setLoadError(false);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching gallery:", error);
      setLoadError(true);
      setLoading(false);
    });

    const heroUnsubscribe = onSnapshot(doc(db, 'settings', 'gallery'), (docSnap) => {
      // The hero image is set in the admin; without one the hero shows no image.
      setHeroImgUrl(docSnap.exists() ? docSnap.data().heroImageUrl || null : null);
      setLoadingHero(false);
    }, () => {
      setHeroImgUrl(null);
      setLoadingHero(false);
    });

    return () => {
      unsubscribe();
      heroUnsubscribe();
    };
  }, []);

  // The phone's viewer closes on Escape by itself.
  useEffect(() => {
    if (!selectedImage || isMobile) return undefined;
    const onKeyDown = (e) => { if (e.key === 'Escape') setSelectedImage(null); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedImage, isMobile]);

  if (loadingHero) {
    return <div className="gallery-page" style={{ height: '100vh' }}></div>;
  }

  return (
    <div className="gallery-page">
      <Seo description="Photos from Team RotorFPV — our drones, builds, competitions, and team moments at VIT." />
      <div className="gallery-transition-wrapper" ref={wrapperRef}>
        
        {/* Hero Section */}
        <div className="gallery-hero">
          {heroImgUrl && (
            <img
              ref={heroImgRef}
              src={heroImgUrl}
              alt="Team Rotor FPV"
              className="gallery-hero-img"
            />
          )}
          <div className="gallery-hero-text" ref={heroTextRef}>
            <ScrollFloat triggerRef={wrapperRef} scrollStart="top top" scrollEnd="+=400vh">
              Gallery
            </ScrollFloat>
            <div className="gallery-hero-scroll">
              <span className="arrow">↓</span> Scroll to Explore
            </div>
          </div>
        </div>

        {/* Gallery Content */}
        <div className="gallery-container" ref={galleryContentRef}>
          {loading ? (
            <div style={{ color: 'white', textAlign: 'center', marginTop: '50px' }}>Loading gallery...</div>
          ) : galleryItems.length > 0 ? (
            <Masonry
              items={gridItems}
              ease="power3.out"
              duration={0.6}
              stagger={0.05}
              animateFrom="bottom"
              scaleOnHover={true}
              hoverScale={0.95}
              blurToFocus={true}
              colorShiftOnHover={false}
              onImageClick={setSelectedImage}
              onLayoutComplete={handleMasonryLayoutComplete}
            />
          ) : loadError ? (
            <div style={{ color: 'white', textAlign: 'center', marginTop: '50px' }}>Couldn't load the gallery. Please refresh to try again.</div>
          ) : (
            <div style={{ color: 'white', textAlign: 'center', marginTop: '50px' }}>No gallery images available yet.</div>
          )}
        </div>
      </div>

      {selectedImage && isMobile && (
        <PhotoViewer
          items={galleryItems}
          startIndex={galleryItems.findIndex((item) => item.id === selectedImage.id)}
          onClose={() => setSelectedImage(null)}
        />
      )}

      {/* Lightbox Modal */}
      {selectedImage && !isMobile && createPortal(
        <div className="gallery-lightbox" onClick={() => setSelectedImage(null)}>
          <button className="gallery-lightbox-close" onClick={() => setSelectedImage(null)}>
            &times;
          </button>
          <img 
            src={selectedImage.img} 
            alt="Enlarged gallery view" 
            onClick={(e) => e.stopPropagation()} 
          />
        </div>,
        document.body
      )}
    </div>
  );
};

export default Gallery;
