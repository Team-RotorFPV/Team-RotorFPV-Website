import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { API_URL } from '../lib/apiUrl';
import Field from './admin/ui/Field';

const JoinRequestForm = ({ onCancel, onSuccess }) => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    customFields: {}
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [askOnJoinFields, setAskOnJoinFields] = useState([]);

  useEffect(() => {
    const q = query(collection(db, 'custom_fields'), where('askOnJoin', '==', true));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setAskOnJoinFields(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => unsubscribe();
  }, []);

  const handleCustomFieldChange = (fieldId, value) => {
    setFormData(prev => ({
      ...prev,
      customFields: {
        ...prev.customFields,
        [fieldId]: value
      }
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);
    
    try {
      const res = await fetch(`${API_URL}/api/join-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Your request was not sent. Try again.');
        return;
      }
      onSuccess();
    } catch (err) {
      console.error('Error submitting join request:', err);
      setError('Your request was not sent. Check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <h1>Ask to join</h1>
      <p>A super admin looks at every request. Once yours is approved, you get an email to start using your account.</p>
      <form onSubmit={handleSubmit} className="admin-form">
        <Field label="Email" type="email" required value={formData.email} onChange={(email) => setFormData({ ...formData, email })} autoComplete="email" hint="Use a Google account. You sign in with it." />
        <Field label="Full name" required value={formData.name} onChange={(name) => setFormData({ ...formData, name })} autoComplete="name" />
        {askOnJoinFields.map(field => (
          <Field key={field.id} label={field.name} required value={formData.customFields[field.id] || ''} onChange={(value) => handleCustomFieldChange(field.id, value)} />
        ))}
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="admin-buttons">
          <button type="submit" className="admin-btn is-main" disabled={isSubmitting}>{isSubmitting ? 'Sending…' : 'Send request'}</button>
          <button type="button" onClick={onCancel} className="admin-btn" disabled={isSubmitting}>Cancel</button>
        </div>
      </form>
    </>
  );
};

export default JoinRequestForm;
