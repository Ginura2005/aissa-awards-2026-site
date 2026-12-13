import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import {
  collection, getDocs, addDoc, deleteDoc, doc, getDoc, updateDoc
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Users, Plus, Trash2, Edit2, Check, X, ChevronDown, Lock, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';

const ROLES = ['Member', 'President', 'Vice President', 'Secretary', 'Treasurer', 'Teacher in Charge', 'Teacher', 'Other'];

export default function GuestEdit() {
  const { schoolId, token } = useParams<{ schoolId: string; token: string }>();
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [schoolName, setSchoolName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  // Add form state
  const [addName, setAddName] = useState('');
  const [addRole, setAddRole] = useState('Member');
  const [addingMember, setAddingMember] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);

  // Edit state
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('');

  const isViewOnly = token === 'SETUP';

  useEffect(() => {
    if (!schoolId || !token) { setLoading(false); return; }
    fetchData();
  }, [schoolId, token]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const schoolDoc = await getDoc(doc(db, 'leaderboard', schoolId!));
      if (schoolDoc.exists()) setSchoolName(schoolDoc.data().schoolName || schoolId!);
      const snap = await getDocs(collection(db, `eventRegistration/${schoolId}/members`));
      setMembers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch {
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addName.trim()) return;
    setAddingMember(true);
    try {
      const docRef = await addDoc(collection(db, `eventRegistration/${schoolId}/members`), {
        name: addName.trim(),
        role: addRole,
        addedAt: new Date().toISOString(),
        addedVia: 'guestEdit',
        sessionToken: token,
      });
      setMembers(prev => [...prev, { id: docRef.id, name: addName.trim(), role: addRole }]);
      setAddName('');
      setAddRole('Member');
      setShowAddForm(false);
      toast.success(`${addName.trim()} added`);
    } catch {
      toast.error('Failed to add member');
    } finally {
      setAddingMember(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    setConfirmDelete(null);
    try {
      await deleteDoc(doc(db, `eventRegistration/${schoolId}/members/${id}`));
      setMembers(prev => prev.filter(m => m.id !== id));
      toast.success(`${name} removed`);
    } catch {
      toast.error('Failed to remove member');
    }
  };

  const startEdit = (m: any) => {
    setEditId(m.id);
    setEditName(m.name);
    setEditRole(m.role || 'Member');
    setShowAddForm(false);
  };

  const handleSaveEdit = async () => {
    if (!editName.trim() || !editId) return;
    try {
      await updateDoc(doc(db, `eventRegistration/${schoolId}/members/${editId}`), {
        name: editName.trim(),
        role: editRole,
        sessionToken: token,
      });
      setMembers(prev => prev.map(m => m.id === editId ? { ...m, name: editName.trim(), role: editRole } : m));
      setEditId(null);
      toast.success('Saved');
    } catch {
      toast.error('Failed to save');
    }
  };

  const handleSubmit = async () => {
    if (members.length === 0) { toast.error('Please add at least one member before submitting.'); return; }
    setSubmitting(true);
    try {
      await updateDoc(doc(db, 'leaderboard', schoolId!), {
        guestEditSubmitted: true,
        guestEditSubmittedAt: new Date().toISOString(),
        guestEditMemberCount: members.length,
      });
      setSubmitted(true);
      toast.success('Submitted! The registration team has been notified.');
    } catch {
      toast.error('Failed to submit. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black-primary flex items-center justify-center">
        <div className="animate-spin w-10 h-10 border-2 border-gold-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!token || !schoolId) {
    return (
      <div className="min-h-screen bg-black-primary flex flex-col items-center justify-center px-6 text-center">
        <div className="text-5xl mb-5">🚫</div>
        <h1 className="text-2xl text-white font-bold mb-2">Invalid Link</h1>
        <p className="text-text-muted text-sm">Please ask the registration desk for a valid QR code.</p>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-black-primary flex flex-col items-center justify-center px-6 text-center">
        <div className="w-20 h-20 rounded-full bg-green-500/10 border-2 border-green-500/40 flex items-center justify-center mx-auto mb-6">
          <Check className="w-10 h-10 text-green-400" />
        </div>
        <h1 className="text-2xl font-serif font-bold text-white mb-2">Submitted!</h1>
        <p className="text-text-muted text-sm mb-1">Your member list has been sent to the registration team.</p>
        <p className="text-gold-primary/70 text-xs mt-4">AISSA Awards 2026</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black-primary pb-36">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-black-primary/95 backdrop-blur-md border-b border-border-gold px-4 py-4">
        <p className="text-[10px] text-gold-primary/60 uppercase tracking-[0.25em] mb-0.5">AISSA Awards 2026</p>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-white font-serif font-bold text-lg leading-tight truncate">{schoolName || 'Member Registration'}</h1>
            <p className="text-text-muted text-xs mt-0.5">{members.length} member{members.length !== 1 ? 's' : ''} registered</p>
          </div>
          {isViewOnly && (
            <span className="flex-shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 bg-yellow-500/10 text-yellow-500 border border-yellow-500/20 rounded-sm text-[10px] uppercase font-bold tracking-wider">
              <Lock className="w-3 h-3" /> View Only
            </span>
          )}
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 pt-5 space-y-4">

        {/* View Only notice */}
        {isViewOnly && (
          <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-sm">
            <h4 className="text-yellow-500 font-bold text-sm mb-1">View Only Mode</h4>
            <p className="text-text-muted text-xs leading-relaxed">
              This list is currently locked. To add, edit, or remove members, please scan the <strong className="text-white">Edit QR</strong> code shown at the registration desk.
            </p>
          </div>
        )}

        {/* Instructions (edit mode only) */}
        {!isViewOnly && (
          <div className="bg-gold-primary/5 border border-gold-primary/20 rounded-lg p-4">
            <p className="text-text-muted text-sm leading-relaxed">
              Add all members attending the event from your school. You can edit or remove entries before submitting.
              Once submitted, the registration team will take over.
            </p>
          </div>
        )}

        {/* Member list */}
        <div className="bg-black-surface border border-border-gold/50 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border-gold/30">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-gold-primary" />
              <span className="text-white font-semibold text-sm">Members</span>
            </div>
            <span className="text-gold-primary text-xs font-bold bg-gold-primary/10 px-2 py-0.5 rounded-full">
              {members.length}
            </span>
          </div>

          {members.length === 0 ? (
            <div className="py-12 text-center">
              <Users className="w-10 h-10 text-text-muted/20 mx-auto mb-3" />
              <p className="text-text-muted text-sm">No members added yet</p>
              {!isViewOnly && <p className="text-text-muted/50 text-xs mt-1">Tap "Add Member" below to get started</p>}
            </div>
          ) : (
            <ul className="divide-y divide-border-gold/20">
              {members.map((m, idx) => (
                <li key={m.id} className="px-4 py-4">
                  {editId === m.id ? (
                    /* ── Edit mode ── */
                    <div className="space-y-3">
                      <input
                        type="text"
                        value={editName}
                        onChange={e => setEditName(e.target.value)}
                        className="w-full bg-black-primary border border-gold-primary/50 rounded-md px-4 py-3 text-white text-sm focus:outline-none focus:border-gold-primary"
                        autoFocus
                      />
                      <div className="relative">
                        <select
                          value={editRole}
                          onChange={e => setEditRole(e.target.value)}
                          className="w-full appearance-none bg-black-primary border border-border-gold/50 rounded-md px-4 py-3 text-white text-sm focus:outline-none pr-10"
                        >
                          {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
                        </select>
                        <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-text-muted pointer-events-none" />
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={handleSaveEdit}
                          className="flex-1 flex items-center justify-center gap-1.5 bg-gold-primary text-black-primary font-bold py-3 rounded-md text-sm active:scale-95 transition-transform"
                        >
                          <Check className="w-4 h-4" /> Save
                        </button>
                        <button
                          onClick={() => setEditId(null)}
                          className="flex items-center justify-center gap-1.5 border border-border-gold text-text-muted px-5 py-3 rounded-md text-sm active:scale-95 transition-transform"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* ── View mode ── */
                    <div>
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gold-primary/10 border border-gold-primary/20 flex items-center justify-center text-[11px] text-gold-primary font-bold flex-shrink-0">
                          {idx + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-white text-sm">{m.name}</div>
                          <div className="text-xs text-text-muted">{m.role || 'Member'}</div>
                        </div>
                        {m.tokenAssigned && (
                          <span className="flex-shrink-0 bg-gold-primary/20 text-gold-light border border-gold-primary/40 px-2.5 py-1 rounded font-mono font-bold text-xs tracking-wider">
                            {m.tokenAssigned}
                          </span>
                        )}
                      </div>

                      {/* Action buttons — always visible, large tap targets */}
                      {!isViewOnly && !m.tokenAssigned && (
                        <div className="flex gap-2 mt-3 ml-11">
                          <button
                            onClick={() => startEdit(m)}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-sm bg-black-primary border border-border-gold/40 text-text-muted text-xs font-medium active:scale-95 transition-transform hover:text-gold-primary hover:border-gold-primary/50"
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Edit
                          </button>
                          {confirmDelete === m.id ? (
                            <div className="flex gap-1.5 items-center">
                              <span className="text-xs text-red-400">Remove?</span>
                              <button
                                onClick={() => handleDelete(m.id, m.name)}
                                className="px-3 py-2 rounded-sm bg-red-500/20 border border-red-500/40 text-red-400 text-xs font-bold active:scale-95 transition-transform"
                              >
                                Yes
                              </button>
                              <button
                                onClick={() => setConfirmDelete(null)}
                                className="px-3 py-2 rounded-sm border border-border-gold/40 text-text-muted text-xs active:scale-95 transition-transform"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setConfirmDelete(m.id)}
                              className="flex items-center gap-1.5 px-4 py-2 rounded-sm bg-black-primary border border-border-gold/40 text-text-muted text-xs font-medium active:scale-95 transition-transform hover:text-red-400 hover:border-red-400/50"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Remove
                            </button>
                          )}
                        </div>
                      )}
                      {m.tokenAssigned && (
                        <div className="mt-2 ml-11">
                          <span className="text-[10px] text-green-400 flex items-center gap-1">
                            <CheckCircle className="w-3 h-3" /> Token assigned — cannot edit
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Add member button */}
        {!isViewOnly && !showAddForm && (
          <button
            onClick={() => { setShowAddForm(true); setEditId(null); }}
            className="w-full flex items-center justify-center gap-2 border border-gold-primary/40 text-gold-primary px-4 py-4 rounded-sm font-bold hover:bg-gold-primary/5 active:scale-95 transition-all text-sm"
          >
            <Plus className="w-4 h-4" /> Add Member
          </button>
        )}

        {/* Add form */}
        {!isViewOnly && showAddForm && (
          <div className="bg-black-surface border border-gold-primary/30 rounded-lg p-4">
            <div className="flex items-center justify-between mb-4">
              <p className="text-white font-semibold text-sm">Add New Member</p>
              <button onClick={() => { setShowAddForm(false); setAddName(''); }} className="p-1 text-text-muted hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3">
              <input
                type="text"
                placeholder="Full Name *"
                value={addName}
                onChange={e => setAddName(e.target.value)}
                className="w-full bg-black-primary border border-border-gold rounded-md px-4 py-3.5 text-white text-sm focus:outline-none focus:border-gold-primary transition-colors"
                required
                autoFocus
                disabled={addingMember}
              />
              <div className="relative">
                <select
                  value={addRole}
                  onChange={e => setAddRole(e.target.value)}
                  className="w-full appearance-none bg-black-primary border border-border-gold rounded-md px-4 py-3.5 text-white text-sm focus:outline-none focus:border-gold-primary transition-colors pr-10"
                  disabled={addingMember}
                >
                  {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
                <ChevronDown className="absolute right-3 top-4 w-4 h-4 text-text-muted pointer-events-none" />
              </div>
              <button
                type="submit"
                disabled={addingMember || !addName.trim()}
                className="w-full flex items-center justify-center gap-2 bg-gold-primary text-black-primary font-bold py-4 rounded-md disabled:opacity-50 hover:bg-gold-light active:scale-95 transition-all text-sm"
              >
                <Plus className="w-4 h-4" />
                {addingMember ? 'Adding…' : 'Add Member'}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Sticky Submit Bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-black-primary/95 backdrop-blur-md border-t border-border-gold px-4 py-4 safe-bottom">
        <div className="max-w-lg mx-auto">
          {!isViewOnly && (
            <button
              onClick={handleSubmit}
              disabled={submitting || members.length === 0}
              className="w-full bg-gold-primary text-black-primary font-bold py-4 px-4 rounded-sm hover:bg-gold-light active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              {submitting ? (
                <div className="animate-spin w-4 h-4 border-2 border-black border-t-transparent rounded-full" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              {submitting ? 'Submitting...' : 'Finish & Submit List'}
            </button>
          )}
          <p className="text-center text-xs text-text-muted/50 mt-2">
            {members.length === 0
              ? 'Add at least one member to submit'
              : `${members.length} member${members.length !== 1 ? 's' : ''} will be submitted`}
          </p>
        </div>
      </div>
    </div>
  );
}
