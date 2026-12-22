import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { ChevronDown, LogOut, User } from 'lucide-react';
import { db } from '../../firebase';

// How many things are waiting in a tab, live.
const useWaiting = (user) => {
  const [waiting, setWaiting] = useState({});

  useEffect(() => {
    const count = (tab, name, status) => onSnapshot(
      query(collection(db, name), where('status', '==', status)),
      (snapshot) => setWaiting((prev) => ({ ...prev, [tab]: snapshot.size })),
      (error) => console.error(`Error counting ${name}:`, error),
    );
    const stops = [];
    if (user.isAdmin) stops.push(count('contact_messages', 'contact_messages', 'unread'));
    if (user.isSuperAdmin) stops.push(count('team_members', 'join_requests', 'pending'));
    return () => stops.forEach((stop) => stop());
  }, [user]);

  return waiting;
};

/** The admin's menu: a side column on wide screens, a drop-down on narrow ones. */
const AdminNav = ({ user, profile, groups, active, onOpen, onSignOut }) => {
  const [isOpen, setIsOpen] = useState(false);
  const waiting = useWaiting(user);
  const total = Object.values(waiting).reduce((sum, n) => sum + n, 0);
  const current = groups.flatMap((group) => group.tabs).find((tab) => tab.key === active);

  const go = (key) => {
    setIsOpen(false);
    onOpen(key);
  };

  return (
    <nav className="admin-nav admin-glass" aria-label="Admin" data-open={isOpen || undefined}>
      {/* Members have nothing but their profile. */}
      {groups.length > 0 && (
        <>
          <button type="button" className="admin-nav-toggle" aria-expanded={isOpen} aria-controls="admin-nav-menu" onClick={() => setIsOpen((open) => !open)}>
            {current?.label || 'My profile'}
            {total > 0 && <b aria-label={`${total} waiting`}>{total}</b>}
            <ChevronDown size={20} aria-hidden="true" />
          </button>

          <div id="admin-nav-menu" className="admin-nav-menu">
            {groups.map((group) => (
              <div key={group.name}>
                <h2>{group.name}</h2>
                <ul>
                  {group.tabs.map((tab) => {
                    const { key, label, icon: Icon } = tab;
                    return (
                      <li key={key}>
                        <button type="button" aria-current={active === key ? 'page' : undefined} onClick={() => go(key)}>
                          <Icon size={18} aria-hidden="true" />
                          {label}
                          {waiting[key] > 0 && <b aria-label={`${waiting[key]} waiting`}>{waiting[key]}</b>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="admin-nav-me">
        <button type="button" aria-current={active === 'profile' ? 'page' : undefined} onClick={() => go('profile')} title={user.email}>
          <span className="admin-row-picture is-round">{profile?.image ? <img src={profile.image} alt="" /> : <User size={18} aria-hidden="true" />}</span>
          <span>{profile?.name || 'My profile'}</span>
        </button>
        <button type="button" className="admin-icon-btn" onClick={onSignOut} aria-label="Sign out" title="Sign out"><LogOut size={18} aria-hidden="true" /></button>
      </div>
    </nav>
  );
};

export default AdminNav;
