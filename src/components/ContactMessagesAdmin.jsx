import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { MailOpen, Mail, Trash2 } from 'lucide-react';
import { logAdminAction } from '../lib/adminApi';
import TabHead from './admin/ui/TabHead';
import { confirmAction, notify, notifyError } from './admin/ui/notify';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'read', label: 'Read' },
];

const ContactMessagesAdmin = () => {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // all, unread, read

  useEffect(() => {
    const q = query(collection(db, 'contact_messages'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate() || new Date()
      }));
      setMessages(msgs);
      setLoading(false);
    }, (error) => {
      console.error('Error fetching messages:', error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleMarkAsRead = async (msg) => {
    try {
      const newStatus = msg.status === 'unread' ? 'read' : 'unread';
      await updateDoc(doc(db, 'contact_messages', msg.id), {
        status: newStatus
      });
      await logAdminAction(
        newStatus === 'read' ? 'Marked as Read' : 'Marked as Unread',
        'Contact Message',
        `Message from ${msg.name} (${msg.email}) was marked as ${newStatus}`
      );
    } catch (error) {
      console.error('Error updating status:', error);
      notifyError('This was not saved. Try again.');
    }
  };

  const handleDelete = async (msg) => {
    if (!await confirmAction({ title: `Delete the message from ${msg.name}?`, text: 'It cannot be brought back.', action: 'Delete' })) return;
    try {
      await deleteDoc(doc(db, 'contact_messages', msg.id));
      await logAdminAction(
        'Deleted',
        'Contact Message',
        `Deleted message from ${msg.name} (${msg.email})`
      );
      notify('Message deleted.');
    } catch (error) {
      console.error('Error deleting message:', error);
      notifyError('This was not deleted. Try again.');
    }
  };

  const filteredMessages = messages.filter(msg => {
    const matchesSearch = (msg.name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
                           msg.email?.toLowerCase().includes(searchTerm.toLowerCase()) || 
                           msg.message?.toLowerCase().includes(searchTerm.toLowerCase()));
    
    if (filterStatus === 'all') return matchesSearch;
    return matchesSearch && msg.status === filterStatus;
  });

  const unreadCount = messages.filter(m => m.status === 'unread').length;

  return (
    <>
      <TabHead title="Messages" text="What people send from the contact form on the home page." />

      <div className="admin-filters">
        <input type="search" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search messages" aria-label="Search messages" />
        <div className="admin-tabs" role="group" aria-label="Show">
          {FILTERS.map(({ key, label }) => (
            <button key={key} type="button" aria-pressed={filterStatus === key} onClick={() => setFilterStatus(key)}>
              {label}{key === 'unread' && unreadCount > 0 && ` (${unreadCount})`}
            </button>
          ))}
        </div>
      </div>

      {loading ? <p className="admin-loading">Loading…</p> : filteredMessages.length === 0 ? (
        <p className="admin-empty">{messages.length === 0 ? 'No messages yet.' : 'No messages match.'}</p>
      ) : (
        <ul className="admin-mail">
          {filteredMessages.map((msg) => {
            const isUnread = msg.status === 'unread';
            return (
              <li key={msg.id} className="admin-glass" data-unread={isUnread || undefined}>
                <header>
                  <h2>{msg.name}</h2>
                  <em className="admin-tag is-on">{msg.queryType}</em>
                  <time dateTime={msg.createdAt.toISOString()}>{msg.createdAt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</time>
                </header>
                <p className="admin-hint">
                  <a href={`mailto:${msg.email}`}>{msg.email}</a>
                  {msg.phone && <>, <a href={`tel:${msg.phone}`}>{msg.phone}</a></>}
                  {msg.organization && `, from ${msg.organization}`}
                </p>
                <p className="admin-mail-text">{msg.message}</p>
                <div className="admin-buttons">
                  <a className="admin-btn is-small is-main" href={`mailto:${msg.email}?subject=${encodeURIComponent(`Re: [Team RotorFPV] ${msg.queryType}`)}`}>Reply by email</a>
                  <button type="button" className="admin-btn is-small" onClick={() => handleMarkAsRead(msg)}>
                    {isUnread ? <MailOpen size={16} aria-hidden="true" /> : <Mail size={16} aria-hidden="true" />}
                    {isUnread ? 'Mark as read' : 'Mark as unread'}
                  </button>
                  <button type="button" className="admin-icon-btn is-danger" onClick={() => handleDelete(msg)} aria-label={`Delete the message from ${msg.name}`}><Trash2 size={18} aria-hidden="true" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
};

export default ContactMessagesAdmin;
