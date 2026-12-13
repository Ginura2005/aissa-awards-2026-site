import React, { useState, useEffect } from 'react';
import { collection, getDocs, doc, updateDoc, addDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { QRCodeSVG } from 'qrcode.react';
import { Share2, Users, CheckCircle, QrCode, Download, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { generateTokens, generateShortId } from '../lib/tokens';
import { useAuth } from '../contexts/AuthContext';
import { syncRegistrationToSheet } from '../lib/sheetSync';

export default function AdminRegistration() {
  const [schools, setSchools] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSchool, setSelectedSchool] = useState<any | null>(null);
  const { user, profile } = useAuth();

  useEffect(() => {
    fetchSchools();
  }, []);

  const fetchSchools = async () => {
    try {
      const snap = await getDocs(collection(db, 'leaderboard'));
      const list: any[] = [];
      snap.docs.forEach(d => {
        if (d.id !== '_summary') {
          list.push({ id: d.id, ...d.data() });
        }
      });
      list.sort((a, b) => (a.schoolName || a.id).localeCompare(b.schoolName || b.id));
      setSchools(list);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load schools');
    } finally {
      setLoading(false);
    }
  };

  const handleShareWhatsApp = async (school: any) => {
    const registrationUrl = `https://awards.aissa.lk/guest-edit/${school.id}/SETUP`;
    const message = `🎓 AISSA Awards 2026 - School Registration\n\nHello ${school.schoolName || school.id}!\n\nPlease use the link below to register your attending members:\n${registrationUrl}\n\n(The registration team will give you a specific QR on the event day for final check-in)`;
    
    // Log the share to Firestore
    try {
      await addDoc(collection(db, 'shareLog'), {
        sharedBy: user?.email || 'Unknown',
        sharedByName: profile?.displayName || user?.displayName || 'Unknown',
        schoolId: school.id,
        schoolName: school.schoolName || school.id,
        platform: 'WhatsApp',
        url: registrationUrl,
        sharedAt: serverTimestamp(),
      });
    } catch (logErr) {
      console.error('Failed to log share:', logErr);
    }

    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    toast.success(`Opening WhatsApp for ${school.schoolName || school.id}`);
    window.open(whatsappUrl, '_blank');
  };

  if (loading) {
    return <div className="flex items-center justify-center py-16 text-gold-primary">Loading registration panel...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-serif text-gold-primary">Event Registration Desk</h2>
        <span className="text-xs text-text-muted">{schools.length} schools</span>
      </div>
      
      {!selectedSchool ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {schools.map(school => (
            <div key={school.id} className="bg-black-surface border border-border-gold p-5 rounded-sm flex flex-col">
              <div className="flex items-center gap-3 mb-4">
                {school.schoolLogo && (
                  <img src={school.schoolLogo} alt="" className="w-10 h-10 object-contain rounded-sm border border-border-gold" />
                )}
                <div>
                  <h3 className="text-white font-bold text-sm leading-tight">{school.schoolName || school.id}</h3>
                  <p className="text-text-muted text-xs">{school.district}</p>
                </div>
              </div>
              <div className="flex gap-2 mt-auto">
                <button
                  onClick={() => setSelectedSchool(school)}
                  className="flex-1 flex items-center justify-center gap-2 bg-gold-primary text-black-primary py-2.5 rounded-sm font-bold text-xs hover:bg-gold-light transition-colors"
                >
                  <Users className="w-4 h-4" /> Manage
                </button>
                <button
                  onClick={() => handleShareWhatsApp(school)}
                  className="flex-1 flex items-center justify-center gap-2 border border-gold-primary/50 text-gold-primary py-2.5 rounded-sm font-bold text-xs hover:bg-gold-primary/10 transition-colors"
                >
                  <Share2 className="w-4 h-4" /> WhatsApp
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <SchoolRegistrationManager 
          school={selectedSchool} 
          onBack={() => setSelectedSchool(null)} 
        />
      )}
    </div>
  );
}

function SchoolRegistrationManager({ school, onBack }: { school: any, onBack: () => void }) {
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEditQR, setShowEditQR] = useState(false);
  const [sessionToken, setSessionToken] = useState('');
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    fetchMembers();
  }, [school.id]);

  const fetchMembers = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, `eventRegistration/${school.id}/members`));
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setMembers(list);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load members');
    } finally {
      setLoading(false);
    }
  };

  const generateEditSession = async () => {
    const token = generateShortId();
    setSessionToken(token);
    setShowEditQR(true);
    
    // Save the token to the database and stamp it on all existing members
    const batch = writeBatch(db);
    batch.set(doc(db, 'eventRegistration', school.id), { sessionToken: token }, { merge: true });
    
    members.forEach(m => {
      batch.update(doc(db, `eventRegistration/${school.id}/members`, m.id), { sessionToken: token });
    });
    
    try {
      await batch.commit();
    } catch (err) {
      console.error('Failed to sync session token', err);
      toast.error('Failed to secure session token');
    }
  };

  const guestEditUrl = `https://awards.aissa.lk/guest-edit/${school.id}/${sessionToken}`;

  const assignTokens = async () => {
    const unassigned = members.filter(m => !m.tokenAssigned);
    if (unassigned.length === 0) {
      toast('All members already have tokens assigned.', { icon: 'ℹ️' });
      return;
    }
    setAssigning(true);
    const tokens = generateTokens(unassigned.length);
    try {
      let i = 0;
      const updatedMembers = [...members];
      for (const m of unassigned) {
        await updateDoc(doc(db, `eventRegistration/${school.id}/members/${m.id}`), {
          tokenAssigned: tokens[i],
          assignedAt: new Date().toISOString()
        });
        const idx = updatedMembers.findIndex(x => x.id === m.id);
        if (idx !== -1) updatedMembers[idx] = { ...updatedMembers[idx], tokenAssigned: tokens[i] };
        i++;
      }
      toast.success(`Assigned ${unassigned.length} token${unassigned.length > 1 ? 's' : ''}!`);
      // Sync all members (with tokens) to Google Sheet
      const syncRows = updatedMembers.map(m => ({
        schoolName: school.schoolName || school.id,
        name: m.name,
        role: m.role || 'Member',
        token: m.tokenAssigned || '',
        addedAt: m.addedAt || ''
      }));
      syncRegistrationToSheet(syncRows);
      fetchMembers();
    } catch (err) {
      console.error(err);
      toast.error('Failed to assign tokens');
    } finally {
      setAssigning(false);
    }
  };

  const downloadQR = () => {
    const svg = document.querySelector('#guest-edit-qr svg') as SVGSVGElement;
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([xml], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.download = `${school.schoolName || school.id}-edit-qr.svg`;
    a.href = url;
    a.click();
    URL.revokeObjectURL(url);
  };

  const unassignedCount = members.filter(m => !m.tokenAssigned).length;

  return (
    <div className="bg-black-surface border border-border-gold rounded-sm">
      {/* Header */}
      <div className="p-6 border-b border-border-gold/40">
        <button onClick={onBack} className="text-text-muted hover:text-gold-primary text-xs mb-3 flex items-center gap-1 transition-colors">
          ← Back to Schools
        </button>
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
          <div>
            <h3 className="text-xl font-bold text-white">{school.schoolName || school.id}</h3>
            <p className="text-text-muted text-xs mt-0.5">
              {members.length} member{members.length !== 1 ? 's' : ''} · {unassignedCount} unassigned token{unassignedCount !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button 
              onClick={fetchMembers}
              className="flex items-center gap-2 border border-border-gold/50 text-text-muted px-3 py-2 rounded-sm text-xs hover:text-white hover:border-border-gold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            <button 
              onClick={generateEditSession}
              className="flex items-center gap-2 border border-gold-primary/50 text-gold-primary px-4 py-2 rounded-sm text-xs font-bold hover:bg-gold-primary/10 transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" /> Guest Edit QR
            </button>
            <button 
              onClick={assignTokens}
              disabled={assigning || unassignedCount === 0}
              className="flex items-center gap-2 bg-gold-primary text-black-primary font-bold px-4 py-2 rounded-sm text-xs disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gold-light transition-colors"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              {assigning ? 'Assigning...' : `Assign Tokens (${unassignedCount})`}
            </button>
          </div>
        </div>
      </div>

      {/* Guest Edit QR Panel */}
      {showEditQR && (
        <div className="p-6 border-b border-border-gold/40 bg-gold-primary/5">
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <div id="guest-edit-qr" className="bg-white p-4 rounded-sm flex-shrink-0">
              <QRCodeSVG value={guestEditUrl} size={180} />
            </div>
            <div className="flex-1">
              <h4 className="text-gold-primary font-bold mb-2 text-sm">Guest Edit QR Code</h4>
              <p className="text-text-muted text-xs mb-3 leading-relaxed">
                Present this QR to the school representative. They scan it on their phone to add, edit, or remove members. Click <strong className="text-white">Refresh</strong> after they're done.
              </p>
              <p className="font-mono text-[10px] text-text-muted/70 break-all mb-4">{guestEditUrl}</p>
              <div className="flex gap-2">
                <button onClick={downloadQR} className="flex items-center gap-1.5 text-xs border border-border-gold text-text-muted px-3 py-1.5 rounded-sm hover:text-white hover:border-white transition-colors">
                  <Download className="w-3 h-3" /> Download SVG
                </button>
                <button onClick={() => { setShowEditQR(false); fetchMembers(); }} className="text-xs text-text-muted underline hover:text-white transition-colors px-3 py-1.5">
                  Close & Refresh
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Member Table */}
      <div className="p-6">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin w-6 h-6 border-2 border-gold-primary border-t-transparent rounded-full" />
          </div>
        ) : members.length === 0 ? (
          <div className="text-center py-16 text-text-muted border border-dashed border-border-gold rounded-sm">
            <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No members registered yet.</p>
            <p className="text-xs mt-1 opacity-60">Use the Guest Edit QR to let the school add their members.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border-gold text-text-muted uppercase tracking-wider text-[10px]">
                  <th className="pb-3 pl-4">#</th>
                  <th className="pb-3">Name</th>
                  <th className="pb-3">Role</th>
                  <th className="pb-3">Token</th>
                  <th className="pb-3 text-right pr-2">Added</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-gold/20">
                {members.map((m, idx) => (
                  <tr key={m.id} className="hover:bg-black-elevated transition-colors">
                    <td className="py-3 pl-4 text-text-muted text-xs">{idx + 1}</td>
                    <td className="py-3 text-white font-medium">{m.name}</td>
                    <td className="py-3 text-text-muted text-xs">{m.role || 'Member'}</td>
                    <td className="py-3">
                      {m.tokenAssigned ? (
                        <span className="bg-gold-primary/15 text-gold-light border border-gold-primary/30 px-2.5 py-1 rounded font-mono font-bold text-xs tracking-wider">
                          {m.tokenAssigned}
                        </span>
                      ) : (
                        <span className="text-text-muted/40 italic text-xs">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3 text-right pr-2 text-[10px] text-text-muted/50">
                      {m.addedAt ? new Date(m.addedAt).toLocaleTimeString('en-LK', { hour: '2-digit', minute: '2-digit' }) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
