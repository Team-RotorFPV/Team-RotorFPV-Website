import test from 'node:test';
import assert from 'node:assert/strict';
import { homeContent, ORIGINAL_HOME } from './homeContent.js';

test('homeContent shows the originals when nothing is set', () => {
  for (const settings of [undefined, {}, { aboutUs: '  ', backgroundVideoUrl: '', photos: { build: null, fly: { url: '' } } }]) {
    const home = homeContent(settings);
    assert.equal(home.aboutUs, ORIGINAL_HOME.aboutUs);
    assert.equal(home.backgroundVideoUrl, ORIGINAL_HOME.backgroundVideoUrl);
    assert.equal(home.contactEmail, 'teamrotorfpv@vit.ac.in');
    for (const name of ['build', 'fly']) {
      assert.deepEqual(home.photos[name], { ...ORIGINAL_HOME.photos[name], isOriginal: true });
    }
  }
});

test('homeContent uses what the admin saved, and asks Cloudinary for a full-screen photo', () => {
  const home = homeContent({
    aboutUs: 'We race drones.',
    winsTitle: '2nd place',
    crashVideoUrl: 'https://example.com/dive.mp4',
    photos: { crash: { url: 'https://res.cloudinary.com/x/image/upload/c_limit,w_1200,f_auto,q_auto/v1/home/a.jpg', focus: [0.2, 0.9] } },
  });
  assert.equal(home.aboutUs, 'We race drones.');
  assert.equal(home.winsTitle, '2nd place');
  assert.equal(home.winsDetail, ORIGINAL_HOME.winsDetail);
  assert.equal(home.crashVideoUrl, 'https://example.com/dive.mp4');
  assert.deepEqual(home.photos.crash, {
    url: 'https://res.cloudinary.com/x/image/upload/c_limit,w_2200,f_auto,q_auto/v1/home/a.jpg', focus: [0.2, 0.9], isOriginal: false,
  });
});

test('homeContent lets an original photo be re-cropped, and ignores a broken crop point', () => {
  assert.deepEqual(homeContent({ photos: { fly: { url: '', focus: [0.1, 0.2] } } }).photos.fly.focus, [0.1, 0.2]);
  assert.deepEqual(homeContent({ photos: { fly: { url: '', focus: [7, 0] } } }).photos.fly.focus, ORIGINAL_HOME.photos.fly.focus);
  assert.deepEqual(homeContent({ photos: { fly: { url: 'https://example.com/a.jpg' } } }).photos.fly.focus, [0.5, 0.5]);
});

test('homeContent ignores a video link saved as the About text', () => {
  assert.equal(homeContent({ aboutUs: 'https://res.cloudinary.com/x/video/upload/a.mp4' }).aboutUs, ORIGINAL_HOME.aboutUs);
});
