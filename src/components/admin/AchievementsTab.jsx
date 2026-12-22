import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, orderBy, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore';
import { Plus, Trophy } from 'lucide-react';
import { db } from '../../firebase';
import { deleteCloudinaryImage, logAdminAction } from '../../lib/adminApi';
import { cloudinaryWidth } from '../../lib/cloudinary';
import { getResult } from '../../lib/results';
import EditorPanel from './ui/EditorPanel';
import Field from './ui/Field';
import FileField from './ui/FileField';
import Row from './ui/Row';
import TabHead from './ui/TabHead';
import { confirmAction, notify, notifyError } from './ui/notify';
import useUpload from './ui/useUpload';

const EMPTY_FORM = { title: '', year: '', description: '', result: '', imageUrl: '', order: 0 };

const AchievementsTab = () => {
  const [achievements, setAchievements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null); // an id, 'new', or null
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [uploading, upload] = useUpload();

  useEffect(() => {
    const q = query(collection(db, 'achievements'), orderBy('order', 'desc'));
    const unsub = onSnapshot(q, (snapshot) => {
      setAchievements(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, (error) => {
      console.error("Error fetching admin achievements:", error);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const change = (name) => (value) => setFormData(prev => ({ ...prev, [name]: value }));

  const handleAdd = () => {
    // The newest achievement goes first.
    const highest = Math.max(-1, ...achievements.map(a => Number(a.order) || 0));
    setFormData({ ...EMPTY_FORM, year: String(new Date().getFullYear()), order: highest + 1 });
    setEditingId('new');
  };

  const handleEdit = (item) => {
    setFormData({
      title: item.title || '',
      year: item.year || '',
      description: item.description || '',
      result: item.result || '',
      imageUrl: item.images?.[0] || '',
      order: item.order || 0
    });
    setEditingId(item.id);
  };

  const handleImageUpload = async ([file]) => {
    const data = await upload(file, `achievements/${formData.title.trim().replace(/\s+/g, '-')}`);
    if (data) change('imageUrl')(data.secure_url);
  };

  const handleDelete = async (item) => {
    if (!await confirmAction({ title: `Delete ${item.title}?`, text: 'It disappears from the website, with its photo.', action: 'Delete' })) return;
    try {
      await deleteDoc(doc(db, 'achievements', item.id));
      for (const url of item.images || []) {
        await deleteCloudinaryImage(url);
      }
      await logAdminAction('DELETE', 'Achievement', `Deleted achievement: ${item.title}`);
      notify(`${item.title} deleted.`);
    } catch (error) {
      console.error("Delete Error:", error);
      notifyError('This was not deleted. You might not have permission.');
    }
  };

  const handleSave = async () => {
    const dataToSave = {
      title: formData.title,
      year: formData.year,
      description: formData.description,
      result: formData.result.trim(),
      order: Number(formData.order),
      images: formData.imageUrl ? [formData.imageUrl] : []
    };

    try {
      if (editingId === 'new') {
        await addDoc(collection(db, 'achievements'), dataToSave);
        await logAdminAction('CREATE', 'Achievement', `Created achievement: ${dataToSave.title}`);
      } else {
        const oldUrl = achievements.find(a => a.id === editingId)?.images?.[0];
        if (oldUrl && oldUrl !== formData.imageUrl) {
          await deleteCloudinaryImage(oldUrl);
        }
        await updateDoc(doc(db, 'achievements', editingId), dataToSave);
        await logAdminAction('UPDATE', 'Achievement', `Updated achievement: ${dataToSave.title}`);
      }
      notify(`${dataToSave.title} saved.`);
      return true;
    } catch (error) {
      console.error("Save Error:", error);
      notifyError('This was not saved. You might not have permission.');
      return false;
    }
  };

  const detected = getResult({ title: formData.title, description: formData.description });

  return (
    <>
      <TabHead title="Achievements" text="Every result on the Achievements page. The home page shows the latest ones." page="/achievements">
        <button type="button" className="admin-btn is-main" onClick={handleAdd}><Plus size={18} aria-hidden="true" />Add achievement</button>
      </TabHead>

      {loading ? <p className="admin-loading">Loading…</p> : achievements.length === 0 ? (
        <p className="admin-empty">No achievements yet. Add the first one.</p>
      ) : (
        <ul className="admin-list">
          {achievements.map((item) => (
            <Row
              key={item.id}
              picture={item.images?.[0] ? cloudinaryWidth(item.images[0], 300) : <Trophy size={20} aria-hidden="true" />}
              title={item.title}
              tag={item.year}
              detail={item.description}
              aside={<span className="result-text">{getResult(item)}</span>}
              onOpen={() => handleEdit(item)}
              onDelete={() => handleDelete(item)}
            />
          ))}
        </ul>
      )}

      {editingId && (
        <EditorPanel title={editingId === 'new' ? 'Add achievement' : 'Edit achievement'} value={formData} onSave={handleSave} onClose={() => setEditingId(null)} busy={uploading}>
          <Field label="Competition or event" value={formData.title} onChange={change('title')} required placeholder="Aerothon 2024" />
          <div className="admin-pair">
            <Field label="Year" value={formData.year} onChange={change('year')} required placeholder="2024" />
            <Field label="Position in the list" type="number" value={formData.order} onChange={change('order')} required hint="Higher numbers come first." />
          </div>
          <Field label="What happened" as="textarea" rows={4} value={formData.description} onChange={change('description')} required placeholder="Placed 2nd out of 40 teams at…" />
          <Field
            label="Result"
            value={formData.result}
            onChange={change('result')}
            placeholder={detected || 'No podium finish found in the text'}
            hint={detected
              ? `Shown in large letters. Leave it empty to use "${detected}", which comes from the text above.`
              : 'Shown in large letters. Leave it empty for something without a placing, such as a workshop.'}
          />
          <FileField
            label="Photo (optional)"
            value={formData.imageUrl}
            onFiles={handleImageUpload}
            onLink={change('imageUrl')}
            onRemove={formData.imageUrl ? () => change('imageUrl')('') : undefined}
            uploading={uploading}
            blocked={!formData.title.trim() && 'Fill in the name first'}
          />
        </EditorPanel>
      )}
    </>
  );
};

export default AchievementsTab;
