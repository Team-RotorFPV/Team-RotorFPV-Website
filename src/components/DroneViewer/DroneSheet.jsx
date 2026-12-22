import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import ErrorBoundary from '../ErrorBoundary';
import './DroneSheet.css';

const DroneTouchViewer = lazy(() => import('./DroneTouchViewer'));

// Models are uploaded straight from CAD, and some are far too big to download
// and draw on a phone. Those keep their photo.
const MAX_MODEL_BYTES = 5_000_000;

const modelBytes = async (url) => {
  const response = await fetch(url, { method: 'HEAD' });
  return response.ok ? Number(response.headers.get('content-length')) : 0;
};

/** Phone view of one drone: turn it, pull it apart, and read what's on board. */
const DroneSheet = ({ drone, onClose }) => {
  const dialogRef = useRef(null);
  const apartRef = useRef(0);
  const [bytes, setBytes] = useState(null);
  const [touched, setTouched] = useState(false);
  const canShow3D = bytes > 0 && bytes <= MAX_MODEL_BYTES;
  const components = drone.components || [];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
      dialog.close();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    modelBytes(drone.modelUrl).then(
      (size) => { if (!cancelled) setBytes(size); },
      () => { if (!cancelled) setBytes(0); },
    );
    return () => { cancelled = true; };
  }, [drone.modelUrl]);

  const photo = drone.image && <img src={drone.image} alt={drone.name} />;

  return (
    <dialog ref={dialogRef} className="dsheet" aria-labelledby="dsheet-title" onCancel={onClose}>
      <div className="dsheet-bar">
        <h2 id="dsheet-title">{drone.name}</h2>
        <button type="button" className="m-glass" onClick={onClose} aria-label="Close"><X size={24} aria-hidden="true" /></button>
      </div>

      <div className="dsheet-stage" onPointerDown={() => setTouched(true)}>
        {canShow3D ? (
          <ErrorBoundary fallback={photo}>
            <Suspense fallback={<>{photo}<p className="dsheet-status" role="status">Loading 3D model…</p></>}>
              <DroneTouchViewer url={drone.modelUrl} apartRef={apartRef} autoRotate={!touched && !reduceMotion} />
            </Suspense>
          </ErrorBoundary>
        ) : photo}
      </div>

      <div className="dsheet-body">
        {canShow3D && (
          <label className="dsheet-apart m-glass">
            Pull it apart
            <input
              type="range"
              min="0"
              max="100"
              defaultValue="0"
              onInput={(e) => { apartRef.current = e.currentTarget.value / 100; }}
            />
          </label>
        )}
        {bytes > MAX_MODEL_BYTES && (
          <p className="dsheet-note m-glass">
            The 3D model of {drone.name} is {Math.round(bytes / 1e6)} MB, too heavy for most phones. Open this page on a computer to turn it around and take it apart.
          </p>
        )}
        {drone.longDescription && <p>{drone.longDescription}</p>}
        {components.length > 0 && (
          <>
            <h3>On board</h3>
            <ul>
              {components.map((part) => (
                <li key={part.nodeName} className="m-glass">
                  <h4>{part.label || part.nodeName}</h4>
                  {/* The admin marks bold text with **; the heading covers it here. */}
                  {part.description && <p>{part.description.replaceAll('**', '')}</p>}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </dialog>
  );
};

export default DroneSheet;
