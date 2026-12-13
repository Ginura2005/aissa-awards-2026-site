import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { Link } from 'react-router-dom';
import {
  collection, getDocs, doc, updateDoc, addDoc, serverTimestamp,
  setDoc, getDoc, writeBatch, onSnapshot, deleteDoc
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { QRCodeSVG } from 'qrcode.react';
import {
  Users, Share2, CheckCircle, QrCode, Download, BarChart2,
  RefreshCw, ArrowLeft, Lock, LogIn, Tv, Camera, X, Edit2,
  Trash2, Plus, Search, UserCheck, UserX, LayoutGrid, Clipboard,
  ChevronDown, ChevronRight, Settings, AlertCircle, Check, User, RotateCcw
} from 'lucide-react';
import toast from 'react-hot-toast';
import { generateShortId } from '../lib/tokens';
import { TOKEN_POOL } from '../lib/tokenList';
import { signInWithGoogle } from '../lib/firebase';

// ─────────────── Constants ───────────────
// Published-to-web CSV of the registration Google Form responses.
const SHEET_CSV_URL = import.meta.env.VITE_ATTENDEE_SHEET_CSV_URL || '';
const SECTIONS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const ALLOWED_ROLES = ['admin', 'superadmin', 'counter', 'registrar'] as const;

// ─────────────── Types ───────────────
interface Attendee {
  id: string;
  timestamp: string;
  name: string;
  contact: string;
  school: string;
  district: string;
  aissaCode: string;
  batch: string;
  hasMic: string;
  micName: string;
  micContact: string;
  food: string;
}

interface AttendanceRecord {
  present: boolean;
  updatedAt: string;
}

// ─────────────── Utilities ───────────────
function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let i = 0;
  while (i < text.length) {
    const row: string[] = [];
    while (i < text.length) {
      let cell = '';
      if (text[i] === '"') {
        i++;
        while (i < text.length) {
          if (text[i] === '"' && text[i + 1] === '"') { cell += '"'; i += 2; }
          else if (text[i] === '"') { i++; break; }
          else { cell += text[i++]; }
        }
      } else {
        while (i < text.length && text[i] !== ',' && text[i] !== '\n' && text[i] !== '\r') {
          cell += text[i++];
        }
      }
      row.push(cell.trim());
      if (i < text.length && text[i] === ',') i++;
      else break;
    }
    if (i < text.length) { if (text[i] === '\r') i++; if (text[i] === '\n') i++; }
    if (row.length > 1 || (row.length === 1 && row[0] !== '')) rows.push(row);
  }
  return rows;
}

function rowId(timestamp: string, name: string): string {
  const str = (timestamp + '|' + name).toLowerCase().trim();
  let h = 0;
  for (let i = 0; i < str.length; i++) h = Math.imul(31, h) + str.charCodeAt(i) | 0;
  return 'r' + Math.abs(h).toString(36);
}

function normalizeSchool(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
}

// ─────────────── Auth Gate ───────────────
export default function EventRegistration() {
  const { user, profile, loading } = useAuth();
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin w-10 h-10 border-2 border-gold-primary border-t-transparent rounded-full" />
    </div>
  );
  const hasAccess = profile && ALLOWED_ROLES.includes(profile.role as any);
  if (!hasAccess) return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="bg-black-card border border-border-gold rounded-sm p-10 max-w-md w-full text-center">
        <Lock className="w-12 h-12 text-gold-primary/30 mx-auto mb-5" />
        <h2 className="text-2xl font-serif text-white mb-3">Access Restricted</h2>
        <p className="text-text-muted text-sm mb-6">This panel is only accessible to the registration and organizing team.</p>
        {!user ? (
          <button onClick={signInWithGoogle} className="flex items-center justify-center gap-2 w-full bg-gold-primary text-black-primary font-bold py-3 rounded-sm hover:bg-gold-light transition-colors">
            <LogIn className="w-4 h-4" /> Sign In with Google
          </button>
        ) : (
          <Link to="/admin" className="text-gold-primary text-sm underline">Return to Admin</Link>
        )}
      </div>
    </div>
  );
  return <RegistrationDeskInner profile={profile} user={user} />;
}

