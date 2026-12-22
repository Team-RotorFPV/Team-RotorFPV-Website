import React, { useState, useEffect } from 'react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { deleteCloudinaryImage, logAdminAction } from '../../lib/adminApi';
import { cropAt, homeContent, ORIGINAL_HOME } from '../../lib/homeContent';
import EditorPanel from './ui/EditorPanel';
import Field from './ui/Field';
import FileField from './ui/FileField';
import FocusPicker from './ui/FocusPicker';
import Loading from './ui/Loading';
import listen from './ui/listen';
import TabHead from './ui/TabHead';
import { notify, notifyError } from './ui/notify';
import useUpload from './ui/useUpload';
import './HomeSettingsTab.css';

const MAX_VIDEO_MB = 20;
const PHOTO_HINT = 'A sideways photo at least 2000 pixels wide looks best, since it fills the whole screen.';

// The shapes a photo is cropped to, for the previews in FocusPicker.
const FLIGHT_SHAPES = [{ name: 'Wide screen', ratio: 2 }, { name: 'Through a gate', ratio: 0.8 }];
const ABOUT_SHAPES = [{ name: 'Beside the text', ratio: 4 / 3 }];

// Everything that can be edited. A part has a photo, a video, or lines of text,
// or several of these. Each is saved under the name lib/homeContent.js reads.
const PARTS = {
  build: { name: 'Build photo', photo: 'build', photoHint: PHOTO_HINT },
  fly: { name: 'Fly photo', photo: 'fly', photoHint: PHOTO_HINT },
  crash: { name: 'Crash photo', photo: 'crash', photoHint: PHOTO_HINT },
  repeat: { name: 'Repeat photo', photo: 'repeat', photoHint: PHOTO_HINT },
  wins: {
    name: 'Our wins',
    photo: 'wins',
    photoHint: PHOTO_HINT,
    texts: [{ key: 'winsTitle', label: 'Result on the photo' }, { key: 'winsDetail', label: 'Competition on the photo' }],
  },
  crashVideo: { name: 'Crash clip', video: 'crashVideoUrl', videoHint: `Plays through the gate just before the Crash photo. Sound is off. Up to ${MAX_VIDEO_MB} MB, and shorter is better.` },
  background: {
    name: 'Background video',
    video: 'backgroundVideoUrl',
    videoHint: `Plays behind everything below the flight. On phones it also replaces the short clip at the top. Sound is off. Keep it under 10 MB so the page opens fast; ${MAX_VIDEO_MB} MB is the most it can be.`,
  },
  about: { name: 'About us', photo: 'about', photoHint: 'Shown beside the text on computers.', texts: [{ key: 'aboutUs', label: 'Text', rows: 9, hint: 'Start a new line for a new paragraph. Leave it empty to use the original text.' }] },
  contact: { name: 'Contact', texts: [{ key: 'contactText', label: 'Text', rows: 3 }, { key: 'contactEmail', label: 'Email', type: 'email' }] },
};

// The flight, in order. The light is the one on the gate that leads to the photo.
const FLIGHT = [
  { part: 'build', word: 'Build', light: '#e2e8f0' },
  { part: 'fly', word: 'Fly', light: '#38bdf8' },
  { part: 'crash', word: 'Crash', light: '#4ade80' },
  { part: 'repeat', word: 'Repeat', light: '#f43f5e' },
  { part: 'wins', word: 'Our wins', light: '#fbbf24' },
];

