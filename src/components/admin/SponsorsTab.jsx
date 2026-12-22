import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, addDoc, updateDoc, deleteDoc, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { Handshake, Plus } from 'lucide-react';
import { db } from '../../firebase';
import { deleteCloudinaryImage, logAdminAction } from '../../lib/adminApi';
import { cloudinaryWidth } from '../../lib/cloudinary';
import EditorPanel from './ui/EditorPanel';
import Field from './ui/Field';
import FileField from './ui/FileField';
import Loading from './ui/Loading';
import listen from './ui/listen';
import Row from './ui/Row';
import Switch from './ui/Switch';
import TabHead from './ui/TabHead';
import { confirmAction, notify, notifyError } from './ui/notify';
import useUpload from './ui/useUpload';

const EMPTY_SPONSOR_FORM = { name: '', website: '', logo: '', order: 0, isActive: true };

const DEFAULT_PAGE_SETTINGS = {
  title: 'Sponsor Us',
  description: '',
  teamImage: { url: '', publicId: '' },
  brochure: { url: '', publicId: '', name: '' },
  whySponsorUs: ''
};

const MAX_MB = 20;

const SponsorsTab = ({ user }) => {
  const [sponsors, setSponsors] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingPage, setLoadingPage] = useState(true);
  const loading = [loadingPage, loadingList].includes('failed') ? 'failed' : loadingPage || loadingList;
  const [sponsorPageSettings, setSponsorPageSettings] = useState(DEFAULT_PAGE_SETTINGS);
  const [editing, setEditing] = useState(null); // a sponsor's id, 'new', 'page', or null
  const [form, setForm] = useState(null);
  const [uploading, upload] = useUpload();

  useEffect(() => {
    const unsubSettings = listen(doc(db, 'settings', 'sponsors'), (docSnap) => {
      if (docSnap.exists()) {
        setSponsorPageSettings({
          title: docSnap.data().title || 'Sponsor Us',
          description: docSnap.data().description || '',
          teamImage: docSnap.data().teamImage || { url: '', publicId: '' },
          brochure: docSnap.data().brochure || { url: '', publicId: '', name: '' },
          whySponsorUs: docSnap.data().whySponsorUs || ''
        });
      }
      setLoadingPage(false);
    }, () => setLoadingPage('failed'));

    const qSponsors = query(collection(db, 'sponsors'), orderBy('order', 'asc'));
    const unsubSponsors = listen(qSponsors, (snapshot) => {
      setSponsors(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoadingList(false);
    }, () => setLoadingList('failed'));

    return () => {
      unsubSettings();
      unsubSponsors();
    };
  }, []);

  const change = (name) => (value) => setForm(prev => ({ ...prev, [name]: value }));

  const open = (what, values) => {
    setForm(values);
    setEditing(what);
  };

  const handleSponsorAdd = () => open('new', { ...EMPTY_SPONSOR_FORM, order: Math.max(-1, ...sponsors.map(s => Number(s.order) || 0)) + 1 });

  const handleSponsorEdit = (item) => open(item.id, {
    name: item.name || '',
    website: item.website || '',
    logo: item.logo || '',
    order: item.order || 0,
    isActive: item.isActive !== false
  });

  const handleLogoUpload = async ([file]) => {
    const data = await upload(file, `sponsor-us/${form.name.trim().replace(/\s+/g, '-')}`);
    if (data) change('logo')(data.secure_url);
  };

  const handlePageUpload = async (file, type) => {
    if (file.size > MAX_MB * 1024 * 1024) {
      notifyError(`That file is ${Math.round(file.size / 1024 / 1024)} MB. The most is ${MAX_MB} MB.`);
      return;
    }
    const data = await upload(file, type === 'teamImage' ? 'sponsor-us/team-image' : 'sponsor-us');
    if (data) {
      const saved = { url: data.secure_url, publicId: data.public_id || '' };
      change(type)(type === 'brochure' ? { ...saved, name: file.name } : saved);
    }
  };

  const handleSponsorDelete = async (item) => {
    if (!await confirmAction({ title: `Delete ${item.name}?`, text: 'It disappears from the website, with its logo. To hide it for a while, edit it and switch it off instead.', action: 'Delete' })) return;
    try {
      await deleteDoc(doc(db, 'sponsors', item.id));
      await deleteCloudinaryImage(item.logo);
      await logAdminAction('DELETE', 'Sponsor', `Deleted sponsor: ${item.name}`);
      notify(`${item.name} deleted.`);
    } catch (error) {
      console.error("Delete Error:", error);
      notifyError('This was not deleted. You might not have permission.');
    }
  };

  const saveSponsor = async () => {
    if (!form.logo) {
      notifyError('Add a logo first.');
      return false;
    }
    const dataToSave = {
      name: form.name,
      website: form.website,
      logo: form.logo,
      order: Number(form.order),
      isActive: form.isActive,
      updatedAt: serverTimestamp(),
      updatedBy: user.email
    };

    try {
      if (editing === 'new') {
        dataToSave.createdAt = serverTimestamp();
        dataToSave.createdBy = user.email;
        await addDoc(collection(db, 'sponsors'), dataToSave);
        await logAdminAction('CREATE', 'Sponsor', `Added sponsor: ${dataToSave.name}`);
      } else {
        const oldItem = sponsors.find(s => s.id === editing);
        await updateDoc(doc(db, 'sponsors', editing), dataToSave);
        if (oldItem && oldItem.logo && oldItem.logo !== form.logo) {
          await deleteCloudinaryImage(oldItem.logo);
        }
        await logAdminAction('UPDATE', 'Sponsor', `Updated sponsor: ${dataToSave.name}`);
      }
      notify(`${dataToSave.name} saved.`);
      return true;
    } catch (error) {
      console.error("Save Error:", error);
      notifyError('This was not saved. You might not have permission.');
      return false;
    }
  };

  const savePage = async () => {
    try {
      await setDoc(doc(db, 'settings', 'sponsors'), {
        ...form,
        updatedAt: serverTimestamp(),
        updatedBy: user.email
      }, { merge: true });
      // The files this replaced, now that the page no longer uses them.
      for (const type of ['teamImage', 'brochure']) {
        const old = sponsorPageSettings[type]?.url;
        if (old && old !== form[type].url) await deleteCloudinaryImage(old);
      }
      await logAdminAction('UPDATE', 'SponsorsSettings', 'Updated Sponsor Us Page Settings');
      notify('Saved. The Sponsor Us page shows it now.');
      return true;
    } catch (error) {
      console.error("Save Error:", error);
      notifyError('This was not saved. You might not have permission.');
      return false;
    }
  };

  const { teamImage, brochure, description } = sponsorPageSettings;

  return (
    <>
      <TabHead title="Sponsors" text="The Sponsor Us page: its text, photo and brochure, and the sponsors on it." page="/sponsor-us">
        <button type="button" className="admin-btn is-main" onClick={handleSponsorAdd}><Plus size={18} aria-hidden="true" />Add sponsor</button>
      </TabHead>

      {!loading && <button type="button" className="admin-part admin-glass" onClick={() => open('page', sponsorPageSettings)}>
        {teamImage?.url && <img src={cloudinaryWidth(teamImage.url, 700)} alt="" />}
        <span>
          <strong>Page text, photo and brochure</strong>
          <span className="admin-part-text">{description || 'Using the original text.'}</span>
          {brochure?.url ? `Brochure: ${brochure.name || 'uploaded'}` : 'No brochure yet'}
        </span>
      </button>}

      {loading ? <Loading state={loading} /> : sponsors.length === 0 ? (
        <p className="admin-empty">No sponsors yet. Add the first one.</p>
      ) : (
        <ul className="admin-list">
          {sponsors.map((item) => (
            <Row
              key={item.id}
              picture={item.logo ? cloudinaryWidth(item.logo, 300) : <Handshake size={20} aria-hidden="true" />}
              shape="logo"
              title={item.name}
              tag={!item.isActive && 'Hidden'}
              detail={item.website}
              isHidden={!item.isActive}
              onOpen={() => handleSponsorEdit(item)}
              onDelete={() => handleSponsorDelete(item)}
            />
          ))}
        </ul>
      )}

      {editing === 'page' && (
        <EditorPanel title="Sponsor Us page" value={form} onSave={savePage} onClose={() => setEditing(null)} busy={uploading}>
          <Field label="Opening text" as="textarea" rows={5} value={form.description} onChange={change('description')} placeholder="Partnering with Team Rotor FPV provides…" hint="Leave it empty to use the original text." />
          <Field label="Why sponsor us" as="textarea" rows={5} value={form.whySponsorUs} onChange={change('whySponsorUs')} placeholder="By sponsoring us, you gain…" hint="Leave it empty to use the original text." />
          <FileField label="Team photo" value={form.teamImage?.url} onFiles={([file]) => handlePageUpload(file, 'teamImage')} uploading={uploading} />
          <FileField label="Brochure" kind="pdf" value={form.brochure?.url} fileName={form.brochure?.name} onFiles={([file]) => handlePageUpload(file, 'brochure')} uploading={uploading} />
        </EditorPanel>
      )}

      {editing && editing !== 'page' && (
        <EditorPanel title={editing === 'new' ? 'Add sponsor' : 'Edit sponsor'} value={form} onSave={saveSponsor} onClose={() => setEditing(null)} busy={uploading}>
          <Field label="Name" value={form.name} onChange={change('name')} required placeholder="DJI" />
          <Field label="Website" type="url" value={form.website} onChange={change('website')} required placeholder="https://www.dji.com" />
          <FileField
            label="Logo"
            hint="A logo with a see-through background looks best."
            value={form.logo}
            whole
            onFiles={handleLogoUpload}
            onLink={change('logo')}
            uploading={uploading}
            blocked={!form.name.trim() && 'Fill in the name first'}
          />
          <Field label="Position in the list" type="number" value={form.order} onChange={change('order')} required hint="Lower numbers come first." />
          <Switch label="Show on the website" checked={form.isActive} onChange={change('isActive')} />
        </EditorPanel>
      )}
    </>
  );
};

export default SponsorsTab;
