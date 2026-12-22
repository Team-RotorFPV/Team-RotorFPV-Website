import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, orderBy, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../../firebase';
import { logAdminAction } from '../../lib/adminApi';
import EditorPanel from './ui/EditorPanel';
import Field from './ui/Field';
import Row from './ui/Row';
import Switch from './ui/Switch';
import TabHead from './ui/TabHead';
import { confirmAction, notify, notifyError } from './ui/notify';

/* Brand icons (react-icons) */
import { FaInstagram, FaYoutube, FaLinkedin, FaGithub, FaFacebook, FaWhatsapp, FaDiscord, FaSpotify, FaTwitch } from 'react-icons/fa';
import { FaXTwitter, FaThreads, FaTelegram as FaTelegramBrand } from 'react-icons/fa6';

/* Generic icons (lucide-react) */
import {
  Mail, Globe, Link as LinkIcon, Phone, MapPin, Music,
  ShoppingBag, FileText, Calendar, Users, Rss, Disc,
  ExternalLink, Plus,
} from 'lucide-react';

/* ── All supported icons ── */
const ICON_OPTIONS = [
  { key: 'instagram',  label: 'Instagram',      component: FaInstagram },
  { key: 'youtube',    label: 'YouTube',         component: FaYoutube },
  { key: 'linkedin',   label: 'LinkedIn',        component: FaLinkedin },
  { key: 'twitter',    label: 'Twitter / X',     component: FaXTwitter },
  { key: 'github',     label: 'GitHub',          component: FaGithub },
  { key: 'facebook',   label: 'Facebook',        component: FaFacebook },
  { key: 'whatsapp',   label: 'WhatsApp',        component: FaWhatsapp },
  { key: 'discord',    label: 'Discord',         component: FaDiscord },
  { key: 'telegram',   label: 'Telegram',        component: FaTelegramBrand },
  { key: 'spotify',    label: 'Spotify',         component: FaSpotify },
  { key: 'twitch',     label: 'Twitch',          component: FaTwitch },
  { key: 'threads',    label: 'Threads',         component: FaThreads },
  { key: 'mail',       label: 'Email',           component: Mail },
  { key: 'globe',      label: 'Website',         component: Globe },
  { key: 'link',       label: 'Link',            component: LinkIcon },
  { key: 'phone',      label: 'Phone',           component: Phone },
  { key: 'location',   label: 'Location',        component: MapPin },
  { key: 'music',      label: 'Music',           component: Music },
  { key: 'shop',       label: 'Shop',            component: ShoppingBag },
  { key: 'blog',       label: 'Blog / Document', component: FileText },
  { key: 'calendar',   label: 'Calendar',        component: Calendar },
  { key: 'team',       label: 'Team',            component: Users },
  { key: 'rss',        label: 'RSS',             component: Rss },
  { key: 'podcast',    label: 'Podcast',         component: Disc },
  { key: 'external',   label: 'External Link',   component: ExternalLink },
];

const ICON_MAP = Object.fromEntries(ICON_OPTIONS.map(o => [o.key, o.component]));

const EMPTY_FORM = { title: '', url: '', icon: 'link', order: 10, enabled: true };

