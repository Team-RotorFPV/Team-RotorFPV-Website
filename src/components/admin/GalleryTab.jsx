import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, orderBy, addDoc, updateDoc, deleteDoc, doc, setDoc } from 'firebase/firestore';
import { Link as LinkIcon, Trash2 } from 'lucide-react';
import { db } from '../../firebase';
import { deleteCloudinaryImage, logAdminAction } from '../../lib/adminApi';
import { cloudinaryWidth } from '../../lib/cloudinary';
import EditorPanel from './ui/EditorPanel';
import Field from './ui/Field';
import FileField from './ui/FileField';
import TabHead from './ui/TabHead';
import { confirmAction, notify, notifyError } from './ui/notify';
import useUpload from './ui/useUpload';

const EMPTY_FORM = { imgUrl: '', order: 0, originalWidth: null, originalHeight: null };

const getImageDimensions = (url) => {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.width, height: img.height });
    img.onerror = () => resolve(null);
    img.src = url;
  });
};

const GalleryTab = () => {
  const [galleryItems, setGalleryItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [galleryHeroUrl, setGalleryHeroUrl] = useState('');
  const [editingGalleryId, setEditingGalleryId] = useState(null); // an id, 'new', or null
  const [galleryFormData, setGalleryFormData] = useState(EMPTY_FORM);
  const [uploading, upload] = useUpload();
  const [uploadingHero, uploadHero] = useUpload();

  useEffect(() => {
    const qGallery = query(collection(db, 'gallery'), orderBy('order', 'desc'));
    const unsubGallery = onSnapshot(qGallery, (snapshot) => {
      setGalleryItems(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, (error) => {
      console.error("Error fetching admin gallery:", error);
      setLoading(false);
    });

    const unsubHero = onSnapshot(doc(db, 'settings', 'gallery'), (docSnap) => {
      setGalleryHeroUrl(docSnap.data()?.heroImageUrl || '');
    }, (error) => {
      console.error("Error fetching gallery settings:", error);
    });

    return () => {
      unsubGallery();
      unsubHero();
    };
  }, []);

  const highestOrder = Math.max(0, ...galleryItems.map(item => Number(item.order) || 0));

  const handleHeroImageUpload = async ([file]) => {
    const data = await uploadHero(file, 'gallery');
    if (!data) return;
    try {
      await setDoc(doc(db, 'settings', 'gallery'), { heroImageUrl: data.secure_url }, { merge: true });
      await deleteCloudinaryImage(galleryHeroUrl);
      await logAdminAction('UPDATE', 'Gallery', 'Updated Gallery Hero Image');
      notify('Opening photo saved.');
    } catch (error) {
      console.error("Save Error:", error);
      notifyError('The photo was not saved. You might not have permission.');
    }
  };

  // Photos added together keep the order they were picked in, ahead of the rest.
  const handleAddPhotos = async (files) => {
    let added = 0;
    for (const [i, file] of files.entries()) {
      const data = await upload(file, 'gallery');
      if (!data) continue;
      try {
        await addDoc(collection(db, 'gallery'), {
          img: data.secure_url,
          order: highestOrder + files.length - i,
          originalWidth: data.width || 600,
          originalHeight: data.height || 400,
          url: ""
        });
        added += 1;
      } catch (error) {
        console.error("Save Error:", error);
        notifyError(`${file.name} was not added. You might not have permission.`);
      }
    }
    if (added) {
      await logAdminAction('CREATE', 'Gallery', `Added ${added} gallery image${added > 1 ? 's' : ''}`);
      notify(added > 1 ? `${added} photos added.` : 'Photo added.');
    }
  };

  const handleGalleryReplace = async ([file]) => {
    const data = await upload(file, 'gallery');
    if (data) {
      setGalleryFormData(prev => ({ ...prev, imgUrl: data.secure_url, originalWidth: data.width, originalHeight: data.height }));
    }
  };

  const handleAddLink = () => {
    setGalleryFormData({ ...EMPTY_FORM, order: highestOrder + 1 });
    setEditingGalleryId('new');
  };

  const handleGalleryEdit = (item) => {
    setGalleryFormData({
      imgUrl: item.img || '',
      order: item.order || 0,
      originalWidth: item.originalWidth || null,
      originalHeight: item.originalHeight || null
    });
    setEditingGalleryId(item.id);
  };

  const handleGalleryDelete = async (item) => {
    if (!await confirmAction({ title: 'Delete this photo?', text: 'It disappears from the gallery.', action: 'Delete' })) return;
    try {
      await deleteDoc(doc(db, 'gallery', item.id));
      await deleteCloudinaryImage(item.img);
      await logAdminAction('DELETE', 'Gallery', 'Deleted a gallery image');
      notify('Photo deleted.');
    } catch (error) {
      console.error("Delete Error:", error);
      notifyError('This was not deleted. You might not have permission.');
    }
  };

  const handleGallerySave = async () => {
    if (!galleryFormData.imgUrl) {
      notifyError('Add a photo or a link to one first.');
      return false;
    }

    // Auto-detect dimensions if not already fetched
    let width = galleryFormData.originalWidth;
    let height = galleryFormData.originalHeight;

    if (!width || !height) {
      const dims = await getImageDimensions(galleryFormData.imgUrl);
      if (dims) {
        width = dims.width;
        height = dims.height;
      }
    }

    const dataToSave = {
      img: galleryFormData.imgUrl,
      order: Number(galleryFormData.order),
      originalWidth: width || 600,
      originalHeight: height || 400,
      url: ""
    };

    try {
      if (editingGalleryId === 'new') {
        await addDoc(collection(db, 'gallery'), dataToSave);
        await logAdminAction('CREATE', 'Gallery', 'Added new gallery image');
      } else {
        const oldItem = galleryItems.find(g => g.id === editingGalleryId);
        await updateDoc(doc(db, 'gallery', editingGalleryId), dataToSave);
        if (oldItem && oldItem.img && oldItem.img !== galleryFormData.imgUrl) {
          await deleteCloudinaryImage(oldItem.img);
        }
        await logAdminAction('UPDATE', 'Gallery', 'Updated a gallery image');
      }
      notify('Photo saved.');
      return true;
    } catch (error) {
      console.error("Save Error:", error);
      notifyError('This was not saved. You might not have permission.');
      return false;
    }
  };

  return (
    <>
      <TabHead title="Gallery" text="Photos on the Gallery page. Click one to replace it or move it." page="/gallery">
        <button type="button" className="admin-btn" onClick={handleAddLink}><LinkIcon size={16} aria-hidden="true" />Add from a link</button>
      </TabHead>

      <div className="admin-gallery-top">
        <FileField label="Add photos" kind="photos" hint="Pick as many as you like. New photos go first." onFiles={handleAddPhotos} uploading={uploading && !editingGalleryId} />
        <FileField label="Opening photo" hint="Fills the screen at the top of the Gallery page." value={galleryHeroUrl} onFiles={handleHeroImageUpload} uploading={uploadingHero} />
      </div>

      {loading ? <p className="admin-loading">Loading…</p> : galleryItems.length === 0 ? (
        <p className="admin-empty">No photos yet. Drop some in the box above.</p>
      ) : (
        <ul className="admin-photos">
          {galleryItems.map((item, i) => (
            <li key={item.id}>
              <button type="button" onClick={() => handleGalleryEdit(item)} aria-label={`Edit photo ${i + 1}`}>
                <img src={cloudinaryWidth(item.img, 500)} alt="" loading="lazy" />
              </button>
              <button type="button" className="admin-icon-btn is-danger" onClick={() => handleGalleryDelete(item)} aria-label={`Delete photo ${i + 1}`}><Trash2 size={17} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}

      {editingGalleryId && (
        <EditorPanel title={editingGalleryId === 'new' ? 'Add photo' : 'Edit photo'} value={galleryFormData} onSave={handleGallerySave} onClose={() => setEditingGalleryId(null)} busy={uploading}>
          <FileField
            label="Photo"
            value={galleryFormData.imgUrl}
            onFiles={handleGalleryReplace}
            onLink={(imgUrl) => setGalleryFormData(prev => ({ ...prev, imgUrl, originalWidth: null, originalHeight: null }))}
            uploading={uploading}
          />
          <Field label="Position in the gallery" type="number" value={galleryFormData.order} onChange={(order) => setGalleryFormData(prev => ({ ...prev, order }))} required hint="Higher numbers come first." />
        </EditorPanel>
      )}
    </>
  );
};

export default GalleryTab;
