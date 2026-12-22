import React, { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { useLocation } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { db } from '../firebase';
import ShinyText from '../components/ShinyText';
import Seo from '../components/Seo';
import useEventNow from '../hooks/useEventNow';
import { getEventCallToAction, getEventGroups, getEventLifecycle } from '../lib/eventSchedule';
import './Events.css';

const formatDate = (value, options = { day: 'numeric', month: 'short', year: 'numeric' }) => new Intl.DateTimeFormat('en-IN', {
  timeZone: 'UTC',
  ...options
}).format(new Date(`${value}T00:00:00Z`));

// "18", "18–20"; the month goes with it as "September 2026" or "Sept – Oct 2026".
const formatDays = ({ startDate, endDate = startDate }) => {
  const [first, last] = [startDate, endDate || startDate].map((date) => formatDate(date, { day: 'numeric' }));
  return !endDate || startDate === endDate ? first : `${first}–${last}`;
};

const formatMonth = ({ startDate, endDate }) => {
  const end = endDate || startDate;
  if (startDate.slice(0, 7) === end.slice(0, 7)) return formatDate(startDate, { month: 'long', year: 'numeric' });
  return `${formatDate(startDate, { month: 'short' })} – ${formatDate(end, { month: 'short', year: 'numeric' })}`;
};

const formatTimeRange = (event) => (event.startTime && event.endTime
  ? `${event.startTime} – ${event.endTime} IST`
  : 'All day');

// Event Schedules are India-local, so pin the offset when turning one into an instant.
const scheduleInstant = (date, time) => new Date(`${date}T${time}:00+05:30`);

const formatCountdown = (target, now) => {
  const totalSeconds = Math.max(0, Math.floor((target - now) / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  return `${hours}h ${minutes}m ${totalSeconds % 60}s`;
};

const getCountdown = (event, lifecycle) => {
  if (lifecycle === 'upcoming') {
    return { label: 'Starts in', target: scheduleInstant(event.startDate, event.startTime || '00:00') };
  }
  if (lifecycle === 'ongoing') {
    return { label: 'Live now, ends in', target: scheduleInstant(event.endDate || event.startDate, event.endTime || '23:59') };
  }
  return null;
};

// The only part of the page that changes every second, so it keeps its own
// clock and re-renders alone (the page itself ticks once a minute).
const LiveCountdown = ({ target }) => {
  const now = useEventNow(1000);
  return formatCountdown(target, now);
};

// How long until it starts or ends. Nothing for past events: their date says it.
const EventStatus = ({ event, lifecycle }) => {
  const countdown = getCountdown(event, lifecycle);
  return countdown && (
    <p className={`event-status ${lifecycle}`}>
      {countdown.label} <strong><LiveCountdown target={countdown.target} /></strong>
    </p>
  );
};

// Posters often carry their own text, so show them uncropped over a blurred copy.
const EventPoster = ({ src, alt, className = '' }) => (
  <div className={`event-poster ${className}`}>
    <div className="event-poster-backdrop" style={{ backgroundImage: `url("${src}")` }} aria-hidden="true" />
    <img src={src} alt={alt} className="event-poster-image" loading="lazy" decoding="async" />
  </div>
);

const EventCallToAction = ({ callToAction }) => callToAction && (
  <a className="event-cta" href={callToAction.url} target="_blank" rel="noopener noreferrer">
    {callToAction.label}
    <ArrowUpRight size={16} aria-hidden="true" />
  </a>
);

// The date as large outlined digits, like the years on the achievements page.
const EventDate = ({ event }) => (
  <p className="event-date">
    <span className="event-days">{formatDays(event)}</span>
    <span>
      {formatMonth(event)}
      <br />
      {formatTimeRange(event)}
    </span>
  </p>
);

// As large as its column and two thirds of the screen allow, whatever its shape.
const sizePoster = ({ currentTarget: img }) => {
  img.style.width = `min(100%, ${(66 * img.naturalWidth) / img.naturalHeight}vh)`;
};

const LeadEvent = ({ event, lifecycle, now, onClick, highlighted }) => (
  <article id={`event-${event.id}`} className={`event-lead ${highlighted ? 'event-highlighted' : ''}`}>
    <button type="button" className="event-lead-poster" onClick={onClick} aria-label={`View details for ${event.name}`}>
      <img src={event.image} alt={event.name} decoding="async" onLoad={sizePoster} />
    </button>
    <div className="event-lead-body">
      {lifecycle === 'past' ? <p className="event-status">Our latest event</p> : <EventStatus event={event} lifecycle={lifecycle} />}
      <EventDate event={event} />
      <h3>{event.name}</h3>
      {event.description && <p className="event-lead-desc">{event.description}</p>}
      <div className="event-actions">
        <EventCallToAction callToAction={getEventCallToAction(event, now)} />
        <button type="button" className="event-details-link" onClick={onClick}>Photos and details</button>
      </div>
    </div>
  </article>
);

const EventRow = ({ event, lifecycle, now, onClick, highlighted }) => (
  <article id={`event-${event.id}`} className={`event-row m-glass ${highlighted ? 'event-highlighted' : ''}`}>
    <EventDate event={event} />
    <div>
      <h3>{event.name}</h3>
      <EventStatus event={event} lifecycle={lifecycle} />
    </div>
    <div className="event-actions">
      <button type="button" className="event-details-link" onClick={onClick}>Details</button>
      <EventCallToAction callToAction={getEventCallToAction(event, now)} />
    </div>
  </article>
);

const PastEvent = ({ event, onClick, highlighted }) => (
  <article id={`event-${event.id}`} className={`event-past ${highlighted ? 'event-highlighted' : ''}`}>
    <button type="button" onClick={onClick} aria-label={`View details for ${event.name}`}>
      <EventPoster src={event.image} alt="" />
      <h3>{event.name}</h3>
      <p>{formatDays(event)} {formatMonth(event)}</p>
    </button>
  </article>
);

const EventModal = ({ event, lifecycle, now, onClose }) => {
  const [index, setIndex] = useState(0);
  const images = [...new Set([event.image, ...(event.galleryImages || [])].filter(Boolean))];
  const longDesc = event.longDescription?.trim() ? event.longDescription : (event.description || '');
  const callToAction = getEventCallToAction(event, now);

  useEffect(() => {
    const onKey = (keyEvent) => {
      if (keyEvent.key === 'Escape') onClose();
      else if (keyEvent.key === 'ArrowRight') setIndex((current) => (current + 1) % images.length);
      else if (keyEvent.key === 'ArrowLeft') setIndex((current) => (current - 1 + images.length) % images.length);
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [images.length, onClose]);

  const go = (direction) => setIndex((current) => (current + direction + images.length) % images.length);

  return (
    <div className="event-modal-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label={event.name}>
      <div className="event-modal" onClick={(clickEvent) => clickEvent.stopPropagation()}>
        <button className="event-modal-close" onClick={onClose} aria-label="Close"><X size={20} /></button>
        <div className="event-modal-gallery">
          {images.map((source, imageIndex) => (
            <div key={source} className={`event-modal-slide ${imageIndex === index ? 'active' : ''}`}>
              <EventPoster src={source} alt={`${event.name} ${imageIndex + 1}`} />
            </div>
          ))}
          {images.length > 1 && (
            <>
              <button className="gallery-nav prev" onClick={() => go(-1)} aria-label="Previous image"><ChevronLeft size={22} /></button>
              <button className="gallery-nav next" onClick={() => go(1)} aria-label="Next image"><ChevronRight size={22} /></button>
              <span className="gallery-counter">{index + 1} / {images.length}</span>
            </>
          )}
        </div>
        {images.length > 1 && (
          <div className="event-modal-thumbs">
            {images.map((source, imageIndex) => (
              <button
                key={source}
                className={`event-modal-thumb ${imageIndex === index ? 'active' : ''}`}
                onClick={() => setIndex(imageIndex)}
                aria-label={`Go to image ${imageIndex + 1}`}
              >
                <img src={source} alt="" loading="lazy" decoding="async" />
              </button>
            ))}
          </div>
        )}
        <div className="event-modal-body">
          <EventStatus event={event} lifecycle={lifecycle} />
          <h3 className="event-modal-title">{event.name}</h3>
          <EventDate event={event} />
          <div className="event-modal-text">
            {longDesc.split('\n').filter((line) => line.trim() !== '').map((line, lineIndex) => (
              <p key={lineIndex} className="event-modal-desc">{line}</p>
            ))}
          </div>
          {callToAction && <div className="event-actions"><EventCallToAction callToAction={callToAction} /></div>}
        </div>
      </div>
    </div>
  );
};

const Events = () => {
  const [events, setEvents] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [highlightedEventId, setHighlightedEventId] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const now = useEventNow();
  const location = useLocation();
  const highlightTimerRef = useRef(null);
  const groups = getEventGroups(events, now);
  const selectedLifecycle = selectedEvent ? getEventLifecycle(selectedEvent, now) : null;

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'events'), (snapshot) => {
      setEvents(snapshot.docs.map((eventDoc) => ({ id: eventDoc.id, ...eventDoc.data() })));
      setLoadError(false);
      setLoaded(true);
    }, (error) => {
      console.error('Error fetching events:', error);
      setLoadError(true);
      setLoaded(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const eventId = new URLSearchParams(location.search).get('event');
    if (!eventId || !events.some((event) => event.id === eventId)) return undefined;

    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`event-${eventId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedEventId(eventId);
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = window.setTimeout(() => setHighlightedEventId(null), 2400);
    });

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(highlightTimerRef.current);
    };
  }, [events, location.search]);

  // One event leads the page: the one that is live, else the next one, else the
  // latest. The rest go below it.
  const current = [...groups.ongoing, ...groups.upcoming];
  const [lead, ...others] = [...current, ...groups.past];
  const more = others.filter((event) => current.includes(event));
  const past = others.filter((event) => !current.includes(event));
  const cardProps = (event) => ({
    event,
    now,
    lifecycle: getEventLifecycle(event, now),
    onClick: () => setSelectedEvent(event),
    highlighted: event.id === highlightedEventId,
  });

  return (
    <div className="events-page">
      <Seo description="Ongoing, upcoming, and past events from Team RotorFPV — drone racing competitions, workshops, and showcases at VIT." />
      <div className="events-content">
        <h2 className="events-title"><ShinyText text="Events" speed={3} /></h2>
        {loaded && current.length === 0 && (
          <p className="events-note">
            {loadError ? "Couldn't load the events. Refresh the page to try again." : 'Nothing is scheduled right now. The next event will show up here.'}
          </p>
        )}

        {!loaded && <div className="event-lead event-lead-loading" aria-hidden="true"><div className="event-lead-poster" /></div>}

        {lead && <LeadEvent key={lead.id} {...cardProps(lead)} />}

        {more.length > 0 && (
          <section aria-labelledby="more-events">
            <h2 id="more-events" className="events-subheading">Also coming up</h2>
            {more.map((event) => <EventRow key={event.id} {...cardProps(event)} />)}
          </section>
        )}

        {past.length > 0 && (
          <section aria-labelledby="past-events">
            <h2 id="past-events" className="events-subheading">{current.length > 0 ? 'Past events' : 'Before that'}</h2>
            <div className="events-past">
              {past.map((event) => <PastEvent key={event.id} {...cardProps(event)} />)}
            </div>
          </section>
        )}
      </div>
      {selectedEvent && selectedLifecycle && <EventModal event={selectedEvent} lifecycle={selectedLifecycle} now={now} onClose={() => setSelectedEvent(null)} />}
    </div>
  );
};

export default Events;