const HomeSettingsTab = ({ user, onOpenTab }) => {
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);
  const [uploading, upload] = useUpload();
  const home = homeContent(settings);

  useEffect(() => listen(doc(db, 'settings', 'home'), (snapshot) => {
    setSettings(snapshot.data() || {});
    setLoading(false);
  }, () => setLoading('failed')), []);

  const change = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const open = (name) => {
    const part = PARTS[name];
    const values = {};
    if (part.photo) {
      values.photo = settings.photos?.[part.photo]?.url || '';
      values.focus = home.photos[part.photo].focus;
    }
    if (part.video) values.video = settings[part.video] || '';
    for (const { key } of part.texts || []) values[key] = home[key];
    setForm(values);
    setEditing(name);
  };

  const uploadPhoto = async ([file]) => {
    const data = await upload(file, 'home');
    if (data) setForm((prev) => ({ ...prev, photo: data.secure_url, focus: [0.5, 0.5] }));
  };

  const uploadVideo = async ([file]) => {
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      notifyError(`That video is ${Math.round(file.size / 1024 / 1024)} MB. The most is ${MAX_VIDEO_MB} MB, so make it shorter or smaller first.`);
      return;
    }
    const data = await upload(file, 'home');
    if (data) change('video', data.secure_url);
  };

  const save = async () => {
    const part = PARTS[editing];
    const changes = {};
    const replaced = [];
    if (part.photo) {
      const old = settings.photos?.[part.photo]?.url;
      changes.photos = { [part.photo]: { url: form.photo.trim(), focus: form.focus } };
      if (old !== form.photo.trim()) replaced.push(old);
    }
    if (part.video) {
      changes[part.video] = form.video.trim();
      if (settings[part.video] !== form.video.trim()) replaced.push(settings[part.video]);
    }
    // Text left as it was, or emptied, goes back to following the original.
    for (const { key } of part.texts || []) changes[key] = form[key].trim() === ORIGINAL_HOME[key] ? '' : form[key].trim();

    try {
      await setDoc(doc(db, 'settings', 'home'), { ...changes, updatedAt: serverTimestamp(), updatedBy: user.email }, { merge: true });
    } catch (error) {
      console.error('Error saving home settings:', error);
      notifyError('This was not saved. You might not have permission.');
      return false;
    }
    // Only what was uploaded here: a pasted link can belong to another page.
    for (const url of replaced) if (url?.includes('/home/')) await deleteCloudinaryImage(url);
    await logAdminAction('UPDATE', 'HomeSettings', `Updated ${part.name}`);
    notify('Saved. The home page shows it now.');
    return true;
  };

  const part = PARTS[editing];
  const head = <TabHead title="Home page" text="The page from top to bottom. Click any part to change it." page="/" />;

  // Not the originals: they look like what is saved, and could be saved over it.
  if (loading) return <>{head}<Loading state={loading} /></>;

  return (
    <>
      {head}

      <section className="admin-section">
        <h2>The flight</h2>
        <p>Visitors on a computer fly through these photos as they scroll.</p>
        <div className="admin-flight">
          {FLIGHT.map(({ part: name, word, light }) => {
            const photo = home.photos[name];
            return (
              <button key={name} type="button" className="admin-shot" style={{ '--light': light }} onClick={() => open(name)}>
                <img src={photo.url} alt="" style={cropAt(photo.focus)} />
                <strong>{word}</strong>
                <span>{name === 'wins' ? `${home.winsTitle}, ${home.winsDetail}` : 'Change photo'}</span>
              </button>
            );
          })}
        </div>
        <p>
          The results listed beside the last photo come from <button type="button" className="admin-link" onClick={() => onOpenTab('achievements')}>Achievements</button>.
        </p>
      </section>

      <section className="admin-section">
        <h2>Videos</h2>
        <div className="admin-parts">
          <button type="button" className="admin-part admin-glass" onClick={() => open('background')}>
            <video key={home.backgroundVideoUrl} src={home.backgroundVideoUrl} muted loop autoPlay playsInline />
            <span><strong>Background video</strong>Behind everything below the flight</span>
          </button>
          <button type="button" className="admin-part admin-glass" onClick={() => open('crashVideo')}>
            <video key={home.crashVideoUrl} src={home.crashVideoUrl} muted loop autoPlay playsInline />
            <span><strong>Crash clip</strong>Plays through the gate before the crash</span>
          </button>
        </div>
      </section>

      <section className="admin-section">
        <h2>About us and contact</h2>
        <div className="admin-parts">
          <button type="button" className="admin-part admin-glass" onClick={() => open('about')}>
            <img src={home.photos.about.url} alt="" style={cropAt(home.photos.about.focus)} />
            <span><strong>About us</strong><span className="admin-part-text">{home.aboutUs}</span></span>
          </button>
          <button type="button" className="admin-part admin-glass" onClick={() => open('contact')}>
            <span><strong>Contact</strong><span className="admin-part-text">{home.contactText}</span>{home.contactEmail}</span>
          </button>
        </div>
      </section>

      {settings.updatedAt?.toDate && (
        <p className="admin-hint">Last changed {settings.updatedAt.toDate().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}{settings.updatedBy && ` by ${settings.updatedBy}`}.</p>
      )}

      {part && (
        <EditorPanel title={part.name} value={form} onSave={save} onClose={() => setEditing(null)} busy={uploading}>
          {part.photo && (
            <>
              <FileField
                label="Photo"
                hint={part.photoHint}
                value={form.photo || ORIGINAL_HOME.photos[part.photo].url}
                onFiles={uploadPhoto}
                onLink={(url) => change('photo', url)}
                onRemove={form.photo ? () => setForm((prev) => ({ ...prev, photo: '', focus: ORIGINAL_HOME.photos[part.photo].focus })) : undefined}
                removeLabel="Go back to the original photo"
                uploading={uploading}
              />
              <FocusPicker src={form.photo || ORIGINAL_HOME.photos[part.photo].url} value={form.focus} onChange={(focus) => change('focus', focus)} shapes={editing === 'about' ? ABOUT_SHAPES : FLIGHT_SHAPES} />
            </>
          )}
          {part.video && (
            <FileField
              label="Video"
              kind="video"
              hint={part.videoHint}
              value={form.video || ORIGINAL_HOME[part.video]}
              onFiles={uploadVideo}
              onLink={(url) => change('video', url)}
              onRemove={form.video ? () => change('video', '') : undefined}
              removeLabel="Go back to the original video"
              uploading={uploading}
            />
          )}
          {part.texts?.map(({ key, label, hint, rows, type }) => (
            <Field
              key={key}
              label={label}
              hint={hint}
              as={rows ? 'textarea' : 'input'}
              rows={rows}
              type={type}
              value={form[key]}
              onChange={(value) => change(key, value)}
              placeholder={ORIGINAL_HOME[key]}
            />
          ))}
        </EditorPanel>
      )}
    </>
  );
};

export default HomeSettingsTab;