// ─────────────── Main Inner ───────────────
function RegistrationDeskInner({ profile, user }: { profile: any; user: any }) {
  const [activeTab, setActiveTab] = useState<'checkin' | 'tokens' | 'dashboard'>('checkin');
  const [showLEDQR, setShowLEDQR] = useState(false);
  const isAdmin = profile?.role === 'admin' || profile?.role === 'superadmin';
  const isSuperAdmin = profile?.role === 'superadmin';
  const voteUrl = `https://awards.aissa.lk/vote`;

  const tabs = [
    { id: 'checkin', label: 'Check-in', icon: <UserCheck className="w-4 h-4" /> },
    { id: 'qr', label: 'Share QRs', icon: <QrCode className="w-4 h-4" /> },
    { id: 'tokens', label: 'Tokens', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'dashboard', label: 'Dashboard', icon: <BarChart2 className="w-4 h-4" /> },
  ] as const;

  return (
    <div className="min-h-screen bg-black-primary">
      {/* Top bar */}
      <div className="sticky top-0 z-40 bg-black-primary/95 backdrop-blur-md border-b border-border-gold">
        <div className="max-w-7xl mx-auto px-3 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Link to="/admin" className="flex items-center gap-1.5 text-text-muted hover:text-white text-sm transition-colors">
                <ArrowLeft className="w-4 h-4" />
              </Link>
            )}
            <div>
              <h1 className="text-gold-primary font-serif font-bold text-sm sm:text-base leading-tight">Event Registration</h1>
              <p className="text-text-muted text-[9px] uppercase tracking-wider hidden sm:block">AISSA Awards 2026</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowLEDQR(true)} className="flex items-center gap-1.5 border border-gold-primary/50 text-gold-primary px-2.5 py-1.5 rounded-sm text-xs font-bold hover:bg-gold-primary/10 transition-colors">
              <Tv className="w-3.5 h-3.5" /> <span className="hidden sm:inline">LED QR</span>
            </button>
            <span className="text-[10px] text-text-muted capitalize border border-border-gold/40 px-2 py-1 rounded-sm hidden sm:block">{profile?.role}</span>
          </div>
        </div>

        {/* Tab nav — icons only on mobile, labels on sm+ */}
        <div className="max-w-7xl mx-auto px-2 flex pb-0">
          {tabs.map(t => (
            <button key={t.id} onClick={() => setActiveTab(t.id as any)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold border-b-2 transition-all ${activeTab === t.id ? 'border-gold-primary text-gold-primary' : 'border-transparent text-text-muted hover:text-white'}`}>
              {t.icon}
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* LED Wall QR */}
      {showLEDQR && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <div className="bg-black-card border border-gold-primary/40 rounded-sm p-8 max-w-sm w-full text-center">
            <Tv className="w-8 h-8 text-gold-primary mx-auto mb-4" />
            <h3 className="text-white font-bold mb-1">LED Wall Voting QR</h3>
            <p className="text-text-muted text-xs mb-5">Display on the LED wall — attendees scan to vote.</p>
            <div className="bg-white p-4 rounded-sm inline-block mb-4">
              <QRCodeSVG value={voteUrl} size={200} />
            </div>
            <p className="font-mono text-[10px] text-text-muted/60 break-all mb-5">{voteUrl}</p>
            <button onClick={() => setShowLEDQR(false)} className="w-full bg-gold-primary text-black-primary font-bold py-2.5 rounded-sm text-sm hover:bg-gold-light transition-colors">Close</button>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 py-6">
      {activeTab === 'checkin' && <CheckinTab profile={profile} user={user} />}
        {activeTab === 'qr' && <SchoolQRTab profile={profile} user={user} />}
        {activeTab === 'tokens' && <TokensTab profile={profile} user={user} isSuperAdmin={isSuperAdmin} />}
        {activeTab === 'dashboard' && <DashboardTab />}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TAB 1: CHECK-IN (Google Sheet attendees with present/absent)
// ═══════════════════════════════════════════════════════════════
function CheckinTab({ profile, user }: { profile: any; user: any }) {
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [attendance, setAttendance] = useState<Record<string, AttendanceRecord>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [groupBy, setGroupBy] = useState<'school' | 'all'>('school');
  const [expandedSchools, setExpandedSchools] = useState<Set<string>>(new Set());
  const [editQR, setEditQR] = useState<{ attendee: Attendee; token: string } | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lastFetch, setLastFetch] = useState<Date | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [scannedSchool, setScannedSchool] = useState<any | null>(null);

  const fetchSheet = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(SHEET_CSV_URL);
      const text = await res.text();
      const rows = parseCSV(text);
      if (rows.length < 2) { toast.error('Sheet appears empty'); return; }
      // Skip header row (index 0)
      const data: Attendee[] = rows.slice(1).map(r => ({
        id: rowId(r[0] || '', r[1] || ''),
        timestamp: r[0] || '',
        name: r[1] || '',
        contact: r[2] || '',
        school: r[3] || '',
        district: r[4] || '',
        aissaCode: r[5] || '',
        batch: r[6] || '',
        hasMic: r[7] || '',
        micName: r[8] || '',
        micContact: r[9] || '',
        food: r[10] || '',
      })).filter(a => a.name.trim());
      setAttendees(data);
      setLastFetch(new Date());
    } catch (err) {
      toast.error('Failed to load sheet. Check internet connection.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchAttendance = useCallback(async () => {
    try {
      const snap = await getDocs(collection(db, 'attendance'));
      const map: Record<string, AttendanceRecord> = {};
      snap.forEach(d => { map[d.id] = d.data() as AttendanceRecord; });
      setAttendance(map);
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    fetchSheet();
    fetchAttendance();
  }, [fetchSheet, fetchAttendance]);

  const setPresentStatus = async (a: Attendee, next: boolean | null) => {
    setSavingId(a.id);
    try {
      if (next === null) {
        await deleteDoc(doc(db, 'attendance', a.id));
        setAttendance(prev => {
          const nextState = { ...prev };
          delete nextState[a.id];
          return nextState;
        });
      } else {
        await setDoc(doc(db, 'attendance', a.id), {
          present: next,
          name: a.name,
          school: a.school,
          contact: a.contact,
          food: a.food,
          updatedAt: new Date().toISOString(),
        }, { merge: true });
        setAttendance(prev => ({ ...prev, [a.id]: { present: next, updatedAt: new Date().toISOString() } }));
      }
    } catch {
      toast.error('Failed to save attendance');
    } finally {
      setSavingId(null);
    }
  };

  const generateEditLink = (a: Attendee) => {
    const token = generateShortId();
    setEditQR({ attendee: a, token });
  };

  // Scanner for check-in by scanning a person's own QR (if any)
  useEffect(() => {
    if (!scannerOpen) return;
    const scanner = new Html5QrcodeScanner('checkin-reader', { qrbox: { width: 250, height: 250 }, fps: 10, videoConstraints: { facingMode: "environment" } }, false);
    const onScan = (text: string) => {
      // 1. If it's a School QR (for guest-edit)
      if (text.includes('/guest-edit/')) {
        const parts = text.split('/guest-edit/');
        if (parts.length > 1) {
          const pathSegments = parts[1].split('/');
          const schoolIdFromUrl = decodeURIComponent(pathSegments[0]);
          
          getDoc(doc(db, 'leaderboard', schoolIdFromUrl)).then(docSnap => {
            if (docSnap.exists()) {
              setScannedSchool({ id: docSnap.id, ...docSnap.data() });
              setSearch(schoolIdFromUrl); // Search the school to show all members
              scanner.clear().catch(() => {});
              setScannerOpen(false);
              toast.success(`Showing Registration Desk for ${schoolIdFromUrl}`);
            } else {
              toast.error('School not found in database');
              scanner.clear().catch(() => {});
              setScannerOpen(false);
            }
          }).catch(() => toast.error('Failed to load school'));
          return;
        }
      }

      // 2. Otherwise assume it's an attendee QR (if one exists)
      const found = attendees.find(a => a.aissaCode && (text === a.aissaCode || text.split('/').pop() === a.aissaCode));
      if (found) {
        setPresentStatus(found, true);
        scanner.clear().catch(() => {});
        setScannerOpen(false);
        toast.success(`✓ ${found.name} marked present`);
      } else {
        toast.error('Attendee not found for this QR');
      }
    };
    scanner.render(onScan, () => {});
    return () => { scanner.clear().catch(() => {}); };
  }, [scannerOpen, attendees]);

  const filtered = attendees.filter(a =>
    a.name.toLowerCase().includes(search.toLowerCase()) ||
    a.school.toLowerCase().includes(search.toLowerCase()) ||
    a.aissaCode.toLowerCase().includes(search.toLowerCase())
  );

  // Group by school
  const grouped: Record<string, Attendee[]> = {};
  filtered.forEach(a => {
    const key = normalizeSchool(a.school);
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(a);
  });

  const totalPresent = attendees.filter(a => attendance[a.id]?.present === true).length;
  const totalAbsent = attendees.filter(a => attendance[a.id]?.present === false).length;
  const totalUnchecked = attendees.length - totalPresent - totalAbsent;

  const toggleSchool = (key: string) => {
    setExpandedSchools(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  return (
    <div>
      {/* Summary bar */}
      <div className="grid grid-cols-4 gap-3 mb-5">
        {[
          { label: 'Total', value: attendees.length, color: 'text-white' },
          { label: 'Present', value: totalPresent, color: 'text-green-400' },
          { label: 'Absent', value: totalAbsent, color: 'text-red-400' },
          { label: 'Pending', value: totalUnchecked, color: 'text-text-muted' },
        ].map(s => (
          <div key={s.label} className="bg-black-surface border border-border-gold/40 rounded-sm p-3 text-center">
            <div className={`text-2xl font-black font-mono ${s.color}`}>{s.value}</div>
            <div className="text-[10px] text-text-muted uppercase tracking-wider mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 w-4 h-4 text-text-muted" />
          <input
            type="text"
            placeholder="Search name, school or AISSA code…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 bg-black-surface border border-border-gold rounded-sm px-4 py-2.5 text-white text-sm focus:outline-none focus:border-gold-primary transition-colors"
          />
        </div>
        <button onClick={() => setScannerOpen(true)}
          className="flex items-center gap-2 bg-gold-primary text-black-primary px-4 py-2.5 rounded-sm text-sm font-bold hover:bg-gold-light transition-colors">
          <Camera className="w-4 h-4" /> Scan
        </button>
        <button onClick={() => { fetchSheet(); fetchAttendance(); }}
          className="flex items-center gap-2 border border-border-gold/50 text-text-muted px-4 py-2.5 rounded-sm text-sm hover:text-white transition-colors">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>
      {lastFetch && <p className="text-[10px] text-text-muted/40 mb-4">Last synced: {lastFetch.toLocaleTimeString()}</p>}

      {/* Scanner modal */}
      {scannerOpen && (
        <div className="fixed inset-0 z-50 bg-black/98 flex flex-col">
          <div className="flex items-center justify-between px-4 py-4 border-b border-border-gold/30">
            <div>
              <h3 className="text-white font-bold text-sm">Scan QR Code</h3>
              <p className="text-text-muted text-xs mt-0.5">Point camera at a school or attendee QR</p>
            </div>
            <button onClick={() => setScannerOpen(false)} className="w-10 h-10 flex items-center justify-center bg-black-surface border border-border-gold/40 rounded-sm text-text-muted hover:text-white active:scale-95 transition-all">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center p-4">
            <div className="w-full max-w-sm">
              <div id="checkin-reader" className="w-full rounded-sm overflow-hidden" />
            </div>
          </div>
        </div>
      )}

      {/* One-time Edit QR modal */}
      {editQR && (
        <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4">
          <div className="bg-black-card border border-gold-primary/40 rounded-sm p-6 w-full max-w-sm text-center">
            <QrCode className="w-8 h-8 text-gold-primary mx-auto mb-3" />
            <h3 className="text-white font-bold mb-1">One-Time Edit Link</h3>
            <p className="text-text-muted text-xs mb-1">{editQR.attendee.name}</p>
            <p className="text-text-muted text-xs mb-4">{editQR.attendee.school}</p>
            <div className="bg-white p-4 rounded-sm inline-block mb-3">
              <QRCodeSVG value={`https://awards.aissa.lk/guest-edit/${encodeURIComponent(editQR.attendee.school)}/${editQR.token}`} size={180} />
            </div>
            <p className="text-text-muted/50 text-[10px] mb-5">School rep scans this → can edit their registration</p>
            <button onClick={() => setEditQR(null)} className="w-full bg-gold-primary text-black-primary font-bold py-2.5 rounded-sm text-sm">Close</button>
          </div>
        </div>
      )}

      {/* Attendee list */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin w-8 h-8 border-2 border-gold-primary border-t-transparent rounded-full" />
        </div>
      ) : (
        <div className="space-y-3">
          {Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)).map(([schoolKey, schoolAttendees]) => {
            const presentCount = schoolAttendees.filter(a => attendance[a.id]?.present === true).length;
            const isExpanded = expandedSchools.has(schoolKey);
            const allPresent = presentCount === schoolAttendees.length;
            return (
              <div key={schoolKey} className="bg-black-surface border border-border-gold/40 rounded-sm overflow-hidden">
                {/* School header */}
                <div className="flex items-center">
                  <button
                    onClick={() => toggleSchool(schoolKey)}
                    className="flex-1 flex items-center gap-3 px-4 py-3.5 hover:bg-black-elevated transition-colors min-w-0"
                  >
                    <ChevronRight className={`w-4 h-4 text-text-muted flex-shrink-0 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                    <div className="text-left min-w-0 flex-1">
                      <div className="text-white font-semibold text-sm truncate">{schoolAttendees[0]?.school}</div>
                      <div className="text-text-muted text-xs">{schoolAttendees[0]?.district}</div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`text-xs font-bold ${allPresent ? 'text-green-400' : 'text-text-muted'}`}>{presentCount}/{schoolAttendees.length}</span>
                    </div>
                  </button>
                  {/* Mark all present */}
                  <button
                    onClick={async () => {
                      const toMark = schoolAttendees.filter(a => attendance[a.id]?.present !== true);
                      for (const a of toMark) await setPresentStatus(a, true);
                      if (toMark.length > 0) toast.success(`Marked all ${toMark.length} from ${schoolAttendees[0]?.school} present`);
                    }}
                    title="Mark all present"
                    className="flex-shrink-0 h-full px-3 py-3.5 border-l border-border-gold/20 text-text-muted hover:text-green-400 hover:bg-green-500/5 active:scale-95 transition-all"
                  >
                    <UserCheck className="w-4 h-4" />
                  </button>
                </div>

                {/* Members */}
                {isExpanded && (
                  <div className="border-t border-border-gold/20">
                    {schoolAttendees.map(a => {
                      const status = attendance[a.id]?.present;
                      const isSaving = savingId === a.id;
                      return (
                        <div key={a.id} className="flex items-center gap-3 px-4 py-3 border-b border-border-gold/10 last:border-b-0 hover:bg-black-primary/30 transition-colors">
                          {/* Present/Absent/Reset buttons */}
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => setPresentStatus(a, true)}
                              disabled={isSaving}
                              className={`flex-shrink-0 w-10 h-10 rounded-sm border flex items-center justify-center transition-all ${
                                status === true ? 'bg-green-500/20 border-green-500 text-green-400' : 'bg-black-primary border-border-gold/20 text-text-muted hover:border-green-500/50'
                              } ${isSaving ? 'opacity-50 cursor-wait' : ''}`}
                              title="Mark present"
                            >
                              {isSaving && status === true ? <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" /> : <Check className="w-4 h-4" />}
                            </button>
                            <button
                              onClick={() => setPresentStatus(a, false)}
                              disabled={isSaving}
                              className={`flex-shrink-0 w-10 h-10 rounded-sm border flex items-center justify-center transition-all ${
                                status === false ? 'bg-red-500/20 border-red-500/60 text-red-400' : 'bg-black-primary border-border-gold/20 text-text-muted hover:border-red-500/50'
                              } ${isSaving ? 'opacity-50 cursor-wait' : ''}`}
                              title="Mark absent"
                            >
                              {isSaving && status === false ? <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" /> : <X className="w-4 h-4" />}
                            </button>
                            <button
                              onClick={() => setPresentStatus(a, null)}
                              disabled={isSaving || status === null}
                              className={`flex-shrink-0 w-10 h-10 rounded-sm border flex items-center justify-center transition-all ${
                                status === null ? 'bg-gray-500/20 border-gray-500/50 text-gray-500' : 'bg-black-primary border-border-gold/20 text-text-muted hover:border-gray-500/50'
                              } ${isSaving ? 'opacity-50 cursor-wait' : ''}`}
                              title="Reset (Nothing)"
                            >
                              {isSaving && status === null ? <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                            </button>
                          </div>

                          {/* Info */}
                          <div className="flex-1 min-w-0">
                            <div className="text-white text-sm font-medium truncate">{a.name}</div>
                            <div className="flex items-center gap-2 flex-wrap">
                              {a.aissaCode && <span className="text-gold-primary text-[10px] font-mono">{a.aissaCode}</span>}
                              {a.contact && <span className="text-text-muted text-[10px]">{a.contact}</span>}
                              {a.hasMic?.toLowerCase().startsWith('y') && (
                                <span className="text-blue-400 text-[10px] font-bold">MIC</span>
                              )}
                              {a.food && <span className="text-text-muted/60 text-[10px]">{a.food}</span>}
                            </div>
                          </div>

                          {/* Edit QR button */}
                          <button
                            onClick={() => generateEditLink(a)}
                            className="flex-shrink-0 p-1.5 text-text-muted hover:text-gold-primary transition-colors"
                            title="Generate one-time edit QR"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          {filtered.length === 0 && !loading && (
            <div className="text-center py-16 text-text-muted">
              <Users className="w-10 h-10 mx-auto mb-3 opacity-20" />
              <p className="text-sm">No attendees found.</p>
            </div>
          )}
        </div>
      )}

      {/* ── Token Manager Integration ── */}
      {scannedSchool && (
        <div className="mt-8 pt-8 border-t border-border-gold/30">
          <SchoolTokenManager 
            school={scannedSchool} 
            onBack={() => { setScannedSchool(null); setSearch(''); }} 
            profile={profile} 
            user={user} 
            onShareWhatsApp={() => {}} 
            hideMembersList={true} 
          />
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TAB: SHARE QRs — QR code per school for WhatsApp sharing
// ═══════════════════════════════════════════════════════════════

async function svgToPngBlob(svgEl: SVGSVGElement, label: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const W = 480; const H = 560;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    const svgStr = new XMLSerializer().serializeToString(svgEl);
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      ctx.fillStyle = '#0d0d0d';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#c9a84c';
      ctx.lineWidth = 3;
      ctx.strokeRect(12, 12, W - 24, H - 24);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(60, 60, 360, 360);
      ctx.drawImage(img, 60, 60, 360, 360);
      ctx.fillStyle = '#c9a84c';
      ctx.font = 'bold 13px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('AISSA AWARDS 2026 — REGISTRATION', W / 2, 45);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px Arial';
      const maxW = W - 40;
      const words = label.split(' ');
      let line = ''; const lines: string[] = [];
      for (const word of words) {
        const test = line + (line ? ' ' : '') + word;
        if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = word; }
        else line = test;
      }
      if (line) lines.push(line);
      lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, W / 2, 450 + i * 26));
      ctx.fillStyle = '#c9a84c';
      ctx.font = '12px Arial';
      ctx.fillText('Scan QR to register your school members', W / 2, 530);
      URL.revokeObjectURL(url);
      canvas.toBlob(b => b ? resolve(b) : reject(new Error('blob fail')), 'image/png');
    };
    img.onerror = reject;
    img.src = url;
  });
}

function SchoolQRTab({ profile, user }: { profile: any; user: any }) {
  const [schools, setSchools] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sharing, setSharing] = useState<string | null>(null);

  useEffect(() => {
    getDocs(collection(db, 'leaderboard')).then(snap => {
      const list: any[] = [];
      snap.docs.forEach(d => { if (d.id !== '_summary') list.push({ id: d.id, ...d.data() }); });
      list.sort((a, b) => (a.schoolName || a.id).localeCompare(b.schoolName || b.id));
      setSchools(list);
    }).catch(() => toast.error('Failed to load schools')).finally(() => setLoading(false));
  }, []);

  const handleShare = async (school: any) => {
    const schoolName = school.schoolName || school.id;
    const url = `https://awards.aissa.lk/guest-edit/${school.id}/SETUP`;
    const message = `🎓 *AISSA Awards 2026 — Member Registration*\n\n📌 *${schoolName}*\n\nScan the QR code (or use the link below) to register your school's attending members.\n\n🔗 ${url}\n\n_Fill in all attending members' details. The registration team will assign tokens on the event day._`;

    setSharing(school.id);
    try {
      const svgEl = document.querySelector(`#school-qr-${school.id} svg`) as SVGSVGElement;
      if (!svgEl) throw new Error('QR not found');

      const blob = await svgToPngBlob(svgEl, schoolName);
      const file = new File([blob], `${schoolName}-AISSA-QR.png`, { type: 'image/png' });

      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: `AISSA QR — ${schoolName}`, text: message, files: [file] });
        toast.success('Shared!');
      } else {
        const a = Object.assign(document.createElement('a'), {
          href: URL.createObjectURL(blob),
          download: `${schoolName}-AISSA-QR.png`,
        });
        a.click(); URL.revokeObjectURL(a.href);
        setTimeout(() => window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank'), 300);
        toast.success('QR downloaded + WhatsApp opened');
      }

      addDoc(collection(db, 'shareLog'), {
        sharedBy: user?.email || '', sharedByName: profile?.displayName || '',
        schoolId: school.id, schoolName, platform: 'WhatsApp', url, sharedAt: serverTimestamp(),
      }).catch(() => {});
    } catch (err: any) {
      if (err?.name !== 'AbortError') toast.error('Share failed. Try the download button.');
    } finally {
      setSharing(null);
    }
  };

  const handleDownload = async (school: any) => {
    const schoolName = school.schoolName || school.id;
    const svgEl = document.querySelector(`#school-qr-${school.id} svg`) as SVGSVGElement;
    if (!svgEl) return;
    setSharing(school.id + '-dl');
    try {
      const blob = await svgToPngBlob(svgEl, schoolName);
      const a = Object.assign(document.createElement('a'), {
        href: URL.createObjectURL(blob),
        download: `${schoolName}-AISSA-QR.png`,
      });
      a.click(); URL.revokeObjectURL(a.href);
    } catch { toast.error('Download failed'); }
    finally { setSharing(null); }
  };

  const filtered = schools.filter(s =>
    (s.schoolName || s.id).toLowerCase().includes(search.toLowerCase()) ||
    (s.district || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-3 mb-5 items-start">
        <div className="flex-1">
          <h2 className="text-white font-bold text-lg mb-1">School Registration QRs</h2>
          <p className="text-text-muted text-sm">Send each school their QR. They scan it → register their members.</p>
        </div>
      </div>

      <div className="relative mb-5">
        <Search className="absolute left-3 top-3 w-4 h-4 text-text-muted" />
        <input type="text" placeholder="Search school or district…" value={search} onChange={e => setSearch(e.target.value)}
          className="w-full pl-9 bg-black-surface border border-border-gold rounded-sm px-4 py-2.5 text-white text-sm focus:outline-none focus:border-gold-primary transition-colors" />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin w-8 h-8 border-2 border-gold-primary border-t-transparent rounded-full" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map(school => {
            const schoolName = school.schoolName || school.id;
            const guestUrl = `https://awards.aissa.lk/guest-edit/${school.id}/SETUP`;
            const isSharing = sharing === school.id;
            const isDl = sharing === school.id + '-dl';
            return (
              <div key={school.id} className="bg-black-surface border border-border-gold/40 rounded-sm p-4 flex flex-col items-center text-center hover:border-gold-primary/40 transition-colors">
                <p className="text-white font-bold text-sm mb-0.5 leading-tight">{schoolName}</p>
                <p className="text-text-muted text-xs mb-4">{school.district}</p>

                <div id={`school-qr-${school.id}`} className="bg-white p-3 rounded-sm mb-4">
                  <QRCodeSVG value={guestUrl} size={160} />
                </div>

                <div className="flex gap-2 w-full">
                  <button onClick={() => handleShare(school)} disabled={isSharing || isDl}
                    className="flex-1 flex items-center justify-center gap-1.5 bg-gold-primary text-black-primary font-bold py-2.5 rounded-sm text-xs hover:bg-gold-light transition-colors disabled:opacity-50">
                    {isSharing ? <div className="w-3 h-3 border-2 border-black-primary border-t-transparent rounded-full animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
                    {isSharing ? 'Sharing…' : 'Share'}
                  </button>
                  <button onClick={() => handleDownload(school)} disabled={isSharing || isDl}
                    className="flex items-center justify-center gap-1.5 border border-border-gold/50 text-text-muted px-3 py-2.5 rounded-sm text-xs hover:text-white hover:border-border-gold transition-colors disabled:opacity-50" title="Download PNG">
                    {isDl ? <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="col-span-full text-center py-16 text-text-muted text-sm">No schools found.</div>
          )}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TAB 2: TOKENS (seat-selection model per school)
// ═══════════════════════════════════════════════════════════════
function TokensTab({ profile, user, isSuperAdmin }: { profile: any; user: any; isSuperAdmin: boolean }) {
  const [schools, setSchools] = useState<any[]>([]);
  const [loadingSchools, setLoadingSchools] = useState(true);
  const [selectedSchool, setSelectedSchool] = useState<any | null>(null);
  const [search, setSearch] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [initingPools, setInitingPools] = useState(false);
  const [sheetCountBySchool, setSheetCountBySchool] = useState<Record<string, number>>({});

  useEffect(() => { fetchSchools(); fetchSheetCounts(); }, []);

  // Fetch the Google Sheet once and build a normalizedSchoolName → count map
  const fetchSheetCounts = async () => {
    try {
      const res = await fetch(SHEET_CSV_URL);
      const text = await res.text();
      const rows = parseCSV(text).slice(1).filter(r => r[1]?.trim());
      const counts: Record<string, number> = {};
      rows.forEach(r => {
        const key = normalizeSchool(r[3] || '');
        if (key) counts[key] = (counts[key] || 0) + 1;
      });
      setSheetCountBySchool(counts);
    } catch { /* non-critical, cards will fall back to Firestore count */ }
  };

  const fetchSchools = async () => {
    setLoadingSchools(true);
    try {
      const snap = await getDocs(collection(db, 'leaderboard'));
      const list: any[] = [];
      snap.docs.forEach(d => { if (d.id !== '_summary') list.push({ id: d.id, ...d.data() }); });
      list.sort((a, b) => (a.schoolName || a.id).localeCompare(b.schoolName || b.id));
      setSchools(list);
    } catch { toast.error('Failed to load schools'); }
    finally { setLoadingSchools(false); }
  };

  // QR scanner to look up a school
  useEffect(() => {
    if (!scannerOpen) return;
    const scanner = new Html5QrcodeScanner('token-reader', { qrbox: { width: 250, height: 250 }, fps: 10, videoConstraints: { facingMode: "environment" } }, false);
    const onScan = (text: string) => {
      if (text.includes('/guest-edit/')) {
        const parts = text.split('/guest-edit/');
        if (parts.length > 1) {
          const schoolId = parts[1].split('/')[0];
          const found = schools.find(s => s.id === schoolId);
          if (found) { setSelectedSchool(found); scanner.clear().catch(() => {}); setScannerOpen(false); toast.success(`Found ${found.schoolName || found.id}`); }
          else toast.error('School not found.');
        }
      } else toast.error('Invalid QR Code');
    };
    scanner.render(onScan, () => {});
    return () => { scanner.clear().catch(() => {}); };
  }, [scannerOpen, schools]);

  // One-time: write pre-generated pools to Firestore
  const initPools = async () => {
    if (!window.confirm('Load all pre-generated token pools (A-Z, 20 each) into Firestore? Do this once only.')) return;
    setInitingPools(true);
    try {
      const batch = writeBatch(db);
      Object.entries(TOKEN_POOL).forEach(([section, pool]) => {
        batch.set(doc(db, 'tokenPool', section), { pool, section, generatedAt: serverTimestamp() });
      });
      await batch.commit();
      toast.success('All 26 section pools loaded into Firestore!');
    } catch {
      toast.error('Failed to initialize pools');
    } finally {
      setInitingPools(false);
    }
  };

  const filtered = schools.filter(s =>
    (s.schoolName || s.id).toLowerCase().includes(search.toLowerCase()) ||
    (s.district || '').toLowerCase().includes(search.toLowerCase())
  );

  const handleShareWhatsApp = async (school: any) => {
    const url = `https://awards.aissa.lk/guest-edit/${school.id}/SETUP`;
    const message = `🎓 *AISSA Awards 2026 — Event Registration*\n\nHello *${school.schoolName || school.id}*!\n\nPlease register your attending members using the link below:\n${url}\n\nYou'll receive a final check-in QR on the event day.`;
    try {
      await addDoc(collection(db, 'shareLog'), {
        sharedBy: user?.email || 'Unknown',
        sharedByName: profile?.displayName || user?.displayName || 'Unknown',
        schoolId: school.id, schoolName: school.schoolName || school.id,
        platform: 'WhatsApp', url, sharedAt: serverTimestamp(),
      });
    } catch { /* non-critical */ }
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
    toast.success(`Shared for ${school.schoolName || school.id}`);
  };

  if (selectedSchool) {
    return (
      <SchoolTokenManager
        school={selectedSchool}
        onBack={() => { setSelectedSchool(null); fetchSchools(); }}
        profile={profile}
        user={user}
        onShareWhatsApp={() => handleShareWhatsApp(selectedSchool)}
      />
    );
  }

  return (
    <div>
      {/* Init pools (superadmin only, one-time) */}
      {isSuperAdmin && (
        <div className="mb-5 bg-black-surface border border-border-gold/30 rounded-sm p-4 flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Settings className="w-4 h-4 text-gold-primary" />
              <p className="text-white text-sm font-bold">Token Pool — One-Time Init</p>
              <span className="text-[10px] text-text-muted border border-border-gold/30 px-2 py-0.5 rounded">superadmin</span>
            </div>
            <p className="text-text-muted text-xs">Loads the pre-generated A–Z pools (20 tokens each) into Firestore. Do this once before the event.</p>
          </div>
          <button onClick={initPools} disabled={initingPools}
            className="flex-shrink-0 flex items-center gap-2 bg-gold-primary text-black-primary font-bold px-4 py-2 rounded-sm text-xs hover:bg-gold-light transition-colors disabled:opacity-50">
            {initingPools ? <div className="w-3 h-3 border-2 border-black-primary border-t-transparent rounded-full animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
            {initingPools ? 'Loading…' : 'Load Pools to Firestore'}
          </button>
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 w-4 h-4 text-text-muted" />
          <input type="text" placeholder="Search school…" value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 bg-black-surface border border-border-gold rounded-sm px-4 py-2.5 text-white text-sm focus:outline-none focus:border-gold-primary transition-colors" />
        </div>
        <button onClick={() => setScannerOpen(true)} className="flex items-center gap-2 bg-gold-primary text-black-primary px-4 py-2.5 rounded-sm text-sm font-bold hover:bg-gold-light transition-colors">
          <Camera className="w-4 h-4" /> Scan QR
        </button>
        <button onClick={fetchSchools} className="flex items-center gap-2 border border-border-gold/50 text-text-muted px-4 py-2.5 rounded-sm text-sm hover:text-white transition-colors">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Scanner */}
      {scannerOpen && (
        <div className="fixed inset-0 z-50 bg-black/98 flex flex-col">
          <div className="flex items-center justify-between px-4 py-4 border-b border-border-gold/30">
            <div>
              <h3 className="text-white font-bold text-sm">Scan School QR</h3>
              <p className="text-text-muted text-xs mt-0.5">Point camera at the school's registration QR code</p>
            </div>
            <button onClick={() => setScannerOpen(false)} className="w-10 h-10 flex items-center justify-center bg-black-surface border border-border-gold/40 rounded-sm text-text-muted hover:text-white active:scale-95 transition-all">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center p-4">
            <div className="w-full max-w-sm">
              <div id="token-reader" className="w-full rounded-sm overflow-hidden" />
            </div>
          </div>
        </div>
      )}

      {/* School grid */}
      {loadingSchools ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin w-8 h-8 border-2 border-gold-primary border-t-transparent rounded-full" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map(school => (
            <SchoolTokenCard
              key={school.id}
              school={school}
              onManage={() => setSelectedSchool(school)}
              onShare={() => handleShareWhatsApp(school)}
              sheetMemberCount={sheetCountBySchool[normalizeSchool(school.schoolName || school.id)] ?? null}
            />
          ))}
          {filtered.length === 0 && (
            <div className="col-span-full text-center py-16 text-text-muted text-sm">No schools found.</div>
          )}
        </div>
      )}
    </div>
  );
}

function SchoolTokenCard({ school, onManage, onShare, sheetMemberCount }: {
  school: any; onManage: () => void; onShare: () => void; sheetMemberCount: number | null;
}) {
  const [tokenCount, setTokenCount] = useState<number | null>(null);
  const [firestoreMemberCount, setFirestoreMemberCount] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    getDocs(collection(db, `eventRegistration/${school.id}/members`))
      .then(snap => {
        setFirestoreMemberCount(snap.size);
        setTokenCount(snap.docs.filter(d => d.data().tokenAssigned).length);
      }).catch(() => { setFirestoreMemberCount(0); setTokenCount(0); });
    if (school.guestEditSubmitted) setSubmitted(true);
  }, [school.id, school.guestEditSubmitted]);

  // Show whichever is higher — Sheet is ground truth before sync, Firestore after sync
  const displayMemberCount = Math.max(sheetMemberCount ?? 0, firestoreMemberCount ?? 0);
  const isLoaded = firestoreMemberCount !== null;

  return (
    <div className="bg-black-surface border border-border-gold/40 rounded-sm p-4 flex flex-col hover:border-gold-primary/40 transition-colors">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="min-w-0">
          <h3 className="text-white font-bold text-sm leading-tight truncate">{school.schoolName || school.id}</h3>
          <p className="text-text-muted text-xs mt-0.5">{school.district}</p>
        </div>
        {submitted && (
          <span className="flex-shrink-0 text-[10px] bg-green-500/15 text-green-400 border border-green-500/30 px-2 py-0.5 rounded-full font-bold">Submitted</span>
        )}
      </div>
      <div className="flex gap-3 mb-4 text-xs">
        <span className={`font-semibold ${
          !isLoaded ? 'text-text-muted' :
          displayMemberCount === 0 ? 'text-text-muted' : 'text-white'
        }`}>
          {!isLoaded ? '…' : displayMemberCount} members
        </span>
        <span className="text-gold-primary font-bold">{tokenCount ?? '…'} tokens</span>
        {sheetMemberCount !== null && firestoreMemberCount !== null && sheetMemberCount > firestoreMemberCount && (
          <span className="text-yellow-500/70 text-[10px]" title="Firestore not yet synced">(sync needed)</span>
        )}
      </div>
      <div className="flex gap-2 mt-auto">
        <button onClick={onManage} className="flex-1 flex items-center justify-center gap-1.5 bg-gold-primary text-black-primary py-2 rounded-sm font-bold text-xs hover:bg-gold-light transition-colors">
          <LayoutGrid className="w-3.5 h-3.5" /> Tokens
        </button>
        <button onClick={onShare} className="flex items-center justify-center gap-1.5 border border-gold-primary/50 text-gold-primary px-3 py-2 rounded-sm font-bold text-xs hover:bg-gold-primary/10 transition-colors">
          <Share2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function SchoolTokenManager({ school, onBack, profile, user, onShareWhatsApp, hideMembersList }: {
  school: any; onBack: () => void; profile: any; user: any; onShareWhatsApp: () => void; hideMembersList?: boolean;
}) {
  const [members, setMembers] = useState<any[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [selectedSection, setSelectedSection] = useState('A');
  const [pool, setPool] = useState<string[]>([]);
  const [assignedMap, setAssignedMap] = useState<Record<string, string>>({}); // tokenId → schoolId
  const [selectedTokens, setSelectedTokens] = useState<Set<string>>(new Set());
  const [loadingPool, setLoadingPool] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [showEditQR, setShowEditQR] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [sessionToken, setSessionToken] = useState('');
  const [justAssigned, setJustAssigned] = useState<string[]>([]);
  const [updateTrigger, setUpdateTrigger] = useState(0);
  const [showTokensModal, setShowTokensModal] = useState(false);

  const isAdmin = profile?.role === 'admin' || profile?.role === 'superadmin';
  const guestEditUrl = `https://awards.aissa.lk/guest-edit/${school.id}/${sessionToken}`;

  useEffect(() => { fetchMembers(); }, [school.id]);
  useEffect(() => { fetchPool(); }, [selectedSection]);

  const fetchMembers = async () => {
    setLoadingMembers(true);
    try {
      const snap = await getDocs(collection(db, `eventRegistration/${school.id}/members`));
      setMembers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch { toast.error('Failed to load members'); }
    finally { setLoadingMembers(false); }
  };

  const handleSyncFromSheet = async () => {
    setSyncing(true);
    try {
      const res = await fetch(SHEET_CSV_URL);
      const text = await res.text();
      const rows = parseCSV(text).slice(1);
      
      // Use normalizeSchool for fuzzy matching (handles typos, spacing, casing)
      const targetNorm = normalizeSchool(school.schoolName || school.id);
      const sheetMembers = rows.filter(r => normalizeSchool(r[3] || '') === targetNorm);
      
      if (sheetMembers.length === 0) {
        toast(`No members found in Sheet for "${school.schoolName || school.id}"`, { icon: 'ℹ️' });
        setSyncing(false);
        return;
      }

      const batch = writeBatch(db);
      sheetMembers.forEach(r => {
        const name = r[1] || '';
        if (!name.trim()) return;
        const generatedId = rowId(r[0] || '', name);
        batch.set(doc(db, `eventRegistration/${school.id}/members`, generatedId), {
          name: name.trim(),
          role: 'Pre-registered',
          addedAt: new Date().toISOString(),
          addedVia: 'sheetSync'
        }, { merge: true });
      });
      
      await batch.commit();
      toast.success(`Synced ${sheetMembers.length} members from Sheet!`);
      fetchMembers();
    } catch {
      toast.error('Failed to sync from sheet');
    } finally {
      setSyncing(false);
    }
  };

  const fetchPool = async () => {
    setLoadingPool(true);
    setSelectedTokens(new Set());
    try {
      const poolDoc = await getDoc(doc(db, 'tokenPool', selectedSection));
      if (!poolDoc.exists()) { setPool([]); setLoadingPool(false); return; }
      const poolData = poolDoc.data().pool as string[] || [];
      setPool(poolData);

      // Fetch all tokens in this section to know which are taken
      const tokensSnap = await getDocs(collection(db, 'tokens'));
      const map: Record<string, string> = {};
      tokensSnap.docs.forEach(d => {
        if (d.id.startsWith(selectedSection + '-')) {
          map[d.id] = d.data().schoolId || 'assigned';
        }
      });
      setAssignedMap(map);
    } catch { toast.error('Failed to load token pool'); }
    finally { setLoadingPool(false); }
  };

  const toggleToken = (tokenId: string) => {
    if (assignedMap[tokenId]) return; // already taken
    
    // Count tokens already assigned to this school ACROSS ALL SECTIONS (from members with tokenAssigned)
    const tokensAlreadyAssigned = members.filter(m => m.tokenAssigned).length;
    const tokensRemaining = Math.max(0, members.length - tokensAlreadyAssigned);

    setSelectedTokens(prev => {
      const next = new Set(prev);
      if (next.has(tokenId)) {
        next.delete(tokenId);
      } else {
        if (next.size >= tokensRemaining) {
          toast.error(`Limit: ${members.length} members — ${tokensAlreadyAssigned} already have tokens. ${tokensRemaining} remaining.`);
          return next;
        }
        next.add(tokenId);
      }
      return next;
    });
  };

  const handleAssign = async () => {
    if (selectedTokens.size === 0) { toast('Select at least one token', { icon: 'ℹ️' }); return; }
    setAssigning(true);
    
    const tokenList = Array.from(selectedTokens);
    try {
      const batch = writeBatch(db);
      
      // Fetch members to attach tokens to them
      const membersSnap = await getDocs(collection(db, `eventRegistration/${school.id}/members`));
      const membersList = membersSnap.docs.map(d => ({ id: d.id, ...d.data() as any })).filter(m => !m.tokenAssigned);

      tokenList.forEach((tokenId, i) => {
        batch.set(doc(db, 'tokens', tokenId), {
          section: selectedSection,
          schoolId: school.id,
          schoolName: school.schoolName || school.id,
          used: false,
          assignedAt: new Date().toISOString(),
        });
        
        // Assign to a member if available
        if (membersList[i]) {
          batch.update(doc(db, `eventRegistration/${school.id}/members`, membersList[i].id), {
            tokenAssigned: tokenId
          });
          // Also mark as present in Firestore attendance
          batch.set(doc(db, 'attendance', membersList[i].id), {
            present: true,
            name: membersList[i].name,
            school: school.schoolName || school.id,
            updatedAt: new Date().toISOString(),
          }, { merge: true });
        }
      });
      await batch.commit();
      
      // Call Apps Script to mark attendance in Google Sheet
      try {
        const scriptUrl = import.meta.env.VITE_SHEET_SYNC_URL;
        if (scriptUrl) {
          fetch(scriptUrl, {
            method: 'POST',
            body: JSON.stringify({
              action: 'markAttendanceBulk',
              school: school.schoolName || school.id,
              tokens: tokenList
            })
          }).catch(console.error);
        }
      } catch (e) { console.error('Webhook error', e); }

      setJustAssigned(tokenList);
      setAssignedMap(prev => {
        const next = { ...prev };
        tokenList.forEach(t => { next[t] = school.id; });
        return next;
      });
      setSelectedTokens(new Set());
      setUpdateTrigger(prev => prev + 1);
      toast.success(`${tokenList.length} token${tokenList.length !== 1 ? 's' : ''} assigned to ${school.schoolName || school.id}`);
      fetchMembers(); // Refresh members list
    } catch { toast.error('Assignment failed'); }
    finally { setAssigning(false); }
  };

  const handleRevokeToken = async (tokenId: string) => {
    if (!window.confirm(`Revoke token ${tokenId}? This cannot be undone if the token was used.`)) return;
    try {
      await deleteDoc(doc(db, 'tokens', tokenId));
      setAssignedMap(prev => { const next = { ...prev }; delete next[tokenId]; return next; });
      setJustAssigned(prev => prev.filter(t => t !== tokenId));
      setUpdateTrigger(prev => prev + 1);
      toast.success(`Token ${tokenId} revoked`);
    } catch { toast.error('Failed to revoke token'); }
  };

  const myAssignedTokens = Object.keys(assignedMap).filter(t => assignedMap[t] === school.id && t.startsWith(selectedSection + '-'));

  const downloadQR = () => {
    const svg = document.querySelector('#guest-edit-qr svg') as SVGSVGElement;
    if (!svg) return;
    const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
    const a = Object.assign(document.createElement('a'), { download: `${school.schoolName || school.id}-edit-qr.svg`, href: URL.createObjectURL(blob) });
    a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <div className="max-w-4xl mx-auto">
      {/* Back */}
      <button onClick={onBack} className="flex items-center gap-1.5 text-text-muted hover:text-gold-primary text-sm transition-colors mb-4 font-bold border border-border-gold/30 px-3 py-1.5 rounded-sm bg-black-surface">
        <ArrowLeft className="w-4 h-4" /> {hideMembersList ? 'Close Desk' : 'All Schools'}
      </button>

      {/* School header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h2 className="text-xl font-bold text-white">{school.schoolName || school.id}</h2>
          <p className="text-text-muted text-xs mt-0.5">{school.district} · {members.length} pre-registered members</p>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
          <button onClick={fetchMembers} className="flex items-center justify-center gap-1.5 border border-border-gold/40 text-text-muted px-3 py-2.5 rounded-sm text-xs hover:text-white active:scale-95 transition-all">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button onClick={async () => {
            const tok = generateShortId();
            setSessionToken(tok);
            setShowEditQR(true);
            const batch = writeBatch(db);
            batch.set(doc(db, 'eventRegistration', school.id), { sessionToken: tok }, { merge: true });
            members.forEach(m => {
              batch.update(doc(db, `eventRegistration/${school.id}/members`, m.id), { sessionToken: tok });
            });
            try { await batch.commit(); }
            catch { toast.error('Failed to secure session'); }
          }} className="flex items-center justify-center gap-1.5 border border-gold-primary/50 text-gold-primary px-3 py-2.5 rounded-sm text-xs font-bold hover:bg-gold-primary/10 active:scale-95 transition-all">
            <QrCode className="w-3.5 h-3.5" /> Edit QR
          </button>
          <button onClick={handleSyncFromSheet} disabled={syncing} className="flex items-center justify-center gap-1.5 border border-gold-primary/40 text-gold-primary px-3 py-2.5 rounded-sm text-xs hover:bg-gold-primary/10 active:scale-95 transition-all disabled:opacity-50">
            {syncing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Sync Sheet
          </button>
          <button onClick={onShareWhatsApp} className="flex items-center justify-center gap-1.5 border border-border-gold/40 text-text-muted px-3 py-2.5 rounded-sm text-xs hover:text-white active:scale-95 transition-all">
            <Share2 className="w-3.5 h-3.5" /> WhatsApp
          </button>
        </div>
      </div>

      {/* Guest Edit QR */}
      {showEditQR && (
        <div className="mb-6 bg-gold-primary/5 border border-gold-primary/20 rounded-sm p-5">
          <div className="flex flex-col md:flex-row gap-5 items-start">
            <div id="guest-edit-qr" className="bg-white p-4 rounded-sm flex-shrink-0">
              <QRCodeSVG value={guestEditUrl} size={160} />
            </div>
            <div className="flex-1">
              <h4 className="text-gold-primary font-bold mb-2 text-sm">Guest Edit QR</h4>
              <p className="text-text-muted text-xs leading-relaxed mb-3">Show this QR to the school representative. They scan it with their phone to add/edit/remove members.</p>
              <p className="font-mono text-[10px] text-text-muted/60 break-all mb-4">{guestEditUrl}</p>
              <div className="flex gap-2">
                <button onClick={downloadQR} className="flex items-center gap-1.5 text-xs border border-border-gold text-text-muted px-3 py-1.5 rounded-sm hover:text-white transition-colors">
                  <Download className="w-3 h-3" /> Download SVG
                </button>
                <button onClick={() => { setShowEditQR(false); fetchMembers(); }} className="text-xs text-text-muted underline hover:text-white px-3 py-1.5">
                  Close & Refresh
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pre-registered members */}
      {!hideMembersList && members.length > 0 && (
        <div className="mb-6 bg-black-surface border border-border-gold/40 rounded-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-border-gold/30 flex items-center justify-between">
            <p className="text-text-muted text-xs uppercase tracking-wider">Pre-registered Members</p>
            <div className="flex items-center gap-3">
              <span className="text-text-muted text-xs">{members.filter(m => m.tokenAssigned).length}/{members.length} tokens</span>
              <span className="text-gold-primary text-xs font-bold">{members.length} total</span>
            </div>
          </div>
          <div className="divide-y divide-border-gold/20">
            {members.map((m, idx) => (
              <div key={m.id} className={`flex items-center gap-3 px-4 py-3 ${m.tokenAssigned ? 'bg-green-500/5' : ''}`}>
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 ${
                  m.tokenAssigned ? 'bg-green-500/20 border border-green-500/40 text-green-400' : 'bg-gold-primary/10 border border-gold-primary/20 text-gold-primary'
                }`}>{idx + 1}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-white text-sm font-medium truncate">{m.name}</div>
                  <div className="text-text-muted text-xs">{m.role || 'Member'}</div>
                </div>
                {m.tokenAssigned ? (
                  <span className="bg-green-500/20 text-green-300 border border-green-500/40 px-2.5 py-1 rounded font-mono font-bold text-xs tracking-wider flex-shrink-0">{m.tokenAssigned}</span>
                ) : (
                  <span className="text-text-muted/40 text-[10px] bg-black-primary px-2 py-1 rounded border border-border-gold/20">Pending</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Token Seat Selection ── */}
      <div className="bg-black-surface border border-border-gold/40 rounded-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-border-gold/30">
          <p className="text-white font-bold text-sm mb-3">Assign Tokens — Seat Selection</p>

          {/* Section selector */}
          <div className="flex flex-wrap gap-1.5 mb-1">
            {SECTIONS.map(s => (
              <button key={s} onClick={() => setSelectedSection(s)}
                className={`w-10 h-10 rounded-sm font-bold text-sm border transition-all active:scale-95 ${
                  selectedSection === s
                    ? 'bg-gold-primary text-black-primary border-gold-primary'
                    : 'border-border-gold/40 text-text-muted hover:border-gold-primary hover:text-gold-primary'
                }`}>
                {s}
              </button>
            ))}
          </div>
          <p className="text-text-muted text-[10px]">Select section → tap tokens → Assign</p>
        </div>

        {/* Legend */}
        <div className="px-4 py-2 border-b border-border-gold/20 flex items-center gap-4 text-[10px] text-text-muted">
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-gold-primary/30 border border-gold-primary/50" />Available</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-blue-500/30 border border-blue-500/50" />Selected</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-white/5 border border-white/10" />Taken</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-green-500/20 border border-green-500/40" />Yours</span>
        </div>

        {/* Token grid */}
        <div className="p-4">
          {loadingPool ? (
            <div className="flex items-center justify-center py-10">
              <div className="animate-spin w-6 h-6 border-2 border-gold-primary border-t-transparent rounded-full" />
            </div>
          ) : pool.length === 0 ? (
            <div className="text-center py-10">
              <AlertCircle className="w-8 h-8 text-text-muted/30 mx-auto mb-3" />
              <p className="text-text-muted text-sm">No pool generated for Section {selectedSection}.</p>
              <p className="text-text-muted/50 text-xs mt-1">Ask a superadmin to generate the token pool.</p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-80 overflow-y-auto pr-1">
              {pool.map(tokenId => {
                const takenBy = assignedMap[tokenId];
                const isMySchool = takenBy === school.id;
                const isTakenByOther = takenBy && !isMySchool;
                const isSelected = selectedTokens.has(tokenId);
                return (
                  <button
                    key={tokenId}
                    onClick={() => toggleToken(tokenId)}
                    disabled={!!isTakenByOther}
                    title={isTakenByOther ? 'Taken by another school' : isMySchool ? `Assigned to ${school.schoolName}` : 'Available'}
                    className={`min-w-[52px] min-h-[44px] px-2 py-2 rounded-sm font-mono text-xs font-bold border transition-all active:scale-95 ${
                      isMySchool
                        ? 'bg-green-500/20 border-green-500/50 text-green-300'
                        : isTakenByOther
                        ? 'bg-white/5 border-white/10 text-text-muted/30 cursor-not-allowed'
                        : isSelected
                        ? 'bg-blue-500/30 border-blue-500 text-blue-200 scale-105 shadow-lg shadow-blue-500/20'
                        : 'bg-gold-primary/15 border-gold-primary/40 text-gold-primary hover:bg-gold-primary/30'
                    }`}
                  >
                    {tokenId.split('-')[1]}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selection info + assign */}
        {(selectedTokens.size > 0 || myAssignedTokens.length > 0) && (
          <div className="px-4 pb-4">
            {selectedTokens.size > 0 && (
              <div className="mb-3">
                <p className="text-text-muted text-xs mb-2">{selectedTokens.size} selected → will assign to <span className="text-white font-semibold">{school.schoolName || school.id}</span></p>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {Array.from(selectedTokens).map(t => (
                    <span key={t} className="bg-blue-500/20 border border-blue-500/40 text-blue-200 font-mono text-xs px-2 py-1 rounded-sm flex items-center gap-1">
                      {t}
                      <button onClick={() => toggleToken(t)} className="hover:text-red-400 ml-0.5"><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                </div>
                <button onClick={handleAssign} disabled={assigning}
                  className="flex items-center gap-2 bg-gold-primary text-black-primary font-bold px-5 py-2.5 rounded-sm text-sm hover:bg-gold-light transition-colors disabled:opacity-50">
                  {assigning ? <div className="w-4 h-4 border-2 border-black-primary border-t-transparent rounded-full animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                  {assigning ? 'Assigning…' : `Assign ${selectedTokens.size} Token${selectedTokens.size !== 1 ? 's' : ''}`}
                </button>
              </div>
            )}

            {myAssignedTokens.length > 0 && (
              <div>
                <p className="text-text-muted text-xs mb-2">Tokens assigned to this school (Section {selectedSection}):</p>
                <div className="flex flex-wrap gap-1.5">
                  {myAssignedTokens.map(t => (
                    <span key={t} className="bg-green-500/15 border border-green-500/40 text-green-300 font-mono text-xs px-2 py-1 rounded-sm flex items-center gap-1.5">
                      {t}
                      <button onClick={() => handleRevokeToken(t)} className="hover:text-red-400 opacity-50 hover:opacity-100"><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* All-time assigned tokens across all sections */}
      <AllAssignedTokens 
        schoolId={school.id} 
        schoolName={school.schoolName || school.id} 
        updateTrigger={updateTrigger} 
        onRevoke={handleRevokeToken}
        onShowModal={() => setShowTokensModal(true)}
      />

      {/* Snap Picture Modal */}
      {showTokensModal && (
        <div className="fixed inset-0 z-50 bg-black-primary flex flex-col p-4 items-center justify-center">
          <div className="w-full max-w-2xl bg-black-card border-2 border-gold-primary rounded-sm p-8 text-center flex flex-col items-center">
            <h2 className="text-gold-primary font-serif font-bold text-3xl mb-2">{school.schoolName || school.id}</h2>
            <p className="text-text-muted mb-8 uppercase tracking-widest text-sm">Please photograph your tokens</p>
            <AllAssignedTokens 
              schoolId={school.id} 
              schoolName={school.schoolName || school.id} 
              updateTrigger={updateTrigger}
              displayOnly={true}
            />
            <div className="mt-12 text-white font-mono opacity-50">awards.aissa.lk/vote</div>
            <button 
              onClick={() => setShowTokensModal(false)}
              className="mt-12 bg-white/10 text-white px-8 py-3 rounded-sm font-bold hover:bg-white/20 transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function AllAssignedTokens({ schoolId, schoolName, updateTrigger, onRevoke, onShowModal, displayOnly }: { 
  schoolId: string; schoolName: string; updateTrigger?: number; onRevoke?: (t: string) => void; onShowModal?: () => void; displayOnly?: boolean;
}) {
  const [tokens, setTokens] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDocs(collection(db, 'tokens')).then(snap => {
      const mine = snap.docs.filter(d => d.data().schoolId === schoolId).map(d => d.id);
      mine.sort();
      setTokens(mine);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [schoolId, updateTrigger]);

  if (loading || tokens.length === 0) return null;

  if (displayOnly) {
    return (
      <div className="flex flex-wrap justify-center gap-4">
        {tokens.map(t => (
          <span key={t} className="bg-gold-primary/20 text-gold-primary border-2 border-gold-primary px-6 py-4 rounded-sm font-mono font-bold text-4xl">{t}</span>
        ))}
      </div>
    );
  }

  const handleShareTokens = () => {
    const message = `🎟️ *AISSA Awards 2026*\n\nTokens for *${schoolName}*:\n${tokens.join(', ')}\n\nVote now at: https://awards.aissa.lk/vote`;
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
  };

  return (
    <div className="mt-4 bg-black-surface border border-border-gold/40 rounded-sm p-4">
      <div className="flex items-center justify-between mb-4">
        <p className="text-text-muted text-xs uppercase tracking-wider">All Assigned Tokens · {schoolName} <span className="text-gold-primary font-bold ml-1">({tokens.length})</span></p>
        <div className="flex gap-2">
          {onShowModal && (
            <button onClick={onShowModal} className="text-[10px] uppercase font-bold tracking-wider px-3 py-1.5 border border-gold-primary/50 text-gold-primary rounded-sm hover:bg-gold-primary/10">
              Display for Photo
            </button>
          )}
          <button onClick={handleShareTokens} className="text-[10px] uppercase font-bold tracking-wider px-3 py-1.5 border border-green-500/50 text-green-400 rounded-sm hover:bg-green-500/10">
            Share via WhatsApp
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {tokens.map(t => (
          <span key={t} className="bg-gold-primary/15 text-gold-light border border-gold-primary/30 px-3 py-1.5 rounded-sm font-mono font-bold text-sm tracking-wider flex items-center gap-2">
            {t}
            {onRevoke && (
              <button onClick={() => onRevoke(t)} className="hover:text-red-400 opacity-50 hover:opacity-100 transition-colors" title={`Revoke ${t}`}>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TAB 3: DASHBOARD
// ═══════════════════════════════════════════════════════════════
function DashboardTab() {
  const [stats, setStats] = useState({
    totalSheet: 0, present: 0, absent: 0, notChecked: 0,
    tokensAssigned: 0, votesCast: 0, schoolsRepresented: 0,
    micSchools: 0, vegCount: 0, nonVegCount: 0,
    perSchool: [] as { school: string; total: number; present: number; tokens: number }[],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    setLoading(true);
    try {
      // Fetch sheet
      const res = await fetch(SHEET_CSV_URL);
      const text = await res.text();
      const rows = parseCSV(text).slice(1).filter(r => r[1]?.trim());
      const attendees: Attendee[] = rows.map(r => ({
        id: rowId(r[0] || '', r[1] || ''),
        timestamp: r[0] || '', name: r[1] || '', contact: r[2] || '',
        school: r[3] || '', district: r[4] || '', aissaCode: r[5] || '',
        batch: r[6] || '', hasMic: r[7] || '', micName: r[8] || '',
        micContact: r[9] || '', food: r[10] || '',
      }));

      // Fetch attendance
      const attSnap = await getDocs(collection(db, 'attendance'));
      const attMap: Record<string, boolean> = {};
      attSnap.forEach(d => { attMap[d.id] = d.data().present === true; });
      const presentIds = new Set(attSnap.docs.filter(d => d.data().present === true).map(d => d.id));
      const absentIds = new Set(attSnap.docs.filter(d => d.data().present === false).map(d => d.id));

      // Fetch tokens
      const tokSnap = await getDocs(collection(db, 'tokens'));
      const tokensBySchool: Record<string, number> = {};
      tokSnap.forEach(d => {
        const sId = d.data().schoolId || 'unknown';
        tokensBySchool[sId] = (tokensBySchool[sId] || 0) + 1;
      });

      // Fetch votes
      const votesSnap = await getDocs(collection(db, 'votes'));

      // Per school
      const schoolMap: Record<string, { total: number; present: number; school: string }> = {};
      const micSet = new Set<string>();
      let veg = 0; let nonVeg = 0;
      attendees.forEach(a => {
        const key = normalizeSchool(a.school);
        if (!schoolMap[key]) schoolMap[key] = { total: 0, present: 0, school: a.school };
        schoolMap[key].total++;
        if (presentIds.has(a.id)) schoolMap[key].present++;
        if (a.hasMic?.toLowerCase().startsWith('y')) micSet.add(key);
        if (a.food?.toLowerCase().includes('veg') && !a.food?.toLowerCase().includes('non')) veg++;
        else if (a.food?.trim()) nonVeg++;
      });

      const perSchool = Object.entries(schoolMap).map(([key, s]) => ({
        school: s.school, total: s.total, present: s.present,
        tokens: tokensBySchool[key] || 0,
      })).sort((a, b) => b.total - a.total);

      setStats({
        totalSheet: attendees.length,
        present: presentIds.size,
        absent: absentIds.size,
        notChecked: attendees.length - presentIds.size - absentIds.size,
        tokensAssigned: tokSnap.size,
        votesCast: votesSnap.size,
        schoolsRepresented: Object.keys(schoolMap).length,
        micSchools: micSet.size,
        vegCount: veg,
        nonVegCount: nonVeg,
        perSchool,
      });
    } catch (err) {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <div className="animate-spin w-8 h-8 border-2 border-gold-primary border-t-transparent rounded-full" />
    </div>
  );

  const metrics = [
    { label: 'Total Registered', value: stats.totalSheet, color: 'text-white', bg: 'bg-white/5' },
    { label: 'Present', value: stats.present, color: 'text-green-400', bg: 'bg-green-500/10' },
    { label: 'Absent', value: stats.absent, color: 'text-red-400', bg: 'bg-red-500/10' },
    { label: 'Not Checked', value: stats.notChecked, color: 'text-yellow-400', bg: 'bg-yellow-500/10' },
    { label: 'Tokens Assigned', value: stats.tokensAssigned, color: 'text-gold-primary', bg: 'bg-gold-primary/10' },
    { label: 'Votes Cast', value: stats.votesCast, color: 'text-blue-400', bg: 'bg-blue-500/10' },
    { label: 'Schools', value: stats.schoolsRepresented, color: 'text-purple-400', bg: 'bg-purple-500/10' },
    { label: 'MIC Schools', value: stats.micSchools, color: 'text-cyan-400', bg: 'bg-cyan-500/10' },
    { label: 'Vegetarian', value: stats.vegCount, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
    { label: 'Non-Veg', value: stats.nonVegCount, color: 'text-orange-400', bg: 'bg-orange-500/10' },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-white font-bold text-lg">Participation Dashboard</h2>
        <button onClick={loadStats} className="flex items-center gap-1.5 text-text-muted hover:text-white text-sm transition-colors">
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-8">
        {metrics.map(m => (
          <div key={m.label} className={`${m.bg} border border-border-gold/30 rounded-sm p-4 text-center`}>
            <div className={`text-3xl font-black font-mono ${m.color}`}>{m.value}</div>
            <div className="text-[10px] text-text-muted uppercase tracking-wider mt-1 leading-tight">{m.label}</div>
          </div>
        ))}
      </div>

      {/* Per-school table */}
      <div className="bg-black-surface border border-border-gold/40 rounded-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-border-gold/30 flex items-center justify-between">
          <p className="text-white font-bold text-sm">Per-School Breakdown</p>
          <span className="text-text-muted text-xs">{stats.perSchool.length} schools</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-text-muted border-b border-border-gold/20">
                <th className="py-2.5 px-4 text-left">School</th>
                <th className="py-2.5 px-4 text-center">Registered</th>
                <th className="py-2.5 px-4 text-center">Present</th>
                <th className="py-2.5 px-4 text-center">Tokens</th>
                <th className="py-2.5 px-4 text-center">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-gold/10">
              {stats.perSchool.map(s => (
                <tr key={s.school} className="hover:bg-black-elevated transition-colors">
                  <td className="py-3 px-4 text-white text-sm truncate max-w-[200px]">{s.school}</td>
                  <td className="py-3 px-4 text-center text-text-muted">{s.total}</td>
                  <td className="py-3 px-4 text-center text-green-400 font-bold">{s.present}</td>
                  <td className="py-3 px-4 text-center text-gold-primary font-bold font-mono">{s.tokens}</td>
                  <td className="py-3 px-4 text-center">
                    <div className="flex items-center gap-2 justify-center">
                      <div className="h-1.5 w-16 bg-black-primary rounded-full overflow-hidden">
                        <div className="h-full bg-green-500/60 rounded-full" style={{ width: `${s.total > 0 ? (s.present / s.total) * 100 : 0}%` }} />
                      </div>
                      <span className="text-text-muted text-[10px]">{s.total > 0 ? Math.round((s.present / s.total) * 100) : 0}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
