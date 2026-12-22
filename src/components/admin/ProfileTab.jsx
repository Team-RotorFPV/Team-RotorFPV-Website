import React, { useState, useEffect } from 'react';
import { doc, onSnapshot, updateDoc, setDoc, collection, query, orderBy, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { logAdminAction, fetchAdmins, syncUserPermissions, permissionsFromTags, apiPost } from '../../lib/adminApi';
import { expandTagIds, getGrantedTagIds, buildReadableMirrors } from '../../lib/tagGrants';
import Chips from './ui/Chips';
import Field from './ui/Field';
import FileField from './ui/FileField';
import TabHead from './ui/TabHead';
import { notify, notifyError } from './ui/notify';
import useUpload from './ui/useUpload';

const ProfileTab = ({ user }) => {
  const [loading, setLoading] = useState(true);
  const [profileData, setProfileData] = useState(null);
  const [formData, setFormData] = useState({});
  const [customFields, setCustomFields] = useState([]);
  const [allTags, setAllTags] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [uploading, upload] = useUpload();
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  
  // Migration State
  const [showMigrate, setShowMigrate] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [migrateMsg, setMigrateMsg] = useState('');

  useEffect(() => {
    if (!user || !user.email) return;
    const userEmail = user.email.toLowerCase();
    
    const unsubFields = onSnapshot(query(collection(db, 'custom_fields'), orderBy('name', 'asc')), (snap) => {
      setCustomFields(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error("Error fetching custom fields:", error);
    });

    // Only admins may read the tags. Members have the names on their profile.
    const unsubTags = user.isAdmin ? onSnapshot(collection(db, 'tags'), (snap) => {
      setAllTags(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (error) => {
      console.error("Error fetching tags:", error);
    }) : () => {};

    if (user.isSuperAdmin) {
      fetchAdmins().then(setAdmins).catch(console.error);
    }

    const docRef = doc(db, 'users', userEmail);
    const unsubProfile = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setProfileData(data);
        // Only set form data if we don't have unsaved edits
        setFormData((prev) => {
            const hasEdits = prev.name !== undefined;
            if (!hasEdits) {
                return {
                    name: data.name || '',
                    roomNumber: data.roomNumber || '',
                    jobTitle: data.jobTitle || '',
                    linkedin: data.linkedin || '',
                    github: data.github || '',
                    image: data.image || '',
                    tags: data.tags || [],
                    customFields: data.customFields || {},
                };
            }
            return prev;
        });
      } else {
        setProfileData({});
        setFormData({
          name: '',
          roomNumber: '',
          jobTitle: '',
          linkedin: '',
          github: '',
          image: '',
          tags: [],
          customFields: {}
        });
      }
      setLoading(false);
    }, (error) => {
      console.error("Error fetching profile:", error);
      setErrorMsg('Your profile could not be loaded. Reload the page, and if it happens again, ask a super admin.');
      setLoading(false);
    });

    return () => {
      unsubFields();
      unsubTags();
      unsubProfile();
    };
  }, [user]);

  const isDirty = profileData && (
    formData.name !== (profileData.name || '') ||
    formData.roomNumber !== (profileData.roomNumber || '') ||
    formData.jobTitle !== (profileData.jobTitle || '') ||
    formData.linkedin !== (profileData.linkedin || '') ||
    formData.github !== (profileData.github || '') ||
    formData.image !== (profileData.image || '') ||
    (user.isSuperAdmin && JSON.stringify(formData.tags || []) !== JSON.stringify(profileData.tags || [])) ||
    JSON.stringify(formData.customFields || {}) !== JSON.stringify(profileData.customFields || {})
  );

  const handleCustomFieldChange = (fieldId, value) => {
    setFormData(prev => ({
      ...prev,
      customFields: {
        ...(prev.customFields || {}),
        [fieldId]: value
      }
    }));
  };

  const handleTagToggle = (tagId) => {
    setFormData(prev => {
      const current = prev.tags || [];
      if (current.includes(tagId)) {
        return { ...prev, tags: current.filter(id => id !== tagId) };
      } else {
        const tag = allTags.find(t => t.id === tagId);
        const granted = getGrantedTagIds(tag, allTags);
        const toAdd = [tagId, ...granted].filter(id => !current.includes(id));
        return { ...prev, tags: [...current, ...toAdd] };
      }
    });
  };

  const change = (name) => (value) => setFormData(prev => ({ ...prev, [name]: value }));

  const handleImageUpload = async ([file]) => {
    const data = await upload(file, `users/${user.email}`);
    if (data) change('image')(data.secure_url);
  };

  const handleMigrateRequest = async () => {
    if (!newEmail.trim()) {
      setMigrateMsg('Enter the new email first.');
      return;
    }
    if (newEmail.trim().toLowerCase() === user.email.toLowerCase()) {
      setMigrateMsg('That is the email you have now.');
      return;
    }
    setMigrateMsg('Sending…');
    try {
      const res = await apiPost('/api/migrate/request', { newEmail: newEmail.trim() });
      if (!res.ok) {
        setMigrateMsg(res.data?.error || 'The email could not be sent. Try again.');
      } else {
        notify(`Open the link we sent to ${newEmail.trim()} to finish.`);
        setNewEmail('');
        setMigrateMsg('');
        setShowMigrate(false);
      }
    } catch {
      setMigrateMsg('The email could not be sent. Check your connection and try again.');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isDirty) return;

    setIsSaving(true);
    try {
      const userEmail = user.email.toLowerCase();
      const payload = {
        name: formData.name.trim(),
        roomNumber: formData.roomNumber.trim(),
        jobTitle: formData.jobTitle.trim(),
        linkedin: formData.linkedin.trim(),
        github: formData.github.trim(),
        image: formData.image.trim(),
        customFields: formData.customFields,
        customFieldsReadable: buildReadableMirrors([], allTags, formData.customFields, customFields).customFieldsReadable,
        email: userEmail,
        updatedAt: new Date().toISOString(),
      };

      if (user.isSuperAdmin) {
        payload.tags = expandTagIds(formData.tags || [], allTags);
        payload.tagNames = buildReadableMirrors(payload.tags, allTags, {}, customFields).tagNames;
        // The server refuses self-demotion, so saving these tags would leave
        // the doc saying "not super admin" while the claims still say it is.
        if (!permissionsFromTags(payload.tags, allTags).superAdmin && !admins.find(a => a.email === userEmail)?.isRoot) {
          notifyError('You cannot take away your own super admin access. Ask another super admin to do it.');
          return;
        }
      }

      const docRef = doc(db, 'users', userEmail);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        await updateDoc(docRef, payload);
      } else {
        await setDoc(docRef, payload);
      }
      
      if (user.isSuperAdmin) {
        await syncUserPermissions(userEmail, payload.tags, allTags, admins);
      }
      
      await logAdminAction('user_profile_updated', userEmail, `Updated own profile`, {
        target: userEmail
      });

      notify('Profile saved.');
      setProfileData(payload); // reset dirty state immediately
    } catch (error) {
      console.error("Error saving profile:", error);
      notifyError(error.message?.startsWith('Access for') ? error.message : 'Your profile was not saved. Try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Auto-save protection hook
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  if (loading) return <p className="admin-loading">Loading…</p>;
  if (errorMsg) return <p className="admin-empty">{errorMsg}</p>;

  const myTags = user.isAdmin
    ? (profileData?.tags || []).map(id => allTags.find(t => t.id === id)?.name || id)
    : profileData?.tagNames || [];

  return (
    <>
      <TabHead title="My profile" text="Your name, photo and links are what the Board page shows if you are on the board." />

      <form onSubmit={handleSave} className="admin-form admin-glass admin-profile">
        <div className="admin-form">
          <FileField
            label="Photo"
            value={formData.image}
            onFiles={handleImageUpload}
            onLink={change('image')}
            onRemove={formData.image ? () => change('image')('') : undefined}
            uploading={uploading}
          />
          {user.isSuperAdmin ? (
            <Chips label="Your tags" options={allTags} chosen={formData.tags || []} onToggle={handleTagToggle} />
          ) : (
            <div className="admin-field">
              <span className="admin-label">Your tags</span>
              {myTags.length > 0 && <div className="admin-tags">{myTags.map(name => <em key={name} className="admin-tag">{name}</em>)}</div>}
              <p className="admin-hint">{myTags.length > 0 ? 'A super admin gives these.' : 'None yet. A super admin gives these.'}</p>
            </div>
          )}
        </div>

        <div className="admin-form">
          <Field label="Name" value={formData.name || ''} onChange={change('name')} required autoComplete="name" />
          <Field label="Room number" value={formData.roomNumber || ''} onChange={change('roomNumber')} placeholder="A-102" />
          <Field label="Job or what you do now" value={formData.jobTitle || ''} onChange={change('jobTitle')} placeholder="Software engineer at Google" />
          <Field label="LinkedIn" type="url" value={formData.linkedin || ''} onChange={change('linkedin')} placeholder="https://linkedin.com/in/…" />
          <Field label="GitHub" type="url" value={formData.github || ''} onChange={change('github')} placeholder="https://github.com/…" />
          {customFields.map(field => (
            <Field key={field.id} label={field.name} value={formData.customFields?.[field.id] || ''} onChange={(value) => handleCustomFieldChange(field.id, value)} />
          ))}

          <div className="admin-field">
            <Field label="Email" type="email" value={user.email} onChange={() => {}} disabled />
            {!showMigrate ? (
              <div className="admin-file-links"><button type="button" onClick={() => setShowMigrate(true)}>Move to another email</button></div>
            ) : (
              <div className="admin-migrate">
                <Field label="New email" type="email" value={newEmail} onChange={setNewEmail} hint={migrateMsg || 'We send a link there. Your account moves when you open it.'} />
                <div className="admin-buttons">
                  <button type="button" onClick={handleMigrateRequest} className="admin-btn is-small">Send the link</button>
                  <button type="button" onClick={() => { setShowMigrate(false); setMigrateMsg(''); }} className="admin-btn is-small">Cancel</button>
                </div>
              </div>
            )}
          </div>

          <div className="admin-buttons">
            <button type="submit" className="admin-btn is-main" disabled={!isDirty || isSaving || uploading}>{isSaving ? 'Saving…' : isDirty ? 'Save profile' : 'Saved'}</button>
          </div>
        </div>
      </form>
    </>
  );
};

export default ProfileTab;
