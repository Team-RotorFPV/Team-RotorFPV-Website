import React, { useState, useEffect, useRef } from 'react';
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { useSearchParams } from 'react-router-dom';
import { Award, CalendarDays, ChartNoAxesColumn, Drone, Handshake, House, Images, Mail, ScrollText, Share2, Trophy, Users } from 'lucide-react';
import { db } from '../firebase';
import { auth } from '../firebaseAuth';
import { API_URL } from '../lib/adminApi';
import ErrorBoundary from '../components/ErrorBoundary';
import AdminNav from '../components/admin/AdminNav';
import HomeSettingsTab from '../components/admin/HomeSettingsTab';
import EventsTab from '../components/admin/EventsTab';
import DronesTab from '../components/admin/DronesTab';
import AchievementsTab from '../components/admin/AchievementsTab';
import GalleryTab from '../components/admin/GalleryTab';
import TeamTab from '../components/admin/TeamTab';
import SponsorsTab from '../components/admin/SponsorsTab';
import TeamMembersTab from '../components/admin/TeamMembersTab';
import TrafficTab from '../components/admin/TrafficTab';
import LogsTab from '../components/admin/LogsTab';
import ProfileTab from '../components/admin/ProfileTab';
import SocialsTab from '../components/admin/SocialsTab';
import Feedback from '../components/admin/ui/Feedback';
import { notify, notifyError } from '../components/admin/ui/notify';
import ContactMessagesAdmin from '../components/ContactMessagesAdmin';
import JoinRequestForm from '../components/JoinRequestForm';
import './Admin.css';

// Only admins see the menu; members only have their profile.
const TAB_GROUPS = [
  {
    name: 'Website',
    tabs: [
      { key: 'home', label: 'Home page', icon: House },
      { key: 'events', label: 'Events', icon: CalendarDays },
      { key: 'achievements', label: 'Achievements', icon: Trophy },
      { key: 'drones', label: 'Drones', icon: Drone },
      { key: 'gallery', label: 'Gallery', icon: Images },
      // Super-admin only: putting someone on the current Board gives them the
      // Board tag, which grants super admin. Firestore rules enforce this too.
      { key: 'team', label: 'Board', icon: Award, superAdminOnly: true },
      { key: 'sponsors', label: 'Sponsors', icon: Handshake },
      { key: 'socials', label: 'Social links', icon: Share2 },
    ],
  },
  {
    name: 'People',
    tabs: [
      { key: 'contact_messages', label: 'Messages', icon: Mail },
      { key: 'team_members', label: 'Team', icon: Users, superAdminOnly: true },
    ],
  },
  {
    name: 'Activity',
    tabs: [
      { key: 'traffic', label: 'Traffic', icon: ChartNoAxesColumn },
      { key: 'logs', label: 'Logs', icon: ScrollText, superAdminOnly: true },
    ],
  },
];

