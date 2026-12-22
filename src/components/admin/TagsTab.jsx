import React, { useState, useEffect } from 'react';
import { collection, addDoc, updateDoc, deleteDoc, doc, query, orderBy, getDocs, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { Plus, Tag } from 'lucide-react';
import { logAdminAction } from '../../lib/adminApi';
import { buildReadableMirrors } from '../../lib/tagGrants';
import Chips from './ui/Chips';
import EditorPanel from './ui/EditorPanel';
import Field from './ui/Field';
import Loading from './ui/Loading';
import listen from './ui/listen';
import Row from './ui/Row';
import Switch from './ui/Switch';
import { confirmAction, notify, notifyError } from './ui/notify';

const EMPTY_TAG = { name: '', isGroup: true, grantsAdmin: false, grantsSuperAdmin: false, isExMember: false, grantsTags: [] };

const TagsTab = () => {
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null); // an id, 'new', or null
  const [form, setForm] = useState(EMPTY_TAG);

  useEffect(() => {
    const q = query(collection(db, 'tags'), orderBy('name', 'asc'));
    const unsubscribe = listen(q, (snapshot) => {
      setTags(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setLoading(false);
    }, () => setLoading('failed'));
    return () => unsubscribe();
  }, []);

  const change = (name) => (value) => setForm(prev => ({ ...prev, [name]: value }));

  const open = (id, tag) => {
    setForm(Object.fromEntries(Object.entries(EMPTY_TAG).map(([key, empty]) => [key, tag[key] ?? empty])));
    setEditingId(id);
  };

  const handleDeleteTag = async (id, name) => {
    if (!await confirmAction({ title: `Delete the tag ${name}?`, text: 'Nobody can be given it any more. People who have it keep the access they already have until their tags are next saved.', action: 'Delete' })) return;

    try {
      await deleteDoc(doc(db, 'tags', id));
      await logAdminAction('tag_deleted', 'system', `Deleted tag: ${name}`);
      notify(`${name} deleted.`);
    } catch (error) {
      console.error("Error deleting tag:", error);
      notifyError('This was not deleted. Try again.');
    }
  };

  const handleSave = async () => {
    const data = { ...form, name: form.name.trim() };
    const newName = data.name;
    try {
      if (editingId === 'new') {
        await addDoc(collection(db, 'tags'), data);
        await logAdminAction('tag_created', 'system', `Created tag: ${newName}`);
        notify(`${newName} added.`);
        return true;
      }

      const id = editingId;
      const oldName = tags.find(t => t.id === id)?.name;
      await updateDoc(doc(db, 'tags', id), data);

      // Keep the human-readable `tagNames` mirror in sync on every user that
      // carries this tag, so the Firebase console never shows a stale name.
      if (newName !== oldName) {
        try {
          const updatedTags = tags.map(t => (t.id === id ? { ...t, name: newName } : t));
          const affected = await getDocs(query(collection(db, 'users'), where('tags', 'array-contains', id)));
          await Promise.all(affected.docs.map(u =>
            updateDoc(doc(db, 'users', u.id), {
              tagNames: buildReadableMirrors(u.data().tags || [], updatedTags).tagNames,
            })
          ));
        } catch (mirrorErr) {
          console.error('Failed to refresh tagNames mirrors after rename:', mirrorErr);
        }
      }

      await logAdminAction('tag_updated', 'system', `Updated tag: ${newName}`);
      notify(`${newName} saved.`);
      return true;
    } catch (error) {
      console.error("Error saving tag:", error);
      notifyError('This was not saved. Try again.');
      return false;
    }
  };

  const describe = (tag) => [
    tag.grantsSuperAdmin ? 'Super admin' : tag.grantsAdmin ? 'Admin' : 'Own profile only',
    tag.isGroup !== false && 'shown as a group',
    tag.isExMember && 'hidden from the inventory',
    tag.grantsTags?.length > 0 && `also gives ${tag.grantsTags.map(id => tags.find(t => t.id === id)?.name || id).join(' and ')}`,
  ].filter(Boolean).join(', ');

  return (
    <section className="admin-section">
      <header>
        <p>A tag puts people in a group and can give them access. Changing a tag here does not change people who already have it until their tags are saved again.</p>
        <button type="button" className="admin-btn" onClick={() => open('new', EMPTY_TAG)}><Plus size={18} aria-hidden="true" />Add tag</button>
      </header>

      {loading ? <Loading state={loading} /> : tags.length === 0 ? <p className="admin-empty">No tags yet. Add the first one.</p> : (
        <ul className="admin-list">
          {tags.map(tag => (
            <Row
              key={tag.id}
              picture={<Tag size={18} aria-hidden="true" />}
              shape="round"
              title={tag.name}
              detail={describe(tag)}
              onOpen={() => open(tag.id, tag)}
              onDelete={() => handleDeleteTag(tag.id, tag.name)}
            />
          ))}
        </ul>
      )}

      {editingId && (
        <EditorPanel title={editingId === 'new' ? 'Add tag' : 'Edit tag'} value={form} onSave={handleSave} onClose={() => setEditingId(null)}>
          <Field label="Name" value={form.name} onChange={change('name')} required placeholder="Core Team" />
          <Switch label="Admin" hint="Can change the website and read messages." checked={form.grantsAdmin} onChange={change('grantsAdmin')} />
          <Switch label="Super admin" hint="Can also change the board, the team and who has access." checked={form.grantsSuperAdmin} onChange={change('grantsSuperAdmin')} />
          <Switch label="Group" hint="Listed as a group here and in the inventory." checked={form.isGroup} onChange={change('isGroup')} />
          <Switch label="Ex-member" hint="Hides these people from the inventory." checked={form.isExMember} onChange={change('isExMember')} />
          {tags.some(t => t.id !== editingId) && (
            <Chips
              label="Also give these tags"
              options={tags.filter(t => t.id !== editingId)}
              chosen={form.grantsTags}
              onToggle={(id) => change('grantsTags')(form.grantsTags.includes(id) ? form.grantsTags.filter(other => other !== id) : [...form.grantsTags, id])}
              hint="Anyone who gets this tag gets those too."
            />
          )}
        </EditorPanel>
      )}
    </section>
  );
};

export default TagsTab;