const SocialsTab = () => {
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null); // an id, 'new', or null
  const [formData, setFormData] = useState(EMPTY_FORM);

  /* Real-time sync */
  useEffect(() => {
    const q = query(collection(db, 'social_links'), orderBy('order', 'asc'));
    const unsub = onSnapshot(q, (snapshot) => {
      setLinks(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, (error) => {
      console.error('Error fetching social_links:', error);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const change = (name) => (value) => setFormData(prev => ({ ...prev, [name]: value }));

  const handleAdd = () => {
    setFormData({ ...EMPTY_FORM, order: Math.max(0, ...links.map(link => Number(link.order) || 0)) + 10 });
    setEditingId('new');
  };

  const handleEdit = (item) => {
    setFormData({
      title: item.title || '',
      url: item.url || '',
      icon: item.icon || 'link',
      order: item.order ?? 10,
      enabled: item.enabled !== false,
    });
    setEditingId(item.id);
  };

  const handleDelete = async (item) => {
    if (!await confirmAction({ title: `Delete ${item.title}?`, text: 'To take it off the website for a while, switch it off instead.', action: 'Delete' })) return;
    try {
      await deleteDoc(doc(db, 'social_links', item.id));
      await logAdminAction('DELETE', 'SocialLink', `Deleted social link: ${item.title}`);
      notify(`${item.title} deleted.`);
    } catch (error) {
      console.error('Delete error:', error);
      notifyError('This was not deleted. You might not have permission.');
    }
  };

  const handleToggleEnabled = async (item, enabled) => {
    try {
      await updateDoc(doc(db, 'social_links', item.id), { enabled });
      await logAdminAction('UPDATE', 'SocialLink',
        `${enabled ? 'Enabled' : 'Disabled'} social link: ${item.title}`);
    } catch (error) {
      console.error('Toggle error:', error);
      notifyError('This was not saved. You might not have permission.');
    }
  };

  const handleSave = async () => {
    const dataToSave = {
      title: formData.title.trim(),
      url: formData.url.trim(),
      icon: formData.icon,
      order: Number(formData.order),
      enabled: formData.enabled,
    };

    try {
      if (editingId === 'new') {
        await addDoc(collection(db, 'social_links'), dataToSave);
        await logAdminAction('CREATE', 'SocialLink', `Created social link: ${dataToSave.title}`);
      } else {
        await updateDoc(doc(db, 'social_links', editingId), dataToSave);
        await logAdminAction('UPDATE', 'SocialLink', `Updated social link: ${dataToSave.title}`);
      }
      notify(`${dataToSave.title} saved.`);
      return true;
    } catch (error) {
      console.error('Save error:', error);
      notifyError('This was not saved. You might not have permission.');
      return false;
    }
  };

  return (
    <>
      <TabHead title="Social links" text="Shown in the website's footer and on socials.teamrotorfpv.com.">
        <button type="button" className="admin-btn is-main" onClick={handleAdd}><Plus size={18} aria-hidden="true" />Add link</button>
      </TabHead>

      {loading ? <p className="admin-loading">Loading…</p> : links.length === 0 ? (
        <p className="admin-empty">No links yet. Add the first one.</p>
      ) : (
        <ul className="admin-list">
          {links.map((item) => {
            const Icon = ICON_MAP[item.icon] || LinkIcon;
            return (
              <Row
                key={item.id}
                picture={<Icon size={20} aria-hidden="true" />}
                shape="round"
                title={item.title}
                detail={item.url}
                isHidden={item.enabled === false}
                onOpen={() => handleEdit(item)}
                onDelete={() => handleDelete(item)}
              >
                <Switch label={<span className="sr-only">Show {item.title}</span>} checked={item.enabled !== false} onChange={(enabled) => handleToggleEnabled(item, enabled)} />
              </Row>
            );
          })}
        </ul>
      )}

      {editingId && (
        <EditorPanel title={editingId === 'new' ? 'Add link' : 'Edit link'} value={formData} onSave={handleSave} onClose={() => setEditingId(null)}>
          <Field label="Name" value={formData.title} onChange={change('title')} required placeholder="Instagram" />
          <Field label="Link" type="url" value={formData.url} onChange={change('url')} required placeholder="https://instagram.com/teamrotorfpv" />
          <fieldset className="admin-field admin-icons">
            <legend>Icon</legend>
            <div>
              {ICON_OPTIONS.map((option) => {
                const Icon = option.component;
                return (
                  <label key={option.key} title={option.label}>
                    <input type="radio" name="icon" className="sr-only" checked={formData.icon === option.key} onChange={() => change('icon')(option.key)} aria-label={option.label} />
                    <Icon size={20} aria-hidden="true" />
                  </label>
                );
              })}
            </div>
          </fieldset>
          <Field label="Position" type="number" min="0" value={formData.order} onChange={change('order')} required hint="Lower numbers come first." />
          <Switch label="Show on the website" checked={formData.enabled} onChange={change('enabled')} />
        </EditorPanel>
      )}
    </>
  );
};

export default SocialsTab;