const Admin = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  const [accessDenied, setAccessDenied] = useState(false);
  const resendTokenRef = useRef(null);
  const [showJoinForm, setShowJoinForm] = useState(false);
  const [requestSubmitted, setRequestSubmitted] = useState(false);
  const [userProfile, setUserProfile] = useState(null);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        // Fetch custom claims to check if the user is an admin. A fresh token, since
        // the saved one can be an hour old and miss access given or taken since. If
        // Google will not give a fresh one, the saved one still lets people in.
        const token = await currentUser.getIdTokenResult(true).catch(() => currentUser.getIdTokenResult());
        const isAdmin = token.claims.admin === true;
        const isSuperAdmin = token.claims.superAdmin === true;
        
        let isTeamMember = false;
        let isVerified = true;
        
        // Always check the user document to ensure they haven't been archived/deleted
        const userDoc = await getDoc(doc(db, 'users', currentUser.email.toLowerCase()));
        
        if (userDoc.exists()) {
          const data = userDoc.data();
          if (data.isArchived) {
            isTeamMember = false;
          } else {
            isTeamMember = true;
            if (data.status && data.status !== 'active') {
              isVerified = false;
            }
          }
        } else {
          // If no user doc exists, they are only a member if they possess admin claims (e.g. root fallback)
          isTeamMember = isAdmin;
        }

        if (!isTeamMember) {
          await signOut(auth);
          setAccessDenied('not_member');
          setLoading(false);
          return;
        }

        if (!isVerified) {
          // Keep this account's ID token (valid for an hour) so "Resend
          // Verification Email" can prove who is asking after we sign out.
          resendTokenRef.current = await currentUser.getIdToken();
          await signOut(auth);
          setAccessDenied('unverified');
          setLoading(false);
          return;
        }

        setUser({
          ...currentUser,
          isAdmin,
          isSuperAdmin
        });
      } catch (error) {
        console.error("Error checking claims:", error);
        // Firebase only reports a sign-in when the person changes, so while still
        // signed in to it, signing in again would do nothing.
        await signOut(auth).catch(() => {});
        setUser(null);
        notifyError('Your access could not be checked. Check your connection, then sign in again.');
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  useEffect(() => {
    if (!user || !user.email) return;
    const unsub = onSnapshot(doc(db, 'users', user.email.toLowerCase()), (snap) => {
      if (snap.exists()) {
        setUserProfile(snap.data());
      }
    });
    return () => unsub();
  }, [user]);

  const groups = user?.isAdmin
    ? TAB_GROUPS.map((group) => ({ ...group, tabs: group.tabs.filter((tab) => !tab.superAdminOnly || user.isSuperAdmin) }))
    : [];

  // The open tab is in the address (/admin?tab=events), so it survives a reload
  // and can be linked to. Non-admins only ever see their profile.
  const requested = searchParams.get('tab');
  const isAllowed = requested === 'profile' || groups.some((group) => group.tabs.some((tab) => tab.key === requested));
  const activeTab = isAllowed ? requested : user?.isAdmin ? 'home' : 'profile';

  const openTab = (key) => {
    setSearchParams({ tab: key });
    window.scrollTo(0, 0);
  };

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Login Error:", error);
      notifyError(`Could not sign in: ${error.message}`);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout Error:", error);
    }
  };

  const resendVerification = async () => {
    const idToken = resendTokenRef.current;
    if (!idToken) {
      notifyError('Sign in again, then resend the email.');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/resend-verification`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok) {
        notify('Verification email sent.');
      } else if (res.status === 401) {
        resendTokenRef.current = null;
        notifyError('Your sign-in has expired. Sign in again, then resend the email.');
      } else {
        const err = await res.json().catch(() => ({}));
        notifyError(err.error || 'The email could not be sent.');
      }
    } catch {
      notifyError('The email could not be sent. Check your connection and try again.');
    }
  };

  const renderActiveTab = () => {
    switch (activeTab) {
      case 'profile': return <ProfileTab user={user} />;
      case 'home': return <HomeSettingsTab user={user} onOpenTab={openTab} />;
      case 'achievements': return <AchievementsTab />;
      case 'gallery': return <GalleryTab />;
      case 'team': return <TeamTab />;
      case 'events': return <EventsTab user={user} />;
      case 'drones': return <DronesTab user={user} />;
      case 'sponsors': return <SponsorsTab user={user} />;
      case 'socials': return <SocialsTab />;
      case 'contact_messages': return <ContactMessagesAdmin />;
      case 'traffic': return <TrafficTab />;
      case 'team_members': return <TeamMembersTab user={user} />;
      case 'logs': return <LogsTab />;
      default: return null;
    }
  };

  // Everything before the dashboard is one card in the middle of the page.
  const renderGate = () => {
    if (loading) return <p className="admin-loading">Loading…</p>;

    if (showJoinForm) {
      return (
        <JoinRequestForm
          onCancel={() => setShowJoinForm(false)}
          onSuccess={() => {
            setShowJoinForm(false);
            setRequestSubmitted(true);
          }}
        />
      );
    }

    if (requestSubmitted) {
      return (
        <>
          <h1>Request sent</h1>
          <p>A super admin will look at it soon. You will get an email once it is approved.</p>
          <button type="button" onClick={() => setRequestSubmitted(false)} className="admin-btn">Back to sign in</button>
        </>
      );
    }

    if (accessDenied === 'unverified') {
      return (
        <>
          <h1>Check your email</h1>
          <p>Your request was approved, but this account is not active yet. Open the verification email we sent you and follow the link in it.</p>
          <button type="button" onClick={resendVerification} className="admin-btn is-main">Send the email again</button>
          <button type="button" onClick={() => setAccessDenied(false)} className="admin-btn">Use another account</button>
        </>
      );
    }

    if (accessDenied) {
      return (
        <>
          <h1>You are not on the team list</h1>
          <p>This Google account has no access. Use another one, or ask to join.</p>
          <button type="button" onClick={() => setShowJoinForm(true)} className="admin-btn is-main">Ask to join</button>
          <button type="button" onClick={() => setAccessDenied(false)} className="admin-btn">Use another account</button>
        </>
      );
    }

    return (
      <>
        <h1>Team sign in</h1>
        <p>Change what the website shows, read messages and keep your profile up to date.</p>
        <button type="button" onClick={handleLogin} className="admin-btn is-main">Sign in with Google</button>
        <button type="button" onClick={() => setShowJoinForm(true)} className="admin-btn">Ask to join</button>
      </>
    );
  };

  return (
    <div className="admin">
      <Feedback />
      {user && !loading ? (
        <div className="admin-shell">
          <AdminNav user={user} profile={userProfile} groups={groups} active={activeTab} onOpen={openTab} onSignOut={handleLogout} />
          <div className="admin-content" key={activeTab}>
            <ErrorBoundary>{renderActiveTab()}</ErrorBoundary>
          </div>
        </div>
      ) : (
        <div className="admin-gate"><div className="admin-glass">{renderGate()}</div></div>
      )}
    </div>
  );
};

export default Admin;
