import React, { useState, useEffect } from 'react';
import { collection, addDoc, updateDoc, deleteDoc, doc, query, orderBy } from 'firebase/firestore';
import { db } from '../../firebase';
import { Lock, Plus, TextCursorInput } from 'lucide-react';
import { logAdminAction } from '../../lib/adminApi';
import EditorPanel from './ui/EditorPanel';
import Field from './ui/Field';
import Loading from './ui/Loading';
import listen from './ui/listen';
import Row from './ui/Row';
import Switch from './ui/Switch';
import { confirmAction, notify, notifyError } from './ui/notify';

const EMPTY_FIELD = { name: '', askOnJoin: false };

const CustomFieldsTab = () => {
  const [fields, setFields] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null); // an id, 'new', or null
  const [form, setForm] = useState(EMPTY_FIELD);

  useEffect(() => {
    const q = query(collection(db, 'custom_fields'), orderBy('name', 'asc'));
    const unsubscribe = listen(q, (snapshot) => {
      setFields(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setLoading(false);
    }, () => setLoading('failed'));
    return () => unsubscribe();
  }, []);

  const open = (id, { name, askOnJoin = false }) => {
    setForm({ name, askOnJoin });
    setEditingId(id);
  };

  const handleDelete = async ({ id, name }) => {
    if (!await confirmAction({ title: `Delete the question ${name}?`, text: 'It leaves everyone\'s profile. The answers already given stay in the database.', action: 'Delete' })) return;

    try {
      await deleteDoc(doc(db, 'custom_fields', id));
      await logAdminAction('custom_field_deleted', 'system', `Deleted dynamic field: ${name}`);
      notify(`${name} deleted.`);
    } catch (error) {
      console.error("Error deleting field:", error);
      notifyError('This was not deleted. Try again.');
    }
  };

  const handleSave = async () => {
    const data = { name: form.name.trim(), askOnJoin: form.askOnJoin };
    try {
      if (editingId === 'new') {
        await addDoc(collection(db, 'custom_fields'), data);
        await logAdminAction('custom_field_created', 'system', `Created dynamic field: ${data.name}`);
      } else {
        const oldName = fields.find(f => f.id === editingId)?.name;
        await updateDoc(doc(db, 'custom_fields', editingId), data);
        await logAdminAction('custom_field_updated', 'system', `Renamed field from ${oldName} to ${data.name}`);
      }
      notify(`${data.name} saved.`);
      return true;
    } catch (error) {
      console.error("Error saving field:", error);
      notifyError('This was not saved. Try again.');
      return false;
    }
  };

  return (
    <section className="admin-section">
      <header>
        <p>What everyone fills in on their profile, besides their name and room number.</p>
        <button type="button" className="admin-btn" onClick={() => open('new', EMPTY_FIELD)}><Plus size={18} aria-hidden="true" />Add question</button>
      </header>

      <ul className="admin-list">
        {['Name', 'Room number'].map(name => (
          <Row key={name} picture={<Lock size={18} aria-hidden="true" />} shape="round" title={name} detail="Always there" />
        ))}
        {fields.map(field => (
          <Row
            key={field.id}
            picture={<TextCursorInput size={18} aria-hidden="true" />}
            shape="round"
            title={field.name}
            detail={field.askOnJoin ? 'Also asked when someone asks to join' : 'Only on profiles'}
            onOpen={() => open(field.id, field)}
            onDelete={() => handleDelete(field)}
          />
        ))}
      </ul>
      {loading && <Loading state={loading} />}

      {editingId && (
        <EditorPanel title={editingId === 'new' ? 'Add question' : 'Edit question'} value={form} onSave={handleSave} onClose={() => setEditingId(null)}>
          <Field label="Question" value={form.name} onChange={(name) => setForm({ ...form, name })} required placeholder="Department" />
          <Switch label="Ask when someone asks to join" checked={form.askOnJoin} onChange={(askOnJoin) => setForm({ ...form, askOnJoin })} />
        </EditorPanel>
      )}
    </section>
  );
};

export default CustomFieldsTab;
