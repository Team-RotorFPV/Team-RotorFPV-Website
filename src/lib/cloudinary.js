// Uploads are stored with a 1200px delivery width. Phones show most images far
// smaller than that, so ask Cloudinary for a narrower copy. Any other URL is
// returned unchanged.
export const cloudinaryWidth = (url, width) =>
  (typeof url === 'string' ? url.replace('/c_limit,w_1200,', `/c_limit,w_${width},`) : url);
