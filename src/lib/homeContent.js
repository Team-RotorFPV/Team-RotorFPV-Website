// Everything on the home page that the admin's Home page tab can change. The
// admin saves it in Firestore at settings/home; whatever isn't set there shows
// the original below. The page and the admin tab both read it through
// homeContent(), so they always agree.
import { cloudinaryWidth } from './cloudinary.js';

const DIR = '/TRFPV_Assets/home';

// `focus` is the point of the photo to keep on screen when it is cropped, from
// 0 to 1 across and down.
const PHOTOS = {
  build: { url: `${DIR}/build.webp`, focus: [0.45, 0.42] },
  fly: { url: `${DIR}/fly.webp`, focus: [0.5, 0.4] },
  crash: { url: `${DIR}/crash.webp`, focus: [0.55, 0.62] },
  repeat: { url: `${DIR}/repeat.webp`, focus: [0.5, 0.45] },
  wins: { url: `${DIR}/wins.webp`, focus: [0.5, 0.56] },
  about: { url: `${DIR}/team.webp`, focus: [0.5, 0.5] },
};

const TEXTS = {
  aboutUs:
    "Team Rotor FPV is VIT's premier first-person-view drone racing and engineering team. We design, build, and fly high-performance racing drones from the ground up — pushing the limits of aerodynamics, electronics, and control systems. United by a passion for flight, we compete at national and international stages while fostering hands-on technical education for the next generation of engineers.",
  winsTitle: 'Champions',
  winsDetail: 'ISDC 2026',
  contactText: 'Want to join, sponsor us, or send a meme?\nWrite to us.',
  contactEmail: 'teamrotorfpv@vit.ac.in',
};

const VIDEOS = {
  // A compressed copy of Teamvideo.mp4 without sound (8.5 MB instead of 42 MB).
  backgroundVideoUrl: '/TRFPV_Assets/Teamvideo-web.mp4',
  crashVideoUrl: `${DIR}/crash-dive.mp4`,
};

const clean = (value) => (typeof value === 'string' ? value.trim() : '');

// Old settings can hold a video link where the About text belongs.
const isMediaUrl = (value) => /res\.cloudinary\.com|\/video\/upload\/|\.(mp4|webm|mov)$/i.test(value);

const isFocus = (value) => Array.isArray(value) && value.length === 2 && value.every((n) => n >= 0 && n <= 1);

export const ORIGINAL_HOME = { photos: PHOTOS, ...TEXTS, ...VIDEOS };

/** The style that keeps a photo's focus point in view when it is cropped. */
export const cropAt = ([x, y]) => ({ objectPosition: `${x * 100}% ${y * 100}%` });

/** What the home page shows for the given settings/home document. */
export function homeContent(settings) {
  const content = { photos: {} };

  for (const [name, original] of Object.entries(PHOTOS)) {
    const saved = settings?.photos?.[name];
    const url = clean(saved?.url);
    content.photos[name] = {
      // These photos fill the screen, so ask for more than the usual 1200px.
      url: url ? cloudinaryWidth(url, 2200) : original.url,
      focus: isFocus(saved?.focus) ? saved.focus : url ? [0.5, 0.5] : original.focus,
      isOriginal: !url,
    };
  }
  for (const [key, original] of Object.entries(TEXTS)) {
    const text = clean(settings?.[key]);
    content[key] = text && !isMediaUrl(text) ? text : original;
  }
  for (const [key, original] of Object.entries(VIDEOS)) content[key] = clean(settings?.[key]) || original;

  return content;
}
