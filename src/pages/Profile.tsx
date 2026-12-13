import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { User, Mail, School, Phone, Save, UploadCloud, Trash2, Edit2, Award, Copy, Check } from 'lucide-react';
import { motion } from 'framer-motion';
import { doc, updateDoc, deleteDoc, collection, query, where, getDocs, getDoc, orderBy, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { uploadToCloudinary } from '../lib/cloudinary';
import { Link } from 'react-router-dom';
import { logFootprint } from '../lib/footprints';
import toast from 'react-hot-toast';

export default function Profile() {
  const { user, profile, loading, refreshProfile } = useAuth();

  const [activeTab, setActiveTab] = useState<'profile' | 'nominations'>('profile');
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    displayName: profile?.displayName || '',
    schoolName: profile?.schoolName || '',
    phoneNumber: profile?.phoneNumber || '',
    bio: profile?.bio || '',
    themeColor: profile?.themeColor || '#D4AF37',
  });
  const [saving, setSaving] = useState(false);
  const [nominations, setNominations] = useState<any[]>([]);
  const [loadingNoms, setLoadingNoms] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [copied, setCopied] = useState(false);

  // Track whether nominations have been loaded at least once
  const [nominationsLoaded, setNominationsLoaded] = useState(false);

  // My School state
  const [schools, setSchools] = useState<{id: string, schoolName: string}[]>([]);
  const [mySchoolId, setMySchoolId] = useState(() => localStorage.getItem('aissa_mySchool') || '');
  const [schoolSearch, setSchoolSearch] = useState('');

  // My Nominations (inline preview) state
  const [myNoms, setMyNoms] = useState<any[]>([]);
  const [nomsLoading, setNomsLoading] = useState(true);

  useEffect(() => {
    // Only fetch if switching to nominations tab AND not already loaded
    if (user && activeTab === 'nominations' && !nominationsLoaded) {
      setLoadingNoms(true);
      getDocs(query(collection(db, 'nominations'), where('userId', '==', user.uid)))
        .then(snap => {
          setNominations(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
          setNominationsLoaded(true);
          setLoadingNoms(false);
        })
        .catch(err => { console.error(err); setLoadingNoms(false); });
    }
  }, [user, activeTab, nominationsLoaded]);

  useEffect(() => {
    // Fetch schools from leaderboard summary
    getDoc(doc(db, 'leaderboard', '_summary')).then(snap => {
      if (snap.exists()) {
        const s = (snap.data().schools || []).map((x: any) => ({ id: x.id, schoolName: x.schoolName }));
        setSchools(s.sort((a: any, b: any) => a.schoolName.localeCompare(b.schoolName)));
      }
    }).catch(console.error);

    // Fetch my nominations (inline preview in profile tab)
    if (user) {
      getDocs(query(
        collection(db, 'nominations'),
        where('userId', '==', user.uid),
        orderBy('submittedAt', 'desc'),
        limit(20)
      ))
        .then(snap => {
          setMyNoms(snap.docs.map(d => ({ id: d.id, ...d.data() })));
          setNomsLoading(false);
        })
        .catch(() => setNomsLoading(false));
    } else {
      setNomsLoading(false);
    }
  }, [user]);

  if (loading) return <div className="text-center py-12 text-gold-primary animate-pulse">Loading profile...</div>;

  if (!user || !profile) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 mt-12 text-center">
        <h1 className="text-3xl font-serif text-gold-primary mb-4">Profile</h1>
        <p className="text-text-muted">Please sign in to view your profile.</p>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), formData);
      await refreshProfile();
      await logFootprint(user, 'Profile Updated', 'User changed profile details', 'action');
      setIsEditing(false);
      toast.success('Profile updated successfully!');
    } catch (err) {
      console.error(err);
      toast.error('Error updating profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    if (!file.type.startsWith('image/')) { toast.error('Please upload an image file.'); return; }
    try {
      setSaving(true);
      const result = await uploadToCloudinary(file, 'profiles');
      if (result.success) {
        await updateDoc(doc(db, 'users', user.uid), { photoURL: result.url });
        await refreshProfile();
        await logFootprint(user, 'Profile Photo Updated', 'User uploaded a new profile photo', 'action');
        toast.success('Profile photo updated!');
      } else {
        toast.error(result.error || 'Upload failed. Please try again.');
      }
    } catch (err) {
      console.error(err);
      toast.error('Error uploading photo.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProfile = async () => {
    try {
      await deleteDoc(doc(db, 'users', user.uid));
      toast.success('Profile deleted.');
      setTimeout(() => window.location.href = '/', 1000);
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete profile.');
    }
  };

  const handleCopyId = () => {
    if (profile.aissaMemberId) {
      navigator.clipboard.writeText(profile.aissaMemberId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved': return 'text-green-400 border-green-400/30 bg-green-400/5';
      case 'rejected': return 'text-red-400 border-red-400/30 bg-red-400/5';
      case 'shortlisted': return 'text-gold-primary border-gold-primary/30 bg-gold-primary/5';
      case 'winner': return 'text-yellow-300 border-yellow-300/30 bg-yellow-300/5';
      default: return 'text-blue-400 border-blue-400/30 bg-blue-400/5';
    }
  };

  // Profile completion score
  const completionFields = [
    !!profile.displayName,
    !!profile.schoolName,
    !!profile.phoneNumber,
    !!profile.bio,
    !!profile.photoURL,
  ];
  const completionPercent = Math.round((completionFields.filter(Boolean).length / completionFields.length) * 100);

  const StatusTimeline = ({ status }: { status: string }) => {
    const steps = ['submitted', 'reviewing', 'shortlisted', 'winner'];
    const currentIdx = steps.indexOf(status === 'approved' ? 'reviewing' : status) >= 0
      ? steps.indexOf(status === 'approved' ? 'reviewing' : status)
      : 0;

    return (
      <div className="flex items-center justify-between mt-5 px-1">
        {steps.map((step, i) => (
          <React.Fragment key={step}>
            <div className="flex flex-col items-center">
              <div className={`w-2.5 h-2.5 rounded-full ${i <= currentIdx ? 'bg-gold-primary shadow-[0_0_6px_rgba(212,175,55,0.5)]' : 'bg-white/10'}`} />
              <span className={`text-[8px] uppercase tracking-tighter mt-1.5 ${i <= currentIdx ? 'text-gold-primary font-bold' : 'text-text-muted'}`}>{step}</span>
            </div>
            {i < steps.length - 1 && (
              <div className={`flex-1 h-[1px] mx-1 -mt-4 ${i < currentIdx ? 'bg-gold-primary' : 'bg-white/10'}`} />
            )}
          </React.Fragment>
        ))}
      </div>
    );
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      {/* Header */}
      <div className="flex items-end justify-between mb-8 border-b border-border-gold pb-4 flex-wrap gap-4">
        <h1 className="text-4xl font-serif text-gold-primary">Your Profile</h1>
        <div className="flex bg-black-surface border border-border-gold rounded-sm overflow-hidden">
          <button
            onClick={() => setActiveTab('profile')}
            className={`px-6 py-2 text-sm font-medium transition-colors ${activeTab === 'profile' ? 'bg-gold-primary text-black-primary' : 'text-text-muted hover:text-white'}`}
          >
            Profile Info
          </button>
          <button
            onClick={() => setActiveTab('nominations')}
            className={`px-6 py-2 text-sm font-medium transition-colors ${activeTab === 'nominations' ? 'bg-gold-primary text-black-primary' : 'text-text-muted hover:text-white'}`}
          >
            My Nominations {nominations.length > 0 && activeTab !== 'nominations' ? `(${nominations.length})` : ''}
          </button>
        </div>
      </div>

      {activeTab === 'profile' && (
        <>
          <div className="bg-black-card border border-border-gold rounded-sm p-8 relative mb-6">
            {/* Profile header row */}
            <div className="flex justify-between items-start mb-8 pb-8 border-b border-border-gold flex-wrap gap-4">
              <div className="flex items-center gap-6">
                <div className="relative group flex-shrink-0">
                  {profile.photoURL ? (
                    <img src={profile.photoURL} alt="Profile" className="w-24 h-24 rounded-full border-2 border-gold-primary object-cover" />
                  ) : (
                    <div className="w-24 h-24 rounded-full border-2 border-gold-primary bg-black-elevated flex items-center justify-center">
                      <User className="h-10 w-10 text-gold-primary" />
                    </div>
                  )}
                  <label className="absolute inset-0 bg-black/70 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity">
                    <UploadCloud className="h-6 w-6 text-white" />
                    <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} disabled={saving} />
                  </label>
                </div>
                <div>
                  <h2 className="text-2xl font-serif text-white">{profile.displayName || 'Unnamed User'}</h2>
                  <p className="text-gold-primary/80 uppercase tracking-widest text-xs mt-1">{profile.role}</p>
                  {profile.aissaMemberId && (
                    <button
                      onClick={handleCopyId}
                      className="mt-2 flex items-center gap-2 text-xs text-text-muted hover:text-gold-primary transition-colors group"
                      title="Copy AISSA Member ID"
                    >
                      <span className="font-mono">{profile.aissaMemberId}</span>
                      {copied ? <Check className="h-3 w-3 text-green-400" /> : <Copy className="h-3 w-3 opacity-0 group-hover:opacity-100" />}
                    </button>
                  )}
                </div>
              </div>
              {!isEditing && (
                <button
                  onClick={() => setIsEditing(true)}
                  className="flex items-center gap-2 bg-black-elevated text-gold-primary px-4 py-2 rounded-sm border border-border-gold hover:bg-gold-primary hover:text-black-primary transition-colors"
                >
                  <Edit2 className="w-4 h-4" /> Edit
                </button>
              )}
            </div>

            {/* Profile Completion Bar */}
            <div className="mb-6">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs text-text-muted uppercase tracking-wider">Profile Completion</span>
                <span className="text-xs font-bold text-gold-primary">{completionPercent}%</span>
              </div>
              <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-gold-primary to-gold-light rounded-full transition-all duration-700"
                  style={{ width: `${completionPercent}%` }}
                />
              </div>
              {completionPercent < 100 && (
                <p className="text-[10px] text-text-muted mt-1">
                  Complete your profile by adding {[!profile.displayName && 'name', !profile.schoolName && 'school', !profile.phoneNumber && 'phone', !profile.bio && 'bio', !profile.photoURL && 'photo'].filter(Boolean).join(', ')}.
                </p>
              )}
            </div>

            <form onSubmit={handleSave} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs text-text-muted mb-2 uppercase tracking-wider">Display Name</label>
                  <div className="relative">
                    <User className="absolute left-3 top-3.5 h-4 w-4 text-text-muted" />
                    <input
                      type="text"
                      value={isEditing ? formData.displayName : (profile.displayName || '')}
                      onChange={e => setFormData({ ...formData, displayName: e.target.value })}
                      disabled={!isEditing}
                      className="w-full bg-black-primary border border-border-gold rounded-sm py-3 pl-10 pr-4 text-white text-sm disabled:opacity-50 focus:outline-none focus:border-gold-primary transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-text-muted mb-2 uppercase tracking-wider">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3.5 h-4 w-4 text-text-muted" />
                    <input
                      type="email"
                      value={profile.email || ''}
                      disabled
                      className="w-full bg-black-primary border border-border-gold rounded-sm py-3 pl-10 pr-4 text-white text-sm opacity-40 cursor-not-allowed"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-text-muted mb-2 uppercase tracking-wider">School / Institution</label>
                  <div className="relative">
                    <School className="absolute left-3 top-3.5 h-4 w-4 text-text-muted" />
                    <input
                      type="text"
                      value={isEditing ? formData.schoolName : (profile.schoolName || '')}
                      onChange={e => setFormData({ ...formData, schoolName: e.target.value })}
                      disabled={!isEditing}
                      placeholder="Enter your school name"
                      className="w-full bg-black-primary border border-border-gold rounded-sm py-3 pl-10 pr-4 text-white text-sm disabled:opacity-50 focus:outline-none focus:border-gold-primary transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-text-muted mb-2 uppercase tracking-wider">Contact Number</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-3.5 h-4 w-4 text-text-muted" />
                    <input
                      type="tel"
                      value={isEditing ? formData.phoneNumber : (profile.phoneNumber || '')}
                      onChange={e => setFormData({ ...formData, phoneNumber: e.target.value })}
                      disabled={!isEditing}
                      placeholder="Enter your contact number"
                      className="w-full bg-black-primary border border-border-gold rounded-sm py-3 pl-10 pr-4 text-white text-sm disabled:opacity-50 focus:outline-none focus:border-gold-primary transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-text-muted mb-2 uppercase tracking-wider">Theme Colour</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      disabled={!isEditing}
                      value={isEditing ? formData.themeColor : (profile.themeColor || '#D4AF37')}
                      onChange={e => setFormData({ ...formData, themeColor: e.target.value })}
                      className="w-10 h-10 bg-transparent border-0 rounded cursor-pointer disabled:opacity-50"
                    />
                    <span className="text-xs text-text-muted font-mono">{isEditing ? formData.themeColor : (profile.themeColor || '#D4AF37')}</span>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs text-text-muted mb-2 uppercase tracking-wider">Bio / About Me</label>
                  <textarea
                    value={isEditing ? formData.bio : (profile.bio || '')}
                    onChange={e => setFormData({ ...formData, bio: e.target.value })}
                    disabled={!isEditing}
                    placeholder="A brief bio about yourself"
                    className="w-full bg-black-primary border border-border-gold rounded-sm py-3 px-4 text-white text-sm disabled:opacity-50 h-28 focus:outline-none focus:border-gold-primary transition-colors resize-none"
                  />
                </div>
              </div>

              {isEditing && (
                <div className="flex items-center gap-4 pt-4 border-t border-border-gold">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center gap-2 bg-gold-primary text-black-primary font-bold px-8 py-3 rounded-sm hover:bg-gold-light transition-colors disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? 'Saving...' : 'Save Profile'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(false);
                      setFormData({
                        displayName: profile.displayName || '',
                        schoolName: profile.schoolName || '',
                        phoneNumber: profile.phoneNumber || '',
                        bio: profile.bio || '',
                        themeColor: profile.themeColor || '#D4AF37',
                      });
                    }}
                    className="px-8 py-3 rounded-sm border border-border-gold text-text-secondary hover:text-white transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </form>

            {/* Delete Profile — inside card at the bottom */}
            <div className="mt-8 pt-6 border-t border-white/5 flex justify-end">
              <button
                onClick={() => setIsDeleting(true)}
                className="flex items-center gap-1.5 text-xs text-text-muted/40 hover:text-red-500 transition-colors uppercase tracking-widest"
              >
                <Trash2 className="h-3 w-3" /> Delete Profile
              </button>
            </div>
          </div>

          {/* #8 — My School Section */}
          <div className="bg-black-surface border border-border-gold rounded-sm p-5 mb-6">
            <h3 className="text-gold-primary font-serif text-lg font-bold mb-1">My School</h3>
            <p className="text-text-muted text-xs mb-4">Select your school to highlight it on the leaderboard and get quick access.</p>

            {mySchoolId ? (
              <div className="flex items-center justify-between bg-black-elevated p-3 rounded-sm border border-gold-primary/30 mb-3">
                <div>
                  <p className="text-white font-bold text-sm">
                    {schools.find(s => s.id === mySchoolId)?.schoolName || 'Unknown School'}
                  </p>
                  <p className="text-text-muted text-xs">Your selected school</p>
                </div>
                <div className="flex gap-2 items-center">
                  <Link to="/leaderboard" className="text-xs text-gold-primary hover:underline">View on Leaderboard →</Link>
                  <button
                    onClick={() => { setMySchoolId(''); localStorage.removeItem('aissa_mySchool'); }}
                    className="text-xs text-text-muted hover:text-red-400 transition-colors"
                  >
                    Clear
                  </button>
                </div>
              </div>
            ) : null}

            <div className="relative">
              <input
                type="text"
                placeholder="Search your school..."
                value={schoolSearch}
                onChange={e => setSchoolSearch(e.target.value)}
                className="w-full bg-black-primary border border-border-gold px-3 py-2 text-sm text-white placeholder-text-muted focus:outline-none focus:border-gold-primary"
              />
              {schoolSearch && (
                <div className="absolute top-full left-0 right-0 bg-black-surface border border-border-gold max-h-48 overflow-y-auto z-20 shadow-xl">
                  {schools.filter(s => s.schoolName.toLowerCase().includes(schoolSearch.toLowerCase())).map(s => (
                    <button
                      key={s.id}
                      onClick={() => {
                        setMySchoolId(s.id);
                        localStorage.setItem('aissa_mySchool', s.id);
                        // Save to Firestore profile too
                        if (user) {
                          import('firebase/firestore').then(({ doc: fiDoc, setDoc: fiSetDoc }) => {
                            fiSetDoc(fiDoc(db, 'users', user.uid), { mySchoolId: s.id }, { merge: true }).catch(console.error);
                          });
                        }
                        setSchoolSearch('');
                        toast.success('School saved!');
                      }}
                      className="w-full text-left px-3 py-2 text-sm text-white hover:bg-black-elevated hover:text-gold-primary transition-colors border-b border-border-subtle last:border-0"
                    >
                      {s.schoolName}
                    </button>
                  ))}
                  {schools.filter(s => s.schoolName.toLowerCase().includes(schoolSearch.toLowerCase())).length === 0 && (
                    <div className="px-3 py-3 text-sm text-text-muted text-center">No schools found</div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* #24 — My Nominations inline preview */}
          <div className="bg-black-surface border border-border-gold rounded-sm p-5 mb-6">
            <h3 className="text-gold-primary font-serif text-lg font-bold mb-4">My Nominations</h3>
            {nomsLoading ? (
              <div className="text-text-muted text-sm">Loading...</div>
            ) : myNoms.length === 0 ? (
              <div className="text-center py-6">
                <p className="text-text-muted text-sm mb-3">You haven't submitted any nominations yet.</p>
                <Link to="/nominations" className="text-gold-primary text-sm font-bold hover:underline">Nominate Now →</Link>
              </div>
            ) : (
              <div className="space-y-3">
                {myNoms.map(nom => (
                  <div key={nom.id} className="flex items-center justify-between bg-black-elevated p-3 rounded-sm border border-border-subtle">
                    <div>
                      <p className="text-white font-bold text-sm">{nom.nomineeName || nom.schoolName || 'Nominee'}</p>
                      <p className="text-text-muted text-xs">{nom.awardCategory || nom.type || 'Award'} • {nom.submittedAt ? new Date(nom.submittedAt).toLocaleDateString('en-LK') : ''}</p>
                    </div>
                    <span className={`text-xs font-bold uppercase px-2 py-1 rounded-sm border ${
                      nom.status === 'approved' ? 'bg-green-900/30 text-green-400 border-green-500/30'
                      : nom.status === 'rejected' ? 'bg-red-900/30 text-red-400 border-red-500/30'
                      : nom.status === 'winner' ? 'bg-yellow-900/30 text-yellow-300 border-yellow-500/30'
                      : nom.status === 'shortlisted' ? 'bg-gold-primary/10 text-gold-primary border-gold-primary/30'
                      : 'bg-amber-900/30 text-amber-400 border-amber-500/30'
                    }`}>
                      {nom.status || 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === 'nominations' && (
        <div className="space-y-4">
          {loadingNoms ? (
            <div className="space-y-4">
              {[1, 2].map(i => (
                <div key={i} className="h-32 bg-white/5 animate-pulse rounded-sm" />
              ))}
            </div>
          ) : nominations.length === 0 ? (
            <div className="bg-black-card border border-border-gold p-12 text-center text-text-muted rounded-sm">
              <Award className="h-10 w-10 text-text-muted/30 mx-auto mb-4" />
              <p className="font-medium text-white/60 mb-1">No nominations yet</p>
              <p className="text-sm">You haven't submitted any nominations.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {nominations.map((nom: any, idx: number) => (
                <motion.div
                  key={nom.id || idx}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.07 }}
                  className="bg-black-surface border border-border-gold p-5 rounded-sm hover:border-gold-primary/40 transition-colors"
                >
                  <div className="flex justify-between items-start mb-3 gap-2">
                    <div className="min-w-0">
                      <h4 className="text-white font-bold text-sm mb-0.5 truncate">{nom.nomineeName || nom.schoolName || 'Nomination'}</h4>
                      <p className="text-xs text-text-muted">{nom.type || nom.awardCategory}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-sm text-[10px] font-bold uppercase border flex-shrink-0 ${getStatusColor(nom.status || 'pending')}`}>
                      {nom.status || 'pending'}
                    </span>
                  </div>

                  {/* Award titles */}
                  {nom.selectedAwards && nom.selectedAwards.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-1">
                      {nom.selectedAwards.slice(0, 3).map((award: string, i: number) => (
                        <span key={i} className="text-[9px] px-2 py-0.5 bg-gold-primary/10 border border-gold-primary/20 text-gold-primary/80 rounded-full uppercase tracking-wide">
                          {award.length > 30 ? award.substring(0, 30) + '…' : award}
                        </span>
                      ))}
                      {nom.selectedAwards.length > 3 && (
                        <span className="text-[9px] px-2 py-0.5 bg-white/5 text-text-muted rounded-full">+{nom.selectedAwards.length - 3} more</span>
                      )}
                    </div>
                  )}

                  {nom.submittedAt && (
                    <p className="text-[10px] text-text-muted mb-3">
                      Submitted {new Date(nom.submittedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                    </p>
                  )}

                  <StatusTimeline status={nom.status || 'pending'} />
                </motion.div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {isDeleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="bg-black-card border border-red-500/40 p-8 max-w-md w-full rounded-sm">
            <h3 className="text-xl text-red-400 font-serif mb-2">Delete Profile?</h3>
            <p className="text-text-secondary text-sm mb-6 leading-relaxed">This action is irreversible. Your profile and all associated data will be permanently removed.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setIsDeleting(false)} className="px-5 py-2 border border-border-gold text-text-muted hover:text-white rounded-sm transition-colors text-sm">Cancel</button>
              <button onClick={handleDeleteProfile} className="px-5 py-2 bg-red-500/20 border border-red-500 text-red-400 hover:bg-red-500 hover:text-white rounded-sm transition-colors text-sm font-bold">Confirm Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
