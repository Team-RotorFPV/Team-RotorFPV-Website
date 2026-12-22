import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, addDoc, updateDoc, deleteDoc, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { deleteCloudinaryImage, logAdminAction, syncUserPermissions, fetchAdmins } from '../../lib/adminApi';
import { getGrantedTagIds, buildReadableMirrors } from '../../lib/tagGrants';
import { getDocs, getDoc } from 'firebase/firestore';
import { Plus, User } from 'lucide-react';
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

const formatBoardYear = (year) => {
  if (typeof year === 'string' && year.length === 4 && !isNaN(parseInt(year))) {
    return `${year}-${parseInt(year) + 1}`;
  }
  return year;
};

const EMPTY_MEMBER_FORM = {
  userId: '',
  role: '',
  category: 'leaders',
  order: 0,
  isActive: true
};

const CATEGORIES = [
  { key: 'leaders', name: 'Leaders' },
  { key: 'technical', name: 'Technical' },
  { key: 'essential', name: 'Essential' },
];

const TeamTab = () => {
  const [teamYears, setTeamYears] = useState([]);
  const [teamYearsData, setTeamYearsData] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [selectedTeamYear, setSelectedTeamYear] = useState('');
  const [newTeamYear, setNewTeamYear] = useState(null); // text while adding a year, or null
  const [editingTeamMemberId, setEditingTeamMemberId] = useState(null); // an id, 'new', or null
  const [isBusy, setIsBusy] = useState(false); // changing the current board, which takes a while
  const [uploading, upload] = useUpload();
  const [arrived, setArrived] = useState({});
  const [failed, setFailed] = useState(false);
  const loading = !['years', 'members', 'users', 'tags'].every(name => arrived[name]) && (failed ? 'failed' : true);
  const [usersList, setUsersList] = useState([]);
  const [tagsList, setTagsList] = useState([]);
  const [teamMemberFormData, setTeamMemberFormData] = useState(EMPTY_MEMBER_FORM);

  const namesOf = (userIds) => [...new Set(userIds)].map(id => usersList.find(u => u.id === id)?.name || id).join(', ');

  // The Board tag brings the Admin and Super Admin tags with it. Left behind,
  // they would keep this person a super admin. The access goes before the tags,
  // so trying again after a failure still finds the Board tag.
  const removeBoardAccess = async (userId) => {
    const userData = (await getDoc(doc(db, 'users', userId))).data();
    const boardTag = tagsList.find(t => t.name === 'Board');
    if (!boardTag || !userData?.tags?.includes(boardTag.id)) return;

    const boardTagIds = [boardTag.id, ...getGrantedTagIds(boardTag, tagsList)];
    const newTags = userData.tags.filter(t => !boardTagIds.includes(t));
    if (userData.email) await syncUserPermissions(userData.email, newTags, tagsList, await fetchAdmins());
    await updateDoc(doc(db, 'users', userId), { tags: newTags, tagNames: buildReadableMirrors(newTags, tagsList).tagNames });
  };

  const syncPublicBoardProfile = async (userId, role) => {
    const user = usersList.find((candidate) => candidate.id === userId);
    if (!user) return;

    await setDoc(doc(db, 'public_board_profiles', userId), {
      name: user.name || '',
      image: user.image || '',
      role: role || '',
      linkedin: user.linkedin || '',
      github: user.github || '',
      updatedAt: serverTimestamp()
    }, { merge: true });
  };

  useEffect(() => {
    const arrive = (name) => setArrived(prev => ({ ...prev, [name]: true }));
    const fail = () => setFailed(true);
    const qTeamYears = query(collection(db, 'team_years'), orderBy('year', 'desc'));
    const unsubYears = listen(qTeamYears, (snapshot) => {
      const dataStrings = snapshot.docs.map(d => d.data().year);
      const dataObjects = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setTeamYears(dataStrings);
      setTeamYearsData(dataObjects);
      if (dataStrings.length > 0) {
        setSelectedTeamYear(prev => prev || dataStrings[0]);
      }
      arrive('years');
    }, fail);

    const qTeamMembers = query(collection(db, 'team_members'), orderBy('order', 'asc'));
    const unsubMembers = listen(qTeamMembers, (snapshot) => {
      const data = snapshot.docs.map(d => {
        const member = d.data();
        if (member.category === 'miscellaneous') member.category = 'essential';
        return { id: d.id, ...member };
      });
      setTeamMembers(data);
      arrive('members');
    }, fail);

    const unsubUsers = listen(query(collection(db, 'users'), orderBy('name', 'asc')), (snapshot) => {
      setUsersList(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      arrive('users');
    }, fail);

    const unsubTags = listen(query(collection(db, 'tags')), (snapshot) => {
      setTagsList(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      arrive('tags');
    }, fail);

    return () => {
      unsubYears();
      unsubMembers();
      unsubUsers();
      unsubTags();
    };
  }, []);

  const handleAddYear = async () => {
    const year = newTeamYear.trim();
    // Year becomes the Firestore document ID, so enforce a strict 4-digit
    // format (e.g. "2025") — rejects free-text that would create junk doc IDs.
    if (!/^\d{4}$/.test(year)) {
      notifyError('Enter the year the board starts, such as 2026.');
      return false;
    }
    try {
      const existingYearDoc = await getDoc(doc(db, 'team_years', year));
      if (existingYearDoc.exists()) {
        notifyError(`The ${formatBoardYear(year)} board already exists.`);
        return false;
      }
      await setDoc(doc(db, 'team_years', year), {
        year,
        isCurrent: false,
        createdAt: serverTimestamp()
      });
      await logAdminAction('CREATE', 'TeamYear', `Added new team year: ${year}`);
      
      // Calculate the latest year from Firestore, not a possibly delayed
      // realtime snapshot (important when a year was just deleted/re-created).
      const yearsSnapshot = await getDocs(collection(db, 'team_years'));
      const validYears = yearsSnapshot.docs
        .map(yearDoc => parseInt(yearDoc.data().year, 10))
        .filter(Number.isFinite)
        .filter(existingYear => existingYear !== parseInt(year, 10));
      const maxYear = validYears.length > 0 ? Math.max(...validYears) : 0;
      
      if (parseInt(year, 10) > maxYear) {
        // Wait for the complete transition. This prevents a newly created year
        // from being displayed or edited before its current-board state is set.
        const transitioned = await handleMakeCurrent(year, true);
        if (!transitioned) {
          throw new Error(`Could not make ${year} the current board.`);
        }
      }
      
      setSelectedTeamYear(year);
      notify(`${formatBoardYear(year)} board added.`);
      return true;
    } catch (error) {
      console.error("Add Year Error:", error);
      notifyError(`The board was not added. ${error.message}`);
      return false;
    }
  };

  const handleDeleteYear = async (year) => {
    if (await confirmAction({ title: `Delete the ${formatBoardYear(year)} board?`, text: 'Everyone on it leaves the Board page, and the tags they got from it are removed. Their profiles stay. This cannot be undone.', action: 'Delete the board' })) {
      setIsBusy(true);
      try {
        // Use fresh data so deletion cannot leave behind records that the
        // realtime listeners have not received yet.
        const [yearsSnapshot, membersSnapshot, tagsSnapshot, currentAdmins] = await Promise.all([
          getDocs(collection(db, 'team_years')),
          getDocs(collection(db, 'team_members')),
          getDocs(collection(db, 'tags')),
          fetchAdmins()
        ]);
        const currentYears = yearsSnapshot.docs.map(yearDoc => ({ id: yearDoc.id, ...yearDoc.data() }));
        const deletedMembers = membersSnapshot.docs
          .map(memberDoc => ({ id: memberDoc.id, ...memberDoc.data() }))
          .filter(member => member.year === year);
        const currentTags = tagsSnapshot.docs.map(tagDoc => ({ id: tagDoc.id, ...tagDoc.data() }));
        const yearObj = currentYears.find(teamYear => teamYear.year === year);
        const wasCurrent = yearObj?.isCurrent;
        const activeBoardUserIds = new Set(
          membersSnapshot.docs
            .map(memberDoc => memberDoc.data())
            .filter(member => member.year !== year && currentYears.some(teamYear => teamYear.isCurrent && teamYear.year === member.year))
            .map(member => member.userId)
            .filter(Boolean)
        );

        // A deleted board year removes its members' tag assignments as well.
        // The sole exception is a member who is still on another active board.
        const failed = [];
        const exBoardTag = currentTags.find(tag => tag.name === `Ex-Board-${year}`);
        for (const m of deletedMembers) {
          try {
            if (!m.userId) continue;
            const userDocSnap = await getDoc(doc(db, 'users', m.userId));
            if (userDocSnap.exists()) {
              const uData = userDocSnap.data();
              const newTags = activeBoardUserIds.has(m.userId) ? (uData.tags || []) : [];
              if (newTags.length !== (uData.tags || []).length) {
                // Access first: if that fails they keep their tags, so Team still
                // shows what they can do.
                if (uData.email) {
                  await syncUserPermissions(uData.email, newTags, currentTags, currentAdmins);
                }
                await updateDoc(doc(db, 'users', m.userId), { tags: newTags, tagNames: buildReadableMirrors(newTags, currentTags).tagNames });
              }
            }
          } catch (memberErr) {
            console.error(`Failed to clean up deleted board member ${m.userId}:`, memberErr);
            failed.push(m.userId);
          }
        }

        // The team-member records are part of the year and must not survive a
        // deletion; otherwise they reappear when the same year is created.
        await Promise.all(deletedMembers.map(member => deleteDoc(doc(db, 'team_members', member.id))));
        if (exBoardTag) await deleteDoc(doc(db, 'tags', exBoardTag.id));
        await deleteDoc(doc(db, 'team_years', year));
        await logAdminAction('DELETE', 'TeamYear', `Deleted team year: ${year}`);
        
        const remainingYears = currentYears.filter(teamYear => teamYear.year !== year).map(teamYear => teamYear.year);
        if (selectedTeamYear === year) {
          setSelectedTeamYear(remainingYears[0] || '');
        }
        
        // If we deleted the active board, fallback to the next highest year automatically
        if (wasCurrent && remainingYears.length > 0) {
          const validRemaining = remainingYears.map(y => parseInt(y)).filter(y => !isNaN(y));
          if (validRemaining.length > 0) {
            const maxRemainingYear = Math.max(...validRemaining).toString();
            await handleMakeCurrent(maxRemainingYear, true, year);
          }
        }
        
        if (failed.length > 0) notifyError(`The board is deleted, but ${namesOf(failed)} kept their access. Take away their tags in Team.`);
        else notify(`${formatBoardYear(year)} board deleted.`);
      } catch (error) {
        console.error("Delete Year Error:", error);
        notifyError('The board was not deleted completely. Check the list, then try again.');
      } finally {
        setIsBusy(false);
      }
    }
  };

  const change = (name) => (value) => setTeamMemberFormData(prev => ({ ...prev, [name]: value }));

  const handleTeamMemberAdd = () => {
    const orders = teamMembers.filter(m => m.year === selectedTeamYear).map(m => Number(m.order) || 0);
    setTeamMemberFormData({ ...EMPTY_MEMBER_FORM, order: Math.max(-1, ...orders) + 1 });
    setUserSearchQuery('');
    setEditingTeamMemberId('new');
  };

  const handleTeamMemberEdit = (item) => {
    setUserSearchQuery('');
    setTeamMemberFormData({
      userId: item.userId || '',
      role: item.role || '',
      category: item.category || 'leaders',
      order: item.order || 0,
      isActive: item.isActive !== false // default to true if undefined
    });
    setEditingTeamMemberId(item.id);
  };

  const handleTeamMemberDelete = async (member) => {
    const name = usersList.find(u => u.id === member.userId)?.name || member.name || 'this person';
    const isOnCurrentBoard = teamYearsData.find(y => y.year === member.year)?.isCurrent;
    if (await confirmAction({ title: `Take ${name} off this board?`, text: isOnCurrentBoard ? 'They also lose the Board tag and the admin access that comes with it. Their profile stays.' : 'Their profile stays.', action: 'Take off the board' })) {
      try {
        if (isOnCurrentBoard && member.userId) await removeBoardAccess(member.userId);
        await deleteDoc(doc(db, 'team_members', member.id));
        await logAdminAction('DELETE', 'TeamMember', `Deleted team member record: ${member.id}`);
        notify(`${name} is off the board.`);
      } catch (error) {
        console.error("Delete Error:", error);
        notifyError(error.message?.startsWith('Access for') ? error.message : 'This did not finish. Check the list and their tags, then try again.');
      }
    }
  };

  const getOrCreateTag = async (tagName, grantsAdmin, grantsSuperAdmin, currentTagsList) => {
    let tag = currentTagsList.find(t => t.name === tagName);
    let updatedTagsList = [...currentTagsList];
    
    if (!tag) {
      const newTagRef = await addDoc(collection(db, 'tags'), {
        name: tagName,
        grantsAdmin: grantsAdmin,
        grantsSuperAdmin: grantsSuperAdmin,
        isGroup: true,
        isExMember: tagName.startsWith('Ex-Board'),
        grantsTags: []
      });
      tag = { id: newTagRef.id, name: tagName, grantsAdmin, grantsSuperAdmin, grantsTags: [] };
      updatedTagsList.push(tag);
    } else if ((grantsAdmin && !tag.grantsAdmin) || (grantsSuperAdmin && !tag.grantsSuperAdmin)) {
      // Force update if it exists but lacks permissions
      await updateDoc(doc(db, 'tags', tag.id), {
        grantsAdmin: tag.grantsAdmin || grantsAdmin,
        grantsSuperAdmin: tag.grantsSuperAdmin || grantsSuperAdmin
      });
      tag.grantsAdmin = tag.grantsAdmin || grantsAdmin;
      tag.grantsSuperAdmin = tag.grantsSuperAdmin || grantsSuperAdmin;
      updatedTagsList = updatedTagsList.map(t => t.id === tag.id ? tag : t);
    }
    
    return { tag, updatedTagsList };
  };

  const handleMakeCurrent = async (yearStr, skipConfirm = false, deletedYear = null) => {
    if (!skipConfirm && !await confirmAction({ title: `Make ${formatBoardYear(yearStr)} the current board?`, text: 'Its members become super admins. The board before it gets the Ex-Board tag and loses that access.', action: 'Make it current' })) return;

    setIsBusy(true);
    try {
      // Read fresh data instead of relying on snapshot state. In particular,
      // a just-created year is not guaranteed to be present in React state yet.
      const [yearsSnapshot, membersSnapshot, currentAdmins] = await Promise.all([
        getDocs(collection(db, 'team_years')),
        getDocs(collection(db, 'team_members')),
        fetchAdmins()
      ]);
      const failed = []; // people whose tags or access could not be changed
      const currentYears = yearsSnapshot.docs.map(yearDoc => ({ id: yearDoc.id, ...yearDoc.data() }));
      const currentMembers = membersSnapshot.docs.map(memberDoc => ({ id: memberDoc.id, ...memberDoc.data() }));

      // 1. Find ALL outgoing current years (in case of inconsistent state)
      const outgoingYearDocs = currentYears.filter(y => y.isCurrent && y.year !== yearStr && y.year !== deletedYear);
      const incomingYear = currentYears.find(y => y.year === yearStr);
      if (!incomingYear) throw new Error(`Team year ${yearStr} does not exist.`);

      // The board status is the primary operation. Commit it before tag and
      // permission work, which depends on extra Firestore/API calls and may
      // legitimately fail independently.
      await Promise.all([
        ...outgoingYearDocs.map(outgoingYear => updateDoc(doc(db, 'team_years', outgoingYear.id), { isCurrent: false })),
        updateDoc(doc(db, 'team_years', incomingYear.id), { isCurrent: true })
      ]);

      const tagsSnapshot = await getDocs(collection(db, 'tags'));

      // Ensure 'Board' tag exists
      let currentTags = tagsSnapshot.docs.map(tagDoc => ({ id: tagDoc.id, ...tagDoc.data() }));
      const { tag: boardTag, updatedTagsList: afterBoard } = await getOrCreateTag('Board', true, true, currentTags);
      currentTags = afterBoard;
      const resolvedBoardGrantIds = getGrantedTagIds(boardTag, currentTags);

      // Persist the normalized form so the Tags UI accurately shows the
      // checked defaults the next time Board is edited.
      if (JSON.stringify(boardTag.grantsTags || []) !== JSON.stringify(resolvedBoardGrantIds)) {
        await updateDoc(doc(db, 'tags', boardTag.id), { grantsTags: resolvedBoardGrantIds });
        boardTag.grantsTags = resolvedBoardGrantIds;
        currentTags = currentTags.map(tag => tag.id === boardTag.id ? boardTag : tag);
      }
      
      let exBoardTag = null;

      if (outgoingYearDocs.length > 0) {
        for (const outgoingYearDoc of outgoingYearDocs) {
          // Create Ex-Board tag for outgoing year
          const { tag: eTag, updatedTagsList: afterEx } = await getOrCreateTag(`Ex-Board-${outgoingYearDoc.year}`, false, false, currentTags);
          exBoardTag = eTag;
          currentTags = afterEx;
          
          // Find members of outgoing board
          const outgoingMembers = currentMembers.filter(m => m.year === outgoingYearDoc.year);
          for (const m of outgoingMembers) {
            try {
              if (!m.userId) continue;
              const userDocSnap = await getDoc(doc(db, 'users', m.userId));
              if (userDocSnap.exists()) {
                const uData = userDocSnap.data();
                // An outgoing board member keeps only the Ex-Board identity
                // and that tag's explicit defaults; all prior team tags are
                // intentionally cleared.
                const newTags = [...new Set([
                  exBoardTag.id,
                  ...getGrantedTagIds(exBoardTag, currentTags)
                ])];
                const tagsChanged = newTags.length !== (uData.tags || []).length
                  || newTags.some(tagId => !(uData.tags || []).includes(tagId));
                
                if (tagsChanged) {
                  await updateDoc(doc(db, 'users', m.userId), { tags: newTags, tagNames: buildReadableMirrors(newTags, currentTags).tagNames });
                }
                // Repair permissions even when the Board tag was already
                // present but an earlier partial transition skipped the claim.
                if (uData.email) {
                  await syncUserPermissions(uData.email, newTags, currentTags, currentAdmins);
                }
              }
            } catch (memberErr) {
              console.error(`Failed to transition outgoing member ${m.userId}:`, memberErr);
              failed.push(m.userId);
            }
          }
          
        }
      }

      // 2. Update members of new current board (give them 'Board' tag, remove their Ex-Board tag if it exists)
      const incomingMembers = currentMembers.filter(m => m.year === yearStr);
      let incomingExBoardTag = currentTags.find(t => t.name === `Ex-Board-${yearStr}`);
      
      for (const m of incomingMembers) {
        try {
          if (!m.userId) continue;
          const userDocSnap = await getDoc(doc(db, 'users', m.userId));
          if (userDocSnap.exists()) {
          const uData = userDocSnap.data();
            // Current-board membership replaces all previous team roles. Keep
            // Board and its configured defaults only.
            const newTags = [...new Set([boardTag.id, ...resolvedBoardGrantIds])];
            const tagsChanged = newTags.length !== (uData.tags || []).length
              || newTags.some(tagId => !(uData.tags || []).includes(tagId));
            
            if (tagsChanged) {
              await updateDoc(doc(db, 'users', m.userId), { tags: newTags, tagNames: buildReadableMirrors(newTags, currentTags).tagNames });
            }
            // The tag can predate a failed permission update, so reconcile
            // every current-board member, even when their tags are unchanged.
            if (uData.email) {
              await syncUserPermissions(uData.email, newTags, currentTags, currentAdmins);
            }
          }
        } catch (memberErr) {
          console.error(`Failed to transition incoming member ${m.userId}:`, memberErr);
          failed.push(m.userId);
        }
      }

      // Reconcile any incomplete historical transition. A person on an older
      // board must not retain Board unless they are also on this current board.
      // This is intentionally run for "Sync Board Tags" as well.
      const incomingUserIds = new Set(incomingMembers.map(member => member.userId).filter(Boolean));
      const staleBoardUserIds = [...new Set(
        currentMembers
          .filter(member => member.userId && !incomingUserIds.has(member.userId))
          .map(member => member.userId)
      )];

      for (const userId of staleBoardUserIds) {
        try {
          const userDocSnap = await getDoc(doc(db, 'users', userId));
          if (!userDocSnap.exists()) continue;

          const uData = userDocSnap.data();
          if (!uData.tags?.includes(boardTag.id)) continue;

          const previousYear = currentMembers
            .filter(member => member.userId === userId && member.year !== yearStr)
            .map(member => member.year)
            .filter(Boolean)
            .sort((a, b) => Number(b) - Number(a))[0];
          let newTags = [];

          if (previousYear) {
            const { tag: repairedExBoardTag, updatedTagsList } = await getOrCreateTag(
              `Ex-Board-${previousYear}`, false, false, currentTags
            );
            currentTags = updatedTagsList;
            newTags = [...new Set([
              repairedExBoardTag.id,
              ...getGrantedTagIds(repairedExBoardTag, currentTags)
            ])];
          }

          await updateDoc(doc(db, 'users', userId), { tags: newTags, tagNames: buildReadableMirrors(newTags, currentTags).tagNames });
          if (uData.email) {
            await syncUserPermissions(uData.email, newTags, currentTags, currentAdmins);
          }
        } catch (memberErr) {
          console.error(`Failed to reconcile former board member ${userId}:`, memberErr);
          failed.push(userId);
        }
      }
      
      // If the incoming year had an Ex-Board tag, delete the tag entirely since they are active again
      if (incomingExBoardTag) {
        try {
          await deleteDoc(doc(db, 'tags', incomingExBoardTag.id));
        } catch (err) {
          console.error("Failed to delete old Ex-Board tag:", err);
        }
      }

      if (failed.length > 0) notifyError(`Access was not changed for ${namesOf(failed)}. Open the ${formatBoardYear(yearStr)} board and press Fix the tags.`);
      else if (!skipConfirm) notify(`${formatBoardYear(yearStr)} is now the current board.`);
      return { failed };

    } catch (e) {
      console.error("Error transitioning board:", e);
      if (!skipConfirm) notifyError('The current board was not changed. Try again.');
      return null;
    } finally {
      setIsBusy(false);
    }
  };

  const handleSyncBoardTags = async () => {
    const result = await handleMakeCurrent(selectedTeamYear, true);
    if (!result) notifyError('The tags were not updated. Try again.');
    else if (result.failed.length === 0) notify('Tags and access match this board again.');
  };

  const handleTeamMemberSave = async () => {
    if (!teamMemberFormData.userId) {
      notifyError('Choose a person first.');
      return false;
    }

    // Validation: Enforce Unique(userId + year)
    const isDuplicate = teamMembers.some(
      m => m.year === selectedTeamYear && m.userId === teamMemberFormData.userId && m.id !== editingTeamMemberId
    );
    if (isDuplicate) {
      notifyError('They are already on this board.');
      return false;
    }

    const dataToSave = {
      year: selectedTeamYear,
      userId: teamMemberFormData.userId,
      role: teamMemberFormData.role,
      category: teamMemberFormData.category,
      order: Number(teamMemberFormData.order),
      isActive: teamMemberFormData.isActive,
      updatedAt: serverTimestamp()
    };

    try {
      // Read the year directly so a member added immediately after creating a
      // year still receives the Board tag and its super-admin permission.
      const isCurrentBoard = (await getDoc(doc(db, 'team_years', selectedTeamYear))).data()?.isCurrent;

      // Someone else takes this place, so whoever had it leaves the board.
      const previousUserId = teamMembers.find(m => m.id === editingTeamMemberId)?.userId;
      if (isCurrentBoard && previousUserId && previousUserId !== dataToSave.userId) await removeBoardAccess(previousUserId);

      if (editingTeamMemberId === 'new') {
        dataToSave.createdAt = serverTimestamp();
        await addDoc(collection(db, 'team_members'), dataToSave);
        await logAdminAction('CREATE', 'TeamMember', `Added team member record for ${dataToSave.userId}`);
      } else {
        await updateDoc(doc(db, 'team_members', editingTeamMemberId), dataToSave);
        await logAdminAction('UPDATE', 'TeamMember', `Updated team member record for ${dataToSave.userId}`);
      }

      await syncPublicBoardProfile(dataToSave.userId, dataToSave.role);

      // Automate tags if this board is the Current Board
      if (isCurrentBoard) {
        // The Board tag may have been created by the year transition only
        // moments earlier, before the realtime listener has updated state.
        const [tagsSnapshot, currentAdmins] = await Promise.all([
          getDocs(collection(db, 'tags')),
          fetchAdmins()
        ]);
        const currentTags = tagsSnapshot.docs.map(tagDoc => ({ id: tagDoc.id, ...tagDoc.data() }));
        const { tag: boardTag, updatedTagsList } = await getOrCreateTag('Board', true, true, currentTags);
        const resolvedBoardGrantIds = getGrantedTagIds(boardTag, updatedTagsList);
        const userDocSnap = await getDoc(doc(db, 'users', dataToSave.userId));
        if (userDocSnap.exists()) {
          const uData = userDocSnap.data();
          const newTags = [...new Set([boardTag.id, ...resolvedBoardGrantIds])];
          const tagsChanged = newTags.length !== (uData.tags || []).length
            || newTags.some(tagId => !(uData.tags || []).includes(tagId));
          if (tagsChanged) {
            await updateDoc(doc(db, 'users', dataToSave.userId), { tags: newTags, tagNames: buildReadableMirrors(newTags, updatedTagsList).tagNames });
          }
          if (uData.email) {
            await syncUserPermissions(uData.email, newTags, updatedTagsList, currentAdmins);
          }
        }
      }

      notify('Saved.');
      return true;
    } catch (error) {
      console.error("Save Error:", error);
      notifyError(error.message?.startsWith('Access for') ? error.message : 'This did not finish. Check the list and their tags, then try again.');
      return false;
    }
  };

  const handleSeniorCoreUpload = async ([file]) => {
    const data = await upload(file, 'board/senior-core');
    if (!data) return;
    try {
      const oldPhoto = selectedYearDoc?.seniorCorePhoto;
      await setDoc(doc(db, 'team_years', selectedTeamYear), {
        seniorCorePhoto: data.secure_url,
        updatedAt: serverTimestamp()
      }, { merge: true });
      await deleteCloudinaryImage(oldPhoto);
      notify('Senior core photo saved.');
    } catch (error) {
      console.error("Save Error:", error);
      notifyError('The photo was not saved. You might not have permission.');
    }
  };

  const handleDeleteSeniorCore = async () => {
    if (!await confirmAction({ title: 'Remove the senior core photo?', text: `It disappears from the ${formatBoardYear(selectedTeamYear)} board.`, action: 'Remove' })) return;
    try {
      const oldPhoto = selectedYearDoc.seniorCorePhoto;
      await updateDoc(doc(db, 'team_years', selectedTeamYear), {
        seniorCorePhoto: null
      });
      await deleteCloudinaryImage(oldPhoto);
      notify('Senior core photo removed.');
    } catch (error) {
      console.error("Delete Error:", error);
      notifyError('The photo was not removed. You might not have permission.');
    }
  };

  const selectedYearDoc = teamYearsData.find(y => y.year === selectedTeamYear);

  const [userSearchQuery, setUserSearchQuery] = useState('');
  
  const filteredUsers = usersList.filter(u => {
    const q = userSearchQuery.toLowerCase();
    return (u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q) || u.id?.toLowerCase().includes(q));
  });

  const chosenUser = usersList.find(u => u.id === teamMemberFormData.userId);
  const yearMembers = teamMembers.filter(m => m.year === selectedTeamYear);

  const boardHead = { title: 'Board', text: 'Who is on the Board page. People on the current board are super admins here.', page: '/board' };
  if (loading) return <><TabHead {...boardHead} /><Loading state={loading} /></>;

  return (
    <>
      <TabHead {...boardHead}>
        {selectedTeamYear && <button type="button" className="admin-btn is-main" onClick={handleTeamMemberAdd}><Plus size={18} aria-hidden="true" />Add person</button>}
      </TabHead>

      <div className="admin-tabs" role="group" aria-label="Board year">
        {teamYears.map(year => (
          <button key={year} type="button" aria-pressed={selectedTeamYear === year} onClick={() => setSelectedTeamYear(year)}>
            {formatBoardYear(year)}
            {teamYearsData.find(y => y.year === year)?.isCurrent && <em className="admin-tag is-on">Current</em>}
          </button>
        ))}
        <button type="button" onClick={() => setNewTeamYear('')}><Plus size={16} aria-hidden="true" />Add year</button>
      </div>

      {!selectedTeamYear && <p className="admin-empty">No boards yet. Add the first year.</p>}

      {selectedTeamYear && yearMembers.length === 0 && <p className="admin-empty">Nobody is on the {formatBoardYear(selectedTeamYear)} board yet.</p>}

      {CATEGORIES.map(({ key, name }) => {
        const members = yearMembers.filter(m => m.category === key);
        return members.length > 0 && (
          <section key={key} className="admin-section">
            <h2>{name}</h2>
            <ul className="admin-list is-columns">
              {members.map(member => {
                // Resolve user details
                const resolvedUser = usersList.find(u => u.id === member.userId) || { name: member.name || 'Unknown person', image: member.image };
                return (
                  <Row
                    key={member.id}
                    picture={resolvedUser.image ? cloudinaryWidth(resolvedUser.image, 200) : <User size={20} aria-hidden="true" />}
                    shape="round"
                    title={resolvedUser.name}
                    tag={!member.isActive && 'Hidden'}
                    detail={member.role}
                    isHidden={!member.isActive}
                    onOpen={() => handleTeamMemberEdit(member)}
                    onDelete={() => handleTeamMemberDelete(member)}
                  />
                );
              })}
            </ul>
          </section>
        );
      })}

      {selectedTeamYear && (
        <section className="admin-section">
          <h2>The {formatBoardYear(selectedTeamYear)} board</h2>
          <div className="admin-year">
            <FileField
              label="Senior core photo"
              hint="The group photo at the end of this board."
              value={selectedYearDoc?.seniorCorePhoto}
              onFiles={handleSeniorCoreUpload}
              onRemove={selectedYearDoc?.seniorCorePhoto ? handleDeleteSeniorCore : undefined}
              uploading={uploading}
            />
            <div className="admin-actions">
              {selectedYearDoc?.isCurrent ? (
                <div>
                  <p><strong>Tags look wrong?</strong>Gives everyone on this board the Board tag and access again, and takes it from people who left.</p>
                  <button type="button" className="admin-btn" onClick={handleSyncBoardTags} disabled={isBusy}>{isBusy ? 'Working…' : 'Fix the tags'}</button>
                </div>
              ) : (
                <div>
                  <p><strong>Make this the current board</strong>Its members become super admins, and the board before it becomes ex-board.</p>
                  <button type="button" className="admin-btn" onClick={() => handleMakeCurrent(selectedTeamYear)} disabled={isBusy}>{isBusy ? 'Working…' : 'Make it current'}</button>
                </div>
              )}
              <div>
                <p><strong>Delete this board</strong>Removes the year and everyone on it. Their profiles stay.</p>
                <button type="button" className="admin-btn is-danger" onClick={() => handleDeleteYear(selectedTeamYear)} disabled={isBusy}>Delete</button>
              </div>
            </div>
          </div>
        </section>
      )}

      {newTeamYear !== null && (
        <EditorPanel title="Add year" value={newTeamYear} onSave={handleAddYear} onClose={() => setNewTeamYear(null)} saveLabel="Add year">
          <Field
            label="Year the board starts"
            value={newTeamYear}
            onChange={setNewTeamYear}
            inputMode="numeric"
            required
            placeholder="2026"
            hint={/^\d{4}$/.test(newTeamYear.trim())
              ? `Shown as ${formatBoardYear(newTeamYear.trim())}.${teamYears.every(year => Number(newTeamYear) > Number(year)) ? ' It is the newest, so it becomes the current board: the board before it loses super admin access.' : ''}`
              : 'Four digits. 2026 is shown as 2026-2027.'}
          />
        </EditorPanel>
      )}

      {editingTeamMemberId && (
        <EditorPanel title={editingTeamMemberId === 'new' ? 'Add person' : 'Edit person'} value={teamMemberFormData} onSave={handleTeamMemberSave} onClose={() => setEditingTeamMemberId(null)}>
          {teamMemberFormData.userId ? (
            <div className="admin-field">
              <span className="admin-label">Person</span>
              <ul className="admin-list">
                <Row
                  picture={chosenUser?.image || <User size={20} aria-hidden="true" />}
                  shape="round"
                  title={chosenUser?.name || teamMemberFormData.userId}
                  detail={chosenUser ? chosenUser.email || chosenUser.id : 'No profile with this email'}
                >
                  <button type="button" className="admin-btn is-small" onClick={() => change('userId')('')}>Change</button>
                </Row>
              </ul>
              <p className="admin-hint">Their photo, name and links come from their profile.</p>
            </div>
          ) : (
            <div className="admin-field">
              <Field label="Person" type="search" value={userSearchQuery} onChange={setUserSearchQuery} placeholder="Search by name or email" />
              <ul className="admin-list is-scrolling">
                {filteredUsers.map(u => (
                  <Row key={u.id} picture={u.image || <User size={20} aria-hidden="true" />} shape="round" title={u.name || u.id} detail={u.email || u.id} openLabel="Choose" onOpen={() => change('userId')(u.id)} />
                ))}
              </ul>
              {filteredUsers.length === 0 && <p className="admin-hint">Nobody matches. People need a profile first; add them in Team.</p>}
            </div>
          )}
          <Field label="Role" value={teamMemberFormData.role} onChange={change('role')} required placeholder="Captain" />
          <div className="admin-pair">
            <Field label="Group" as="select" value={teamMemberFormData.category} onChange={change('category')}>
              {CATEGORIES.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
            </Field>
            <Field label="Position in the group" type="number" value={teamMemberFormData.order} onChange={change('order')} required hint="Lower numbers come first." />
          </div>
          <Switch label="Show on the website" checked={teamMemberFormData.isActive} onChange={change('isActive')} />
        </EditorPanel>
      )}
    </>
  );
};

export default TeamTab;
