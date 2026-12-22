import React, { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { CalendarDays, Plus, X } from 'lucide-react';
import { db } from '../../firebase';
import useEventNow from '../../hooks/useEventNow';
import { cloudinaryWidth } from '../../lib/cloudinary';
import { getEventGroups, isExternalEventUrl, validateEventSchedule } from '../../lib/eventSchedule';
import { deleteCloudinaryImage, logAdminAction, moveCloudinaryImage } from '../../lib/adminApi';
import EditorPanel from './ui/EditorPanel';
import Field from './ui/Field';
import FileField from './ui/FileField';
import Row from './ui/Row';
import Switch from './ui/Switch';
import TabHead from './ui/TabHead';
import { confirmAction, notify, notifyError } from './ui/notify';
import useUpload from './ui/useUpload';

const EMPTY_EVENT_FORM = {
  name: '',
  description: '',
  longDescription: '',
  image: '',
  galleryImages: [],
  startDate: '',
  endDate: '',
  startTime: '',
  endTime: '',
  ctaUrl: '',
  ctaLabel: 'register',
  isActive: true
};

const dayFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const formatDates = ({ startDate, endDate, startTime, endTime }) => {
  const days = [...new Set([startDate, endDate || startDate])].map((day) => new Date(`${day}T00:00:00Z`));
  return `${days[1] ? dayFormat.formatRange(days[0], days[1]) : dayFormat.format(days[0])}${startTime ? `, ${startTime} to ${endTime}` : ''}`;
};

const EventsTab = ({ user }) => {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingEventId, setEditingEventId] = useState(null); // an id, 'new', or null
  const [eventFormData, setEventFormData] = useState(EMPTY_EVENT_FORM);
  const [uploading, upload] = useUpload();
  const now = useEventNow();
  const groups = getEventGroups(events, now, { includeInactive: true });

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'events'), (snapshot) => {
      setEvents(snapshot.docs.map((eventDoc) => ({ id: eventDoc.id, ...eventDoc.data() })));
      setLoading(false);
    }, (error) => {
      console.error('Error fetching events:', error);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const change = (name) => (value) => setEventFormData((current) => ({ ...current, [name]: value }));

  const eventFolder = () => `events/${eventFormData.name.trim().replace(/\s+/g, '-')}`;

  const uploadCover = async ([file]) => {
    const data = await upload(file, eventFolder());
    if (data) change('image')(data.secure_url);
  };

  const uploadGallery = async (files) => {
    for (const file of files) {
      const data = await upload(file, `${eventFolder()}/gallery`);
      if (data) setEventFormData((current) => ({ ...current, galleryImages: [...current.galleryImages, data.secure_url] }));
    }
  };

  // A photo that was never saved can go at once; the rest go when saving.
  const removeGalleryImage = (url) => {
    change('galleryImages')(eventFormData.galleryImages.filter((image) => image !== url));
    if (!events.find((event) => event.id === editingEventId)?.galleryImages?.includes(url)) deleteCloudinaryImage(url);
  };

  const handleEventAdd = () => {
    setEventFormData(EMPTY_EVENT_FORM);
    setEditingEventId('new');
  };

  const handleEventEdit = (event) => {
    setEventFormData({
      name: event.name || '',
      description: event.description || '',
      longDescription: event.longDescription || '',
      image: event.image || '',
      galleryImages: event.galleryImages || [],
      startDate: event.startDate || '',
      endDate: event.endDate || '',
      startTime: event.startTime || '',
      endTime: event.endTime || '',
      ctaUrl: event.ctaUrl || '',
      ctaLabel: event.ctaLabel || 'register',
      isActive: event.isActive !== false
    });
    setEditingEventId(event.id);
  };

  const handleEventDelete = async (event) => {
    if (!await confirmAction({ title: `Delete ${event.name}?`, text: 'It disappears from the website, with all its photos.', action: 'Delete' })) return;
    try {
      await deleteDoc(doc(db, 'events', event.id));
      await deleteCloudinaryImage(event.image);
      for (const url of event.galleryImages || []) await deleteCloudinaryImage(url);
      await logAdminAction('DELETE', 'Event', `Deleted event: ${event.name}`);
      notify(`${event.name} deleted.`);
    } catch (error) {
      console.error('Delete error:', error);
      notifyError('This was not deleted. You might not have permission.');
    }
  };

  const handleEventSave = async () => {
    if (!eventFormData.image) {
      notifyError('Add a cover photo first.');
      return false;
    }

    const data = { ...eventFormData, endDate: eventFormData.endDate || eventFormData.startDate };
    const scheduleError = validateEventSchedule(data);
    if (scheduleError) {
      notifyError(scheduleError);
      return false;
    }
    if (data.ctaUrl && !isExternalEventUrl(data.ctaUrl)) {
      notifyError('The link must begin with http:// or https://.');
      return false;
    }

    const dataToSave = {
      ...data,
      ctaUrl: data.ctaUrl.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: user.email
    };

    try {
      if (editingEventId === 'new') {
        dataToSave.createdAt = serverTimestamp();
        dataToSave.createdBy = user.email;
        await addDoc(collection(db, 'events'), dataToSave);
        await logAdminAction('CREATE', 'Event', `Created event: ${dataToSave.name}`);
      } else {
        const oldEvent = events.find((event) => event.id === editingEventId);
        await updateDoc(doc(db, 'events', editingEventId), dataToSave);
        // Only once the event no longer shows a photo can it be moved or deleted.
        if (oldEvent?.image && oldEvent.image !== dataToSave.image) {
          await deleteCloudinaryImage(oldEvent.image);
        } else if (oldEvent?.image && oldEvent.name !== dataToSave.name) {
          const image = await moveCloudinaryImage(dataToSave.image, eventFolder());
          if (image !== dataToSave.image) await updateDoc(doc(db, 'events', editingEventId), { image });
        }
        for (const url of oldEvent?.galleryImages || []) {
          if (!dataToSave.galleryImages.includes(url)) await deleteCloudinaryImage(url);
        }
        await logAdminAction('UPDATE', 'Event', `Updated event: ${dataToSave.name}`);
      }
      notify(`${dataToSave.name} saved.`);
      return true;
    } catch (error) {
      console.error('Save error:', error);
      notifyError('This was not saved. You might not have permission.');
      return false;
    }
  };

  const nameFirst = !eventFormData.name.trim() && 'Fill in the name first';

  return (
    <>
      <TabHead title="Events" text="Events move from upcoming to live to past by themselves, going by their dates in India time." page="/events">
        <button type="button" className="admin-btn is-main" onClick={handleEventAdd}><Plus size={18} aria-hidden="true" />Add event</button>
      </TabHead>

      {loading ? <p className="admin-loading">Loading…</p> : events.length === 0 && (
        <p className="admin-empty">No events yet. Add the first one.</p>
      )}
      {[['Live now', groups.ongoing], ['Upcoming', groups.upcoming], ['Past', groups.past]].map(([title, list]) => list.length > 0 && (
        <section key={title} className="admin-section">
          <h2>{title}</h2>
          <ul className="admin-list">
            {list.map((event) => (
              <Row
                key={event.id}
                picture={event.image ? cloudinaryWidth(event.image, 300) : <CalendarDays size={20} aria-hidden="true" />}
                title={event.name}
                tag={event.isActive === false && 'Hidden'}
                detail={`${formatDates(event)}${event.description ? `. ${event.description}` : ''}`}
                isHidden={event.isActive === false}
                onOpen={() => handleEventEdit(event)}
                onDelete={() => handleEventDelete(event)}
              />
            ))}
          </ul>
        </section>
      ))}

      {editingEventId && (
        <EditorPanel title={editingEventId === 'new' ? 'Add event' : 'Edit event'} value={eventFormData} onSave={handleEventSave} onClose={() => setEditingEventId(null)} busy={uploading}>
          <Field label="Name" value={eventFormData.name} onChange={change('name')} required placeholder="Gravitas Drone Race" />
          <div className="admin-pair">
            <Field label="First day" type="date" value={eventFormData.startDate} onChange={change('startDate')} required />
            <Field label="Last day" type="date" value={eventFormData.endDate} onChange={change('endDate')} min={eventFormData.startDate || undefined} hint="Leave empty for a one-day event." />
          </div>
          <div className="admin-pair">
            <Field label="Starts at" type="time" value={eventFormData.startTime} onChange={change('startTime')} />
            <Field label="Ends at" type="time" value={eventFormData.endTime} onChange={change('endTime')} hint="Leave both empty for all day." />
          </div>
          <Field label="Short description" as="textarea" rows={3} value={eventFormData.description} onChange={change('description')} hint="Shown in the list of events." />
          <Field label="Full description" as="textarea" rows={6} value={eventFormData.longDescription} onChange={change('longDescription')} hint="Shown when someone opens the event. Leave an empty line between paragraphs." />
          <FileField label="Cover photo" value={eventFormData.image} onFiles={uploadCover} onLink={change('image')} uploading={uploading} blocked={nameFirst} />
          <div className="admin-field">
            <FileField label="More photos" kind="photos" hint="Shown when someone opens the event." onFiles={uploadGallery} uploading={uploading} blocked={nameFirst} />
            {eventFormData.galleryImages.length > 0 && (
              <ul className="admin-thumbs">
                {eventFormData.galleryImages.map((url, i) => (
                  <li key={url}>
                    <img src={cloudinaryWidth(url, 300)} alt="" />
                    <button type="button" onClick={() => removeGalleryImage(url)} aria-label={`Remove photo ${i + 1}`}><X size={16} aria-hidden="true" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="admin-pair">
            <Field label="Link (optional)" type="url" value={eventFormData.ctaUrl} onChange={change('ctaUrl')} placeholder="https://…" />
            <Field label="Link button says" as="select" value={eventFormData.ctaLabel} onChange={change('ctaLabel')} disabled={!eventFormData.ctaUrl}>
              <option value="register">Register</option>
              <option value="explore">Explore</option>
            </Field>
          </div>
          <Switch label="Show on the website" checked={eventFormData.isActive} onChange={change('isActive')} />
        </EditorPanel>
      )}
    </>
  );
};

export default EventsTab;
