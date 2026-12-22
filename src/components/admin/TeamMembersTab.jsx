import React, { useState, useEffect } from 'react';
import { collection, doc, setDoc, deleteDoc, query, orderBy, getDocs, updateDoc, where, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { logAdminAction, fetchAdmins, apiPost, syncUserPermissions, permissionsFromTags } from '../../lib/adminApi';
import { expandTagIds, getGrantedTagIds, buildReadableMirrors } from '../../lib/tagGrants';
import { Archive, Plus, Trash2, User } from 'lucide-react';
import TagsTab from './TagsTab';
import CustomFieldsTab from './CustomFieldsTab';
import Chips from './ui/Chips';
import EditorPanel from './ui/EditorPanel';
import Field from './ui/Field';
import FileField from './ui/FileField';
import Loading from './ui/Loading';
import listen from './ui/listen';
import Row from './ui/Row';
import TabHead from './ui/TabHead';
import { confirmAction, notify, notifyError } from './ui/notify';
import useUpload from './ui/useUpload';

const SUB_TABS = [
  { key: 'members', label: 'People' },
  { key: 'tags', label: 'Tags and access' },
  { key: 'fields', label: 'Profile questions' },
];

// What people fill in on their own profile. The root super admin can change it
// for anyone.
const PROFILE_FIELDS = [
  { key: 'name', label: 'Name' },
  { key: 'roomNumber', label: 'Room number', placeholder: 'A-102' },
  { key: 'jobTitle', label: 'Job or what they do now', placeholder: 'Software engineer at Google' },
  { key: 'linkedin', label: 'LinkedIn', type: 'url', placeholder: 'https://linkedin.com/in/…' },
  { key: 'github', label: 'GitHub', type: 'url', placeholder: 'https://github.com/…' },
];

const describeAccess = ({ admin, superAdmin }) => {
  if (superAdmin) return 'With these tags they are a super admin: they can change everything, including who has access.';
  if (admin) return 'With these tags they are an admin: they can change the website and read messages.';
  return 'With these tags they can only edit their own profile.';
};

const TeamMembersTab = ({ user }) => {
  const [subTab, setSubTab] = useState('members');
  const [selectedTagFilter, setSelectedTagFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [tags, setTags] = useState([]);
  const [customFields, setCustomFields] = useState([]);
  const [admins, setAdmins] = useState([]); 
  const [joinRequests, setJoinRequests] = useState([]);
  
  const [arrived, setArrived] = useState({});
  const [failed, setFailed] = useState(false);
  // Without the tags, everyone would look as if they had no access.
  const loading = !(arrived.users && arrived.tags) && (failed ? 'failed' : true);

  const [editingEmail, setEditingEmail] = useState(null);
  
  const [formData, setFormData] = useState({
    email: '',
    tags: [],
    customFields: {}
  });

  const isRoot = (list) => list.find(a => a.email === user.email.toLowerCase())?.isRoot === true;
  const editsProfile = editingEmail && editingEmail !== '__new__' && isRoot(admins);
  const [uploading, upload] = useUpload();

  // Empty means the list did not load, so ask again before changing any access.
  const loadedAdmins = () => (admins.length > 0 ? admins : fetchAdmins());

  const refreshAdmins = async () => {
    try {
      setAdmins(await fetchAdmins());
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    const fail = () => setFailed(true);
    const unsubFields = listen(query(collection(db, 'custom_fields'), orderBy('name', 'asc')), (snap) => {
      setCustomFields(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, fail);
    
    const unsubTags = listen(query(collection(db, 'tags'), orderBy('name', 'asc')), (snap) => {
      setTags(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setArrived(prev => ({ ...prev, tags: true }));
    }, fail);

    const unsubUsers = listen(collection(db, 'users'), (snap) => {
      setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setArrived(prev => ({ ...prev, users: true }));
    }, fail);

    const unsubRequests = listen(query(collection(db, 'join_requests'), where('status', '==', 'pending')), (snap) => {
      setJoinRequests(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, fail);

    fetchAdmins().then(setAdmins).catch((error) => console.error(error));

    return () => {
      unsubFields();
      unsubTags();
      unsubUsers();
      unsubRequests();
    };
  }, []);

  const handleStartAdd = () => {
    setEditingEmail('__new__');
    setFormData({ email: '', tags: [], customFields: {} });
  };

  const handleStartEdit = (usr) => {
    setEditingEmail(usr.email);
    setFormData({
      email: usr.email || '',
      tags: usr.tags || [],
      customFields: usr.customFields || {},
      image: usr.image || '',
      ...Object.fromEntries(PROFILE_FIELDS.map(({ key }) => [key, usr[key] || '']))
    });
  };

  const change = (key) => (value) => setFormData(prev => ({ ...prev, [key]: value }));

  const handleImageUpload = async ([file]) => {
    const data = await upload(file, `users/${editingEmail}`);
    if (data) change('image')(data.secure_url);
  };

  const handleSave = async () => {
    try {
      const email = formData.email.trim().toLowerCase();
      const currentAdmins = await loadedAdmins();

      const expandedTags = expandTagIds(formData.tags, tags);
      const { tagNames, customFieldsReadable } = buildReadableMirrors(expandedTags, tags, formData.customFields, customFields);
      const payload = {
        email,
        tags: expandedTags,
        tagNames,
        customFields: formData.customFields,
        customFieldsReadable,
      };

      const isNew = editingEmail === '__new__';
      const isEmailChanged = !isNew && email !== editingEmail;
      
      if (isNew) {
        const res = await apiPost('/api/admin/users/create', payload);
        if (!res.ok) throw new Error(res.data?.error || "Failed to create user");
      } else {
        if (isRoot(currentAdmins)) {
          payload.image = formData.image;
          for (const { key } of PROFILE_FIELDS) payload[key] = formData[key].trim();
          payload.updatedAt = new Date().toISOString();
        }
        await setDoc(doc(db, 'users', email), payload, { merge: true });
        // The Board page shows a public copy of the profile.
        if (isRoot(currentAdmins)) {
          const places = await getDocs(query(collection(db, 'team_members'), where('userId', '==', email)));
          if (!places.empty) {
            const { name, image, linkedin, github } = payload;
            await setDoc(doc(db, 'public_board_profiles', email), { name, image, linkedin, github, updatedAt: serverTimestamp() }, { merge: true });
          }
        }
      }

      await syncUserPermissions(email, payload.tags, tags, currentAdmins);
      
      if (isEmailChanged) {
        // Remove old permissions for the previous email
        await syncUserPermissions(editingEmail, [], tags, currentAdmins);
        
        // Delete the old user document
        await deleteDoc(doc(db, 'users', editingEmail));
        
        // Update all related team_member records to the new email/userId
        const qTeamMembers = query(collection(db, 'team_members'), where('userId', '==', editingEmail));
        const tmSnap = await getDocs(qTeamMembers);
        for (const tmDoc of tmSnap.docs) {
          await updateDoc(doc(db, 'team_members', tmDoc.id), { userId: email });
        }
      }

      await refreshAdmins();
      
      if (!isNew && isEmailChanged) {
        await logAdminAction('team_member_updated', 'system', `Changed team member email from ${editingEmail} to ${email}`);
      } else if (!isNew) {
        await logAdminAction('team_member_updated', 'system', `Updated team member: ${email}`);
      }

      notify(isNew ? `Added. A verification email is on its way to ${email}.` : 'Saved.');
      return true;
    } catch (error) {
      console.error("Error saving user:", error);
      notifyError(error.message || 'This was not saved. Try again.');
      return false;
    }
  };

  const handleDelete = async (email) => {
    if (email === user.email) {
      notifyError('You cannot archive your own profile.');
      return;
    }
    let currentAdmins;
    try {
      currentAdmins = await loadedAdmins();
    } catch (error) {
      console.error('Error fetching admins:', error);
      notifyError('Nothing was changed, because the list of admins did not load. Try again in a minute.');
      return;
    }
    if (currentAdmins.find(a => a.email === email)?.isRoot) {
      notifyError('The root super admin cannot be archived.');
      return;
    }

    // Check if member is already archived — if so, permanently delete
    const targetUser = users.find(u => u.email === email);
    const isAlreadyArchived = targetUser?.isArchived === true;

    if (isAlreadyArchived) {
      if (!await confirmAction({ title: `Delete ${targetUser.name || email} for good?`, text: 'Their profile is gone and cannot be brought back.', action: 'Delete' })) return;
      try {
        await deleteDoc(doc(db, 'users', email));
        await syncUserPermissions(email, [], tags, currentAdmins);
        await logAdminAction('team_member_deleted', 'system', `Permanently deleted archived member: ${email}`);
        notify('Deleted.');
      } catch (error) {
        console.error("Error permanently deleting user:", error);
        notifyError('This was not deleted. Try again.');
      }
    } else {
      if (!await confirmAction({ title: `Archive ${targetUser?.name || email}?`, text: 'They lose their tags and can no longer sign in. You can bring them back from the archive.', action: 'Archive' })) return;
      try {
        await syncUserPermissions(email, [], tags, currentAdmins);
        await setDoc(doc(db, 'users', email), { isActive: false, isArchived: true, tags: [] }, { merge: true });
        await logAdminAction('team_member_archived', 'system', `Archived team member: ${email}`);
        notify('Archived.');
      } catch (error) {
        console.error("Error archiving user:", error);
        notifyError('This was not archived. Try again.');
      }
    }
  };

  const handleRestore = async (email) => {
    try {
      await setDoc(doc(db, 'users', email), { isActive: true, isArchived: false }, { merge: true });
      await logAdminAction('team_member_restored', 'system', `Restored team member: ${email}`);
      notify('Restored. Give them their tags again.');
    } catch (error) {
      console.error("Error restoring user:", error);
      notifyError('This was not restored. Try again.');
    }
  };

  const handleAcceptRequest = async (req) => {
    if (!await confirmAction({ title: `Let ${req.name} in?`, text: `A verification email goes to ${req.email}.`, action: 'Accept', isDanger: false })) return;
    try {
      const payload = {
        requestId: req.id,
        email: req.email,
        name: req.name || '',
        tags: [],
        customFields: req.customFields || {}
      };
      
      const res = await apiPost('/api/admin/requests/approve', payload);
      if (!res.ok) throw new Error(res.data?.error || "Failed to accept request");
      
      notify(`Accepted. A verification email is on its way to ${req.email}.`);
    } catch (err) {
      console.error("Error accepting request:", err);
      notifyError(`The request was not accepted. ${err.message || ''}`);
    }
  };

  const handleRejectRequest = async (req) => {
    if (!await confirmAction({ title: `Turn down ${req.name}?`, text: 'Their request leaves this list.', action: 'Turn down' })) return;
    try {
      await updateDoc(doc(db, 'join_requests', req.id), { status: 'rejected' });
      notify('Request turned down.');
    } catch (err) {
      console.error("Error rejecting request:", err);
      notifyError('This did not work. Try again.');
    }
  };

  const handleTagToggle = (tagId) => {
    setFormData(prev => {
      const current = prev.tags || [];
      if (current.includes(tagId)) {
        return { ...prev, tags: current.filter(id => id !== tagId) };
      } else {
        const tag = tags.find(t => t.id === tagId);
        const granted = getGrantedTagIds(tag, tags);
        const toAdd = [tagId, ...granted].filter(id => !current.includes(id));
        return { ...prev, tags: [...current, ...toAdd] };
      }
    });
  };

  const handleCustomFieldChange = (fieldId, value) => {
    setFormData(prev => ({
      ...prev,
      customFields: {
        ...(prev.customFields || {}),
        [fieldId]: value
      }
    }));
  };

  // Admins without a profile are listed too, so they can be given one. So are
  // unverified people; archived ones only appear in the archive.
  const everyone = [...users, ...admins
    .filter(admin => !users.some(u => u.email === admin.email))
    .map(admin => ({ email: admin.email, name: '', isOrphanedAdmin: true, tags: [] }))]
    .sort((a, b) => (a.name || a.email || '').localeCompare(b.name || b.email || ''));
  const knownTags = (usr) => (usr.tags || []).map(id => tags.find(t => t.id === id)).filter(Boolean);
  const isInGroup = (usr) => {
    if (selectedTagFilter === 'archived') return usr.isArchived;
    if (usr.isArchived) return false;
    if (selectedTagFilter === 'untagged') return knownTags(usr).length === 0;
    return selectedTagFilter === 'all' || (usr.tags || []).includes(selectedTagFilter);
  };
  const shown = everyone.filter(usr => isInGroup(usr) && `${usr.name} ${usr.email}`.toLowerCase().includes(search.trim().toLowerCase()));

  const renderMember = (usr) => (
    <Row
      key={usr.email}
      picture={usr.image || <User size={20} aria-hidden="true" />}
      shape="round"
      title={usr.name || usr.email}
      tag={admins.find(a => a.email === usr.email)?.isRoot ? 'Root' : usr.status === 'approved_unverified' && !usr.isArchived ? 'Email not verified' : null}
      detail={usr.isOrphanedAdmin ? 'Admin without a profile. Open to make one.' : usr.name && usr.email}
      aside={knownTags(usr).length > 0 && <span className="admin-tags">{knownTags(usr).map(t => <em key={t.id} className="admin-tag">{t.name}</em>)}</span>}
      onOpen={usr.isArchived ? undefined : () => handleStartEdit(usr)}
    >
      {usr.isArchived ? (
        <>
          <button type="button" className="admin-btn is-small" onClick={() => handleRestore(usr.email)}>Restore</button>
          <button type="button" className="admin-icon-btn is-danger" onClick={() => handleDelete(usr.email)} aria-label={`Delete ${usr.name || usr.email} for good`}><Trash2 size={18} aria-hidden="true" /></button>
        </>
      ) : (
        <button type="button" className="admin-icon-btn is-danger" onClick={() => handleDelete(usr.email)} aria-label={`Archive ${usr.name || usr.email}`} title="Archive"><Archive size={18} aria-hidden="true" /></button>
      )}
    </Row>
  );

  return (
    <>
      <TabHead title="Team" text="Everyone with a profile here. Their tags decide what they can change.">
        {subTab === 'members' && !loading && <button type="button" className="admin-btn is-main" onClick={handleStartAdd}><Plus size={18} aria-hidden="true" />Add person</button>}
      </TabHead>

      <div className="admin-tabs" role="group" aria-label="Team settings">
        {SUB_TABS.map(({ key, label }) => (
          <button key={key} type="button" aria-pressed={subTab === key} onClick={() => setSubTab(key)}>{label}</button>
        ))}
      </div>

      {subTab === 'tags' && <TagsTab />}
      {subTab === 'fields' && <CustomFieldsTab />}

      {subTab === 'members' && joinRequests.length > 0 && (
        <section className="admin-section">
          <h2>Asking to join</h2>
          <ul className="admin-list">
            {joinRequests.map(req => (
              <Row
                key={req.id}
                picture={<User size={20} aria-hidden="true" />}
                shape="round"
                title={req.name}
                detail={[req.email, ...Object.entries(req.customFields || {}).map(([fieldId, value]) => `${customFields.find(f => f.id === fieldId)?.name || fieldId}: ${value}`)].join(', ')}
              >
                <button type="button" className="admin-btn is-small is-main" onClick={() => handleAcceptRequest(req)}>Accept</button>
                <button type="button" className="admin-btn is-small" onClick={() => handleRejectRequest(req)}>Turn down</button>
              </Row>
            ))}
          </ul>
        </section>
      )}

      {subTab === 'members' && (
        <section className="admin-section">
          <div className="admin-filters">
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or email" aria-label="Search people" />
            <select value={selectedTagFilter} onChange={(e) => setSelectedTagFilter(e.target.value)} aria-label="Show">
              <option value="all">Everyone</option>
              {tags.filter(t => t.isGroup !== false).map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
              <option value="untagged">No tags</option>
              <option value="archived">Archive</option>
            </select>
          </div>
          {loading ? <Loading state={loading} /> : shown.length > 0
            ? <ul className="admin-list">{shown.map(renderMember)}</ul>
            : <p className="admin-empty">{selectedTagFilter === 'archived' && !search ? 'Nobody is archived.' : 'Nobody matches.'}</p>}
        </section>
      )}

      {editingEmail && (
        <EditorPanel
          title={editingEmail === '__new__' ? 'Add person' : users.find(u => u.email === editingEmail)?.name || 'Edit person'}
          value={formData}
          onSave={handleSave}
          onClose={() => setEditingEmail(null)}
          busy={uploading}
        >
          {editsProfile && (
            <FileField
              label="Photo"
              value={formData.image}
              onFiles={handleImageUpload}
              onLink={change('image')}
              onRemove={formData.image ? () => change('image')('') : undefined}
              uploading={uploading}
            />
          )}
          {editsProfile && PROFILE_FIELDS.map(({ key, ...field }) => (
            <Field key={key} {...field} value={formData[key]} onChange={change(key)} />
          ))}
          <Field
            label="Email"
            type="email"
            value={formData.email}
            onChange={(email) => setFormData({ ...formData, email })}
            required
            disabled={editingEmail !== '__new__'}
            hint={editingEmail === '__new__' ? 'They sign in with this Google account.' : 'People change their own email, from their profile.'}
          />
          {(editingEmail === '__new__' || editsProfile) && customFields.map(field => (
            <Field key={field.id} label={field.name} value={formData.customFields?.[field.id] || ''} onChange={(value) => handleCustomFieldChange(field.id, value)} />
          ))}
          {tags.length > 0 ? (
            <Chips
              label="Tags"
              options={tags}
              chosen={formData.tags || []}
              onToggle={handleTagToggle}
              hint={describeAccess(permissionsFromTags(expandTagIds(formData.tags, tags), tags))}
            />
          ) : <p className="admin-hint">There are no tags yet. Make them in Tags and access.</p>}
        </EditorPanel>
      )}
    </>
  );
};

export default TeamMembersTab;
