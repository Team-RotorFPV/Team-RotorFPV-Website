import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import './PhotoViewer.css';

/**
 * Full-screen gallery photos for phones. They sit side by side in a snapping
 * row, so swiping is the phone's own scrolling. A <dialog> brings Escape, focus
 * and keeping the page behind out of reach.
 */
const PhotoViewer = ({ items, startIndex, onClose }) => {
  const dialogRef = useRef(null);
  const rowRef = useRef(null);
  const [index, setIndex] = useState(startIndex);

  useEffect(() => {
    const dialog = dialogRef.current;
    const row = rowRef.current;
    dialog.showModal();
    row.scrollLeft = startIndex * row.clientWidth;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
      dialog.close();
    };
  }, [startIndex]);

  const onScroll = (e) => {
    const { scrollLeft, clientWidth } = e.currentTarget;
    setIndex(Math.round(scrollLeft / clientWidth));
  };

  return (
    <dialog ref={dialogRef} className="photo-viewer" aria-label="Photos" onCancel={onClose}>
      <div className="photo-viewer-row" ref={rowRef} onScroll={onScroll} tabIndex={0} role="group" aria-label="Swipe or use the arrow keys to change photo">
        {items.map((item, i) => (
          <div key={item.id} className="photo-viewer-slide">
            <img src={item.img} alt={`Team RotorFPV, photo ${i + 1}`} loading={Math.abs(i - startIndex) < 2 ? 'eager' : 'lazy'} decoding="async" />
          </div>
        ))}
      </div>
      <span className="photo-viewer-count m-glass" aria-live="polite">{index + 1} of {items.length}</span>
      <button type="button" className="photo-viewer-close m-glass" onClick={onClose} aria-label="Close photo">
        <X size={24} aria-hidden="true" />
      </button>
    </dialog>
  );
};

export default PhotoViewer;
