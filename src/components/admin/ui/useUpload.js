import { useState } from 'react';
import { uploadFile } from '../../../lib/adminApi';
import { notifyError } from './notify';

/**
 * [uploading, upload]. `upload(file, folder)` resolves to the server's answer,
 * or to null after telling the admin what went wrong. `send` is uploadFile
 * unless given, e.g. uploadModel.
 */
export default function useUpload() {
  const [uploading, setUploading] = useState(false);

  const upload = async (file, folder, send = uploadFile) => {
    setUploading(true);
    try {
      const { ok, data } = await send(file, folder);
      if (ok && (data.secure_url || data.url)) return data;
      notifyError(data.error || `${file.name} did not upload. Try again.`);
    } catch (error) {
      console.error('Upload error:', error);
      notifyError(`${file.name} did not upload. Check your connection and try again.`);
    } finally {
      setUploading(false);
    }
    return null;
  };

  return [uploading, upload];
}
