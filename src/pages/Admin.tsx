import React, { useState, useEffect, useMemo } from 'react';
import { BarChart as RechartsBarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, PieChart, Pie, Cell, Sector } from 'recharts';

import { Lock, Save, Trash2, Download, LogIn, ChevronRight, UserCog, Settings, BarChart, CheckCircle, XCircle, UploadCloud, FileUp, Edit, X, Plus, ShieldAlert, ShieldCheck, AlertTriangle, Search, ArrowUpDown, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';

import toast from 'react-hot-toast';
import { exportToCSV, parseCSV } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { db, signInWithGoogle, invalidateSettingsCache } from '../lib/firebase';
import { collection, getDocs, getDocsFromServer, getDoc, doc, setDoc, deleteDoc, updateDoc,
  getCountFromServer, query, where, addDoc, orderBy, limit, arrayUnion, writeBatch } from 'firebase/firestore';
import { uploadToCloudinary } from '../lib/cloudinary';
import { logFootprint } from '../lib/footprints';

// dnd-kit imports for Custom Ordering
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';


// Audit logging consolidated into logFootprint
const createAuditLog = logFootprint;

function AnalyticsViewer() {
   const [analytics, setAnalytics] = useState<any>(null);
   const [loading, setLoading] = useState(true);
   // School history analytics
   const [schools, setSchools] = useState<any[]>([]);
   const [selectedSchoolId, setSelectedSchoolId] = useState<string>('');
   const [historyView, setHistoryView] = useState<'total' | 'instagram' | 'facebook' | 'whatsapp' | 'linkedin'>('total');

   useEffect(() => {
     const fetchAnalytics = async () => {
        try {
           const usersSnap = await getCountFromServer(collection(db, 'users'));
           const nomsSnap = await getCountFromServer(collection(db, 'nominations'));
           const pendingSnap = await getCountFromServer(query(collection(db, 'nominations'), where('status', '==', 'pending')));
           const approvedSnap = await getCountFromServer(query(collection(db, 'nominations'), where('status', '==', 'approved')));
           
           const leaderSnap = await getDocs(collection(db, 'leaderboard'));
           let totalFB = 0, totalIG = 0, totalWA = 0, totalIN = 0;
           const schoolList: any[] = [];
           leaderSnap.docs
             .filter(docSnap => docSnap.id !== '_summary')
             .forEach(docSnap => {
              const data = docSnap.data();
              totalFB += data.facebook || 0;
              totalIG += data.instagram || 0;
              totalWA += data.whatsapp || 0;
              totalIN += data.linkedin || 0;
              if (data.history && data.history.length > 0) {
                schoolList.push({ id: docSnap.id, schoolName: data.schoolName || docSnap.id, history: data.history });
              }
           });
           // Sort schools alphabetically, casting to string to prevent crashes if schoolName is numeric
           schoolList.sort((a, b) => String(a.schoolName || '').localeCompare(String(b.schoolName || '')));
           setSchools(schoolList);
           if (schoolList.length > 0) setSelectedSchoolId(schoolList[0].id);

           setAnalytics({
              totalUsers: usersSnap.data().count,
              totalNominations: nomsSnap.data().count,
              nominationsByStatus: [
                 { _id: 'pending', count: pendingSnap.data().count },
                 { _id: 'approved', count: approvedSnap.data().count }
              ],
              nominationsByType: [],
              leaderboardEngagement: { totalFB, totalIG, totalWA, totalIN }
           });
           setLoading(false);
        } catch(err) {
           console.error(err);
           setLoading(false);
        }
     };
     fetchAnalytics();
   }, []);

   const selectedSchool = schools.find(s => s.id === selectedSchoolId);

   const BUCKET_MS = 4 * 60 * 60 * 1000; // 4 hours

   // Build 4-hour-bucketed chart data from raw history snapshots
   const historyChartData = (() => {
     const history: any[] = selectedSchool?.history || [];
     if (history.length === 0) return [];

     // Sort ascending by timestamp
     const sorted = [...history].sort(
       (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
     );

     const originMs = new Date(sorted[0].timestamp).getTime();

     // Group into 4-hour buckets — keep the LATEST entry per bucket
     const buckets: Record<number, any> = {};
     for (const h of sorted) {
       const bucketIdx = Math.floor((new Date(h.timestamp).getTime() - originMs) / BUCKET_MS);
       buckets[bucketIdx] = h; // overwrite → last save in window wins
     }

     return Object.entries(buckets)
       .sort((a, b) => Number(a[0]) - Number(b[0]))
       .map(([idxStr, h]) => {
         const bucketStartMs = originMs + Number(idxStr) * BUCKET_MS;
         const label = new Date(bucketStartMs).toLocaleString('en-LK', {
           timeZone: 'Asia/Colombo',
           month: 'short',
           day: 'numeric',
           hour: '2-digit',
           hour12: true,
         });
         return {
           time: label,
           saves: history.filter(h2 => {
             const bi = Math.floor((new Date(h2.timestamp).getTime() - originMs) / BUCKET_MS);
             return bi === Number(idxStr);
           }).length,
           Instagram: h.instagram || 0,
           Facebook:  h.facebook  || 0,
           WhatsApp:  h.whatsapp  || 0,
           LinkedIn:  h.linkedin  || 0,
         };
       });
   })();

   if (loading) return <div className="flex items-center justify-center py-20 text-gold-primary">Loading Analytics...</div>;
   if (!analytics) return <div>Error loading analytics</div>;

   return (
     <div className="space-y-8">
       {/* KPI Cards */}
       <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
         <div className="bg-black-surface border border-border-gold p-5 rounded-sm">
           <h3 className="text-text-muted text-xs uppercase tracking-wider mb-2">Total Users</h3>
           <p className="text-3xl font-black text-gold-primary">{analytics.totalUsers}</p>
         </div>
         <div className="bg-black-surface border border-border-gold p-5 rounded-sm">
           <h3 className="text-text-muted text-xs uppercase tracking-wider mb-2">Total Nominations</h3>
           <p className="text-3xl font-black text-gold-primary">{analytics.totalNominations}</p>
         </div>
         <div className="bg-black-surface border border-border-gold p-5 rounded-sm">
           <h3 className="text-text-muted text-xs uppercase tracking-wider mb-2">Pending</h3>
           <p className="text-3xl font-black text-amber-400">{analytics.nominationsByStatus?.find((s:any) => s._id === 'pending')?.count || 0}</p>
         </div>
         <div className="bg-black-surface border border-border-gold p-5 rounded-sm">
           <h3 className="text-text-muted text-xs uppercase tracking-wider mb-2">Approved</h3>
           <p className="text-3xl font-black text-green-400">{analytics.nominationsByStatus?.find((s:any) => s._id === 'approved')?.count || 0}</p>
         </div>
       </div>

       {/* Leaderboard totals */}
       <div className="bg-black-surface border border-border-gold p-5 rounded-sm">
         <h3 className="text-gold-light font-serif text-lg mb-4">Total Votes Across All Schools</h3>
         <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
           {[
             { label: 'Instagram', value: analytics.leaderboardEngagement?.totalIG || 0, color: 'text-purple-400' },
             { label: 'Facebook', value: analytics.leaderboardEngagement?.totalFB || 0, color: 'text-blue-400' },
             { label: 'WhatsApp', value: analytics.leaderboardEngagement?.totalWA || 0, color: 'text-green-400' },
             { label: 'LinkedIn', value: analytics.leaderboardEngagement?.totalIN || 0, color: 'text-sky-400' },
           ].map(item => (
             <div key={item.label} className="text-center p-3 bg-black-primary/50 rounded-sm">
               <p className="text-text-muted text-xs mb-1">{item.label}</p>
               <p className={`text-2xl font-black ${item.color}`}>{item.value.toLocaleString()}</p>
             </div>
           ))}
         </div>
       </div>

       {/* School-by-school history bar chart */}
       <div className="bg-black-surface border border-border-gold p-5 rounded-sm">
          <h3 className="text-gold-light font-serif text-lg mb-1">School Vote History</h3>
          <p className="text-text-muted text-xs mb-4">Each bar = the last <span className="text-gold-primary font-bold">Save &amp; Publish</span> within that 4-hour window. Grouped from the very first publish.</p>

          {schools.length === 0 ? (
            <div className="py-12 text-center text-text-muted text-sm">
              No history yet — click <strong className="text-white">Save &amp; Publish</strong> at least once to start recording progress.
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row gap-3 mb-4">
                {/* School picker */}
                <select
                  value={selectedSchoolId}
                  onChange={e => setSelectedSchoolId(e.target.value)}
                  className="flex-1 bg-black-primary border border-border-gold text-white text-sm rounded-sm px-3 py-2 focus:outline-none focus:border-gold-primary"
                >
                  {schools.map(s => (
                    <option key={s.id} value={s.id}>{s.schoolName}</option>
                  ))}
                </select>
                {/* Metric picker */}
                <div className="flex gap-1 flex-wrap">
                  {(['total', 'instagram', 'facebook', 'whatsapp', 'linkedin'] as const).map(metric => (
                    <button
                      key={metric}
                      onClick={() => setHistoryView(metric)}
                      className={`px-3 py-1.5 text-xs font-bold rounded-sm uppercase tracking-wider transition-colors ${
                        historyView === metric
                          ? 'bg-gold-primary text-black-primary'
                          : 'bg-black-primary border border-border-gold text-text-muted hover:text-white'
                      }`}
                    >
                      {metric}
                    </button>
                  ))}
                </div>
              </div>

              {historyChartData.length < 1 ? (
                <div className="py-8 text-center text-text-muted text-sm">
                  No publishes recorded for this school yet.
                </div>
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <RechartsBarChart data={historyChartData} margin={{ top: 5, right: 20, left: 0, bottom: 60 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#222" />
                      <XAxis dataKey="time" stroke="#555" tick={{ fill: '#888', fontSize: 9 }} angle={-45} textAnchor="end" interval={0} />
                      <YAxis stroke="#555" tick={{ fill: '#888', fontSize: 10 }} tickFormatter={(v: number) => v >= 1000 ? `${(v/1000).toFixed(1)}k` : String(v)} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0a0a0a', border: '1px solid #D4AF37', borderRadius: 2 }}
                        itemStyle={{ color: '#fff', fontSize: 12 }}
                        labelStyle={{ color: '#D4AF37', fontWeight: 'bold', marginBottom: 4 }}
                        formatter={(value: any, name: string, props: any) => [
                          `${Number(value).toLocaleString()} (${props.payload.saves} save${props.payload.saves !== 1 ? 's' : ''} this window)`,
                          name
                        ]}
                      />
                      {historyView === 'total' ? (
                        <>
                          <Bar dataKey="Instagram" stackId="a" fill="#c084fc" />
                          <Bar dataKey="Facebook" stackId="a" fill="#60a5fa" />
                          <Bar dataKey="WhatsApp" stackId="a" fill="#4ade80" />
                          <Bar dataKey="LinkedIn" stackId="a" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                          <Legend wrapperStyle={{ paddingTop: 60, fontSize: 11 }} />
                        </>
                      ) : historyView === 'instagram' ? (
                        <Bar dataKey="Instagram" fill="#c084fc" radius={[4, 4, 0, 0]} />
                      ) : historyView === 'facebook' ? (
                        <Bar dataKey="Facebook" fill="#60a5fa" radius={[4, 4, 0, 0]} />
                      ) : historyView === 'whatsapp' ? (
                        <Bar dataKey="WhatsApp" fill="#4ade80" radius={[4, 4, 0, 0]} />
                      ) : (
                        <Bar dataKey="LinkedIn" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                      )}
                    </RechartsBarChart>
                  </ResponsiveContainer>
                </div>
              )}
              <p className="text-xs text-text-muted mt-2 text-right italic">
                {selectedSchool?.history?.length || 0} total saves · {historyChartData.length} 4-hour window{historyChartData.length !== 1 ? 's' : ''}
              </p>
            </>
          )}
        </div>
     </div>
   );
}

export default function Admin() {
  const { user, profile, loading } = useAuth();
  const [activeTab, setActiveTab] = useState('leaderboard');

  if (loading) {
    return <div className="min-h-[70vh] flex items-center justify-center text-gold-primary">Loading Admin...</div>;
  }

  const isAdminOrSuper = profile?.role === 'admin' || profile?.role === 'superadmin';
  const isCounter = profile?.role === 'counter';
  const hasAccess = isAdminOrSuper || isCounter;

  if (!hasAccess) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="bg-black-card p-8 border border-border-gold rounded-sm w-full max-w-md text-center">
          <img src="/Award.png" alt="AISSA Logo" className="w-16 h-16 object-contain mx-auto mb-6 drop-shadow-[0_0_10px_rgba(212,175,55,0.3)]" />
          <Lock className="h-10 w-10 text-gold-primary/40 mx-auto mb-4" />
          <h2 className="text-2xl font-serif text-white mb-4">Admin Access Only</h2>
          <p className="text-text-muted mb-6">You need authorized admin privileges to view this page.</p>
          {!profile && (
            <button onClick={signInWithGoogle} className="w-full flex items-center justify-center gap-2 bg-gold-primary text-black-primary font-bold py-3 rounded-sm hover:bg-gold-light transition-colors">
              Sign in with Google <LogIn className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-12">
      <div className="flex justify-between items-center mb-10 border-b border-border-gold pb-6">
        <div>
          <h1 className="text-3xl font-serif text-gold-primary">Admin Portal</h1>
          <p className="text-text-muted mt-1">Manage AISSA Awards Data - {profile.role}</p>
        </div>
      </div>

      <AdminContent
        isAdminOrSuper={isAdminOrSuper}
        isCounter={isCounter}
        profile={profile}
        user={user}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
      />
    </div>
  );
}

function AdminContent({ isAdminOrSuper, isCounter, profile, user, activeTab: initialTab, setActiveTab: setParentTab }: any) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [pendingPublish, setPendingPublish] = useState<{ data: any[]; doPublish: () => Promise<void> } | null>(null);

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    setParentTab(tab);
  };

  const handleRequestPublish = (data: any[], doPublish: () => Promise<void>) => {
    setPendingPublish({ data, doPublish });
    handleTabChange('score-analysis');
  };

  const handlePublishApproved = async () => {
    if (pendingPublish) {
      await pendingPublish.doPublish();
      setPendingPublish(null);
      handleTabChange('leaderboard');
    }
  };

  const handleCancelPublish = () => {
    setPendingPublish(null);
    handleTabChange('leaderboard');
  };

  return (
    <div className="flex flex-col md:flex-row gap-8">
      {/* Sidebar Nav */}
      <div className="w-full md:w-64 flex-shrink-0">
        <div className="flex flex-col space-y-2">
          {[
            ...(isCounter || isAdminOrSuper ? [{ id: 'leaderboard', label: 'Leaderboard Manager' }] : []),
            ...(isAdminOrSuper ? [
               { id: 'score-analysis', label: pendingPublish ? '📊 Score Analysis ●' : '📊 Score Analysis' },
               { id: 'analytics', label: 'Analytics Dashboard' },
               { id: 'nominations', label: 'Nominations Viewer' },
               { id: 'fraud', label: '🛡 Fraud Review' },
               { id: 'awards', label: 'Awards Manager' },
               { id: 'settings', label: 'Site Settings' },
               { id: 'audit', label: 'Admin Audit Log' },
               { id: 'footprints', label: 'User Footprints' },
            ] : []),
            ...(profile.role === 'superadmin' ? [{ id: 'users', label: 'User Management' }] : [])
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id)}
              className={`flex items-center justify-between px-4 py-3 text-left rounded-sm transition-all ${
                activeTab === tab.id
                  ? 'bg-gold-primary/10 text-gold-primary border-l-2 border-gold-primary'
                  : tab.id === 'score-analysis' && pendingPublish
                  ? 'text-amber-400 hover:bg-black-elevated border-l-2 border-amber-500 animate-pulse'
                  : 'text-text-secondary hover:bg-black-elevated hover:text-white border-l-2 border-transparent'
              }`}
            >
              {tab.label}
              {activeTab === tab.id && <ChevronRight className="h-4 w-4" />}
            </button>
          ))}
          
          {isAdminOrSuper && (
            <Link
              to="/event-registration"
              className="flex items-center justify-between px-4 py-3 mt-4 text-left rounded-sm transition-all bg-gold-primary/10 text-gold-primary border-l-2 border-gold-primary hover:bg-gold-primary/20"
            >
              <div className="flex items-center gap-2">
                <span className="font-bold">Event Registration</span>
              </div>
              <ExternalLink className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 bg-black-card border border-border-gold rounded-sm p-6 overflow-x-auto">
        {activeTab === 'analytics' && <AnalyticsViewer />}
        {activeTab === 'leaderboard' && <LeaderboardManager onRequestPublish={handleRequestPublish} />}
        {activeTab === 'score-analysis' && isAdminOrSuper && (
          <ScoreAnalysis
            pendingPublish={pendingPublish}
            onApprovePublish={handlePublishApproved}
            onCancelPublish={handleCancelPublish}
            user={user}
          />
        )}
        {activeTab === 'nominations' && <NominationsViewer setTab={handleTabChange} />}
        {activeTab === 'fraud' && <FraudReview />}
        {activeTab === 'awards' && <AwardsManager />}
        {activeTab === 'settings' && <SiteSettings />}
        {activeTab === 'audit' && <AuditLogViewer />}
        {activeTab === 'footprints' && <FootprintViewer />}
        {activeTab === 'users' && profile.role === 'superadmin' && <UserManagement setTab={handleTabChange} />}
      </div>
    </div>
  );
}

// Sub-components for Admin
const DISTRICTS = [
  "Colombo", "Gampaha", "Kalutara", "Kandy", "Matale", "Nuwara Eliya", 
  "Galle", "Matara", "Hambantota", "Jaffna", "Kilinochchi", "Mannar", 
  "Mullaitivu", "Vavuniya", "Trincomalee", "Batticaloa", "Ampara", 
  "Kegalle", "Ratnapura", "Anuradhapura", "Polonnaruwa", "Kurunegala", 
  "Puttalam", "Badulla", "Monaragala"
];

interface SchoolRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (schoolData: any) => void;
  school: any | null;
}

function SchoolRegistrationModal({ isOpen, onClose, onSave, school }: SchoolRegistrationModalProps) {
  const [schoolName, setSchoolName] = useState('');
  const [district, setDistrict] = useState('Colombo');
  const [societyTheme, setSocietyTheme] = useState('');
  const [postLink, setPostLink] = useState('');
  const [schoolLogo, setSchoolLogo] = useState('');
  const [societyLogo, setSocietyLogo] = useState('');
  const [color1, setColor1] = useState('#D4AF37');
  const [color2, setColor2] = useState('#0A0A0A');
  const [color3, setColor3] = useState('#FFFFFF');
  const [instagram, setInstagram] = useState(0);
  const [facebook, setFacebook] = useState(0);
  const [whatsapp, setWhatsapp] = useState(0);
  const [linkedin, setLinkedin] = useState(0);
  
  const [uploadingSchool, setUploadingSchool] = useState(false);
  const [uploadingSociety, setUploadingSociety] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'analytics'>('details');

  useEffect(() => {
    if (school) {
      setSchoolName(school.schoolName || '');
      setDistrict(school.district || 'Colombo');
      setSocietyTheme(school.societyTheme || '');
      setPostLink(school.postLink || '');
      setSchoolLogo(school.schoolLogo || '');
      setSocietyLogo(school.societyLogo || '');
      
      const colors = school.themeColors || [];
      setColor1(colors[0] || '#D4AF37');
      setColor2(colors[1] || '#0A0A0A');
      setColor3(colors[2] || '#FFFFFF');
      
      setInstagram(school.instagram || 0);
      setFacebook(school.facebook || 0);
      setWhatsapp(school.whatsapp || 0);
      setLinkedin(school.linkedin || 0);
    } else {
      setSchoolName('');
      setDistrict('Colombo');
      setSocietyTheme('');
      setPostLink('');
      setSchoolLogo('');
      setSocietyLogo('');
      setColor1('#D4AF37');
      setColor2('#0A0A0A');
      setColor3('#FFFFFF');
      setInstagram(0);
      setFacebook(0);
      setWhatsapp(0);
      setLinkedin(0);
    }
  }, [school, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolName.trim()) {
      toast.error('School Name is required');
      return;
    }
    
    onSave({
      schoolName: schoolName.trim(),
      district,
      societyTheme: societyTheme.trim(),
      postLink: postLink.trim(),
      schoolLogo,
      societyLogo,
      themeColors: [color1, color2, color3],
      instagram,
      facebook,
      whatsapp,
      linkedin,
      lastUpdated: new Date().toISOString()
    });
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-black-card border border-border-gold w-full max-w-2xl rounded-sm shadow-2xl relative my-8">
        <div className="flex justify-between items-center border-b border-border-gold p-6">
          <h3 className="text-xl font-serif text-gold-primary">
            {school ? 'Edit School Leaderboard Card' : 'Register New School for Leaderboard'}
          </h3>
          <button type="button" onClick={onClose} className="text-text-muted hover:text-white">
            <X className="h-6 w-6" />
          </button>
        </div>
        
        {school && school.history && school.history.length > 0 && (
          <div className="flex border-b border-border-gold/30">
            <button
              type="button"
              className={`flex-1 py-3 text-sm font-bold uppercase tracking-wider ${activeTab === 'details' ? 'text-gold-primary border-b-2 border-gold-primary bg-gold-primary/5' : 'text-text-muted hover:text-white'}`}
              onClick={() => setActiveTab('details')}
            >
              Details & Edit
            </button>
            <button
              type="button"
              className={`flex-1 py-3 text-sm font-bold uppercase tracking-wider ${activeTab === 'analytics' ? 'text-gold-primary border-b-2 border-gold-primary bg-gold-primary/5' : 'text-text-muted hover:text-white'}`}
              onClick={() => setActiveTab('analytics')}
            >
              Historical Analytics
            </button>
          </div>
        )}
        
        {activeTab === 'analytics' && school?.history ? (
          <div className="p-6">
             <div className="h-80 w-full mb-4">
                <ResponsiveContainer width="100%" height="100%">
                   <RechartsBarChart
                      data={school.history.map((h: any) => ({
                         time: new Date(h.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
                         IG: h.instagram || 0,
                         FB: h.facebook || 0,
                         LI: h.linkedin || 0,
                         WA: h.whatsapp || 0,
                      }))}
                      margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                   >
                      <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                      <XAxis dataKey="time" stroke="#888" tick={{ fill: '#888', fontSize: 10 }} />
                      <YAxis stroke="#888" tick={{ fill: '#888', fontSize: 10 }} />
                      <Tooltip contentStyle={{ backgroundColor: '#0a0a0a', borderColor: '#d4af37' }} itemStyle={{ color: '#fff' }} />
                      <Legend />
                      <Bar dataKey="IG" stackId="a" fill="#c084fc" name="Instagram" />
                      <Bar dataKey="FB" stackId="a" fill="#60a5fa" name="Facebook" />
                      <Bar dataKey="LI" stackId="a" fill="#38bdf8" name="LinkedIn" />
                      <Bar dataKey="WA" stackId="a" fill="#4ade80" name="WhatsApp" />
                   </RechartsBarChart>
                </ResponsiveContainer>
             </div>
             <p className="text-xs text-text-muted text-center italic">
                Chart shows the progression of votes for {schoolName} over time.
             </p>
          </div>
        ) : (
        <form onSubmit={handleSubmit}>
          <div className="max-h-[70vh] overflow-y-auto p-6 space-y-6 scrollbar-thin">
            <div className="grid md:grid-cols-2 gap-6">
              <div className="flex flex-col">
                <label className="mb-2 text-sm text-text-secondary">School Name *</label>
                <input 
                  type="text" 
                  value={schoolName}
                  onChange={e => setSchoolName(e.target.value)}
                  required 
                  className="bg-black-surface border border-border-gold rounded-sm p-3 text-white focus:outline-none focus:border-gold-primary transition-colors text-sm"
                />
              </div>
              
              <div className="flex flex-col">
                <label className="mb-2 text-sm text-text-secondary">District *</label>
                <select 
                  value={district}
                  onChange={e => setDistrict(e.target.value)}
                  required 
                  className="bg-black-surface border border-border-gold rounded-sm p-3 text-white focus:outline-none focus:border-gold-primary transition-colors text-sm"
                >
                  {DISTRICTS.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              
              <div className="flex flex-col">
                <label className="mb-2 text-sm text-text-secondary">Science Union / Society Theme</label>
                <input 
                  type="text" 
                  value={societyTheme}
                  onChange={e => setSocietyTheme(e.target.value)}
                  placeholder="e.g. Science Society of Colombo"
                  className="bg-black-surface border border-border-gold rounded-sm p-3 text-white focus:outline-none focus:border-gold-primary transition-colors text-sm"
                />
              </div>
              
              <div className="flex flex-col">
                <label className="mb-2 text-sm text-text-secondary">Vote Post URL</label>
                <input 
                  type="url" 
                  value={postLink}
                  onChange={e => setPostLink(e.target.value)}
                  placeholder="https://facebook.com/..."
                  className="bg-black-surface border border-border-gold rounded-sm p-3 text-white focus:outline-none focus:border-gold-primary transition-colors text-sm"
                />
              </div>
            </div>
            
            <div className="grid md:grid-cols-2 gap-6 pt-4 border-t border-white/5">
              <div className="flex flex-col">
                <label className="mb-2 text-sm text-text-secondary">School Logo</label>
                {schoolLogo && (
                  <div className="mb-3 relative group w-20 h-20">
                    <img src={schoolLogo} alt="School Logo Preview" className="w-20 h-20 object-contain border border-border-gold rounded-sm bg-black-surface" />
                    <button type="button" onClick={() => setSchoolLogo('')} className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs hover:bg-red-600">×</button>
                  </div>
                )}
                <div className="flex gap-2">
                  <label className="flex items-center gap-2 px-3 py-2 bg-gold-primary/10 border border-gold-primary/30 text-gold-primary text-xs font-bold rounded-sm cursor-pointer hover:bg-gold-primary/20 transition-colors">
                    <UploadCloud className="h-4 w-4" />
                    {uploadingSchool ? 'Uploading...' : 'Upload Logo'}
                    <input 
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      disabled={uploadingSchool}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingSchool(true);
                        const res = await uploadToCloudinary(file, 'leaderboard');
                        if (res.success) {
                          setSchoolLogo(res.url);
                          toast.success('School logo uploaded successfully!');
                        } else {
                          toast.error(res.error || 'Upload failed');
                        }
                        setUploadingSchool(false);
                      }}
                    />
                  </label>
                  <input 
                    type="url" 
                    placeholder="or paste image URL..." 
                    value={schoolLogo}
                    onChange={e => setSchoolLogo(e.target.value)}
                    className="flex-1 bg-black-surface border border-border-gold rounded-sm px-3 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
              
              <div className="flex flex-col">
                <label className="mb-2 text-sm text-text-secondary">Society/Union Logo</label>
                {societyLogo && (
                  <div className="mb-3 relative group w-20 h-20">
                    <img src={societyLogo} alt="Society Logo Preview" className="w-20 h-20 object-contain border border-border-gold rounded-sm bg-black-surface" />
                    <button type="button" onClick={() => setSocietyLogo('')} className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs hover:bg-red-600">×</button>
                  </div>
                )}
                <div className="flex gap-2">
                  <label className="flex items-center gap-2 px-3 py-2 bg-gold-primary/10 border border-gold-primary/30 text-gold-primary text-xs font-bold rounded-sm cursor-pointer hover:bg-gold-primary/20 transition-colors">
                    <UploadCloud className="h-4 w-4" />
                    {uploadingSociety ? 'Uploading...' : 'Upload Logo'}
                    <input 
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      disabled={uploadingSociety}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingSociety(true);
                        const res = await uploadToCloudinary(file, 'leaderboard');
                        if (res.success) {
                          setSocietyLogo(res.url);
                          toast.success('Society logo uploaded successfully!');
                        } else {
                          toast.error(res.error || 'Upload failed');
                        }
                        setUploadingSociety(false);
                      }}
                    />
                  </label>
                  <input 
                    type="url" 
                    placeholder="or paste image URL..." 
                    value={societyLogo}
                    onChange={e => setSocietyLogo(e.target.value)}
                    className="flex-1 bg-black-surface border border-border-gold rounded-sm px-3 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
            </div>
            
            <div className="pt-4 border-t border-white/5">
              <label className="block text-sm text-text-secondary mb-3">Leaderboard Card Theme Colors (Up to 3)</label>
              <div className="flex flex-wrap gap-6 items-center">
                <div className="flex items-center gap-2 bg-black-surface border border-border-gold p-2 rounded-sm">
                  <input 
                    type="color" 
                    value={color1} 
                    onChange={e => setColor1(e.target.value)} 
                    className="w-8 h-8 cursor-pointer rounded-full border border-white/20 bg-transparent overflow-hidden" 
                  />
                  <span className="text-xs text-text-secondary uppercase">{color1}</span>
                </div>
                
                <div className="flex items-center gap-2 bg-black-surface border border-border-gold p-2 rounded-sm">
                  <input 
                    type="color" 
                    value={color2} 
                    onChange={e => setColor2(e.target.value)} 
                    className="w-8 h-8 cursor-pointer rounded-full border border-white/20 bg-transparent overflow-hidden" 
                  />
                  <span className="text-xs text-text-secondary uppercase">{color2}</span>
                </div>
                
                <div className="flex items-center gap-2 bg-black-surface border border-border-gold p-2 rounded-sm">
                  <input 
                    type="color" 
                    value={color3} 
                    onChange={e => setColor3(e.target.value)} 
                    className="w-8 h-8 cursor-pointer rounded-full border border-white/20 bg-transparent overflow-hidden" 
                  />
                  <span className="text-xs text-text-secondary uppercase">{color3}</span>
                </div>
              </div>
            </div>
            
            <div className="pt-4 border-t border-white/5 space-y-4">
              <label className="block text-sm text-text-secondary">Social Engagement Votes</label>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="flex flex-col">
                  <label className="text-xs text-text-muted mb-1 uppercase tracking-wider">Instagram</label>
                  <input 
                    type="number" 
                    value={instagram}
                    onChange={e => setInstagram(Math.max(0, parseInt(e.target.value) || 0))}
                    className="bg-black-surface border border-border-gold rounded-sm p-2 text-white focus:outline-none focus:border-gold-primary transition-colors text-center text-sm"
                  />
                </div>
                
                <div className="flex flex-col">
                  <label className="text-xs text-text-muted mb-1 uppercase tracking-wider">Facebook</label>
                  <input 
                    type="number" 
                    value={facebook}
                    onChange={e => setFacebook(Math.max(0, parseInt(e.target.value) || 0))}
                    className="bg-black-surface border border-border-gold rounded-sm p-2 text-white focus:outline-none focus:border-gold-primary transition-colors text-center text-sm"
                  />
                </div>
                
                <div className="flex flex-col">
                  <label className="text-xs text-text-muted mb-1 uppercase tracking-wider">WhatsApp</label>
                  <input 
                    type="number" 
                    value={whatsapp}
                    onChange={e => setWhatsapp(Math.max(0, parseInt(e.target.value) || 0))}
                    className="bg-black-surface border border-border-gold rounded-sm p-2 text-white focus:outline-none focus:border-gold-primary transition-colors text-center text-sm"
                  />
                </div>
                
                <div className="flex flex-col">
                  <label className="text-xs text-text-muted mb-1 uppercase tracking-wider">LinkedIn</label>
                  <input 
                    type="number" 
                    value={linkedin}
                    onChange={e => setLinkedin(Math.max(0, parseInt(e.target.value) || 0))}
                    className="bg-black-surface border border-border-gold rounded-sm p-2 text-white focus:outline-none focus:border-gold-primary transition-colors text-center text-sm"
                  />
                </div>
              </div>
            </div>
          </div>
          
          <div className="flex justify-end gap-3 border-t border-border-gold/30 p-6">
            <button 
              type="button" 
              onClick={onClose} 
              className="px-6 py-2 border border-border-gold text-white font-bold rounded-sm hover:bg-white/5 transition-colors"
            >
              Cancel
            </button>
            <button 
              type="submit" 
              className="flex items-center gap-2 bg-gold-primary text-black-primary px-6 py-2 font-bold rounded-sm hover:bg-gold-light transition-colors"
            >
              <Save className="h-4 w-4" /> Save School
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sortable Item for Custom Ordering
function SortableSchoolItem({ id, schoolName, index, onManualIndexChange }: { id: string; schoolName: string; index: number; onManualIndexChange: (id: string, newIndex: number) => void }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 100 : 'auto',
    opacity: isDragging ? 0.8 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 bg-black-surface border border-border-gold rounded-sm p-3 mb-2 shadow-sm ${isDragging ? 'shadow-lg ring-1 ring-gold-primary' : ''}`}
    >
      <div {...attributes} {...listeners} className="cursor-grab hover:text-gold-light active:cursor-grabbing px-2 py-1 flex items-center justify-center text-text-muted">
        <ArrowUpDown className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <h3 className="font-bold text-white truncate text-sm">{schoolName}</h3>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-[10px] text-text-muted uppercase font-bold">Pos:</span>
        <input
          type="number"
          min="1"
          value={index + 1}
          onChange={(e) => {
            const val = parseInt(e.target.value);
            if (!isNaN(val) && val > 0) {
              onManualIndexChange(id, val - 1);
            }
          }}
          onWheel={(e) => e.currentTarget.blur()}
          className="w-14 bg-black-primary border border-border-gold p-1 text-center text-sm font-mono text-gold-primary rounded-sm focus:outline-none focus:border-gold-primary"
        />
      </div>
    </div>
  );
}

function CustomOrderingModal({ isOpen, onClose, data, onSave, db: firestoreDb }: { isOpen: boolean, onClose: () => void, data: any[], onSave: (updatedData: any[]) => void, db: any }) {
  const [platform, setPlatform] = useState<'instagram' | 'facebook' | 'whatsapp' | 'linkedin'>('instagram');
  const [items, setItems] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (isOpen) {
      // Sort items based on existing order for the selected platform
      const sorted = [...data].sort((a, b) => {
        const orderA = a[`order_${platform}`] ?? 999;
        const orderB = b[`order_${platform}`] ?? 999;
        return orderA - orderB;
      });
      setItems(sorted);
      setSearchQuery(''); // Reset search on open/platform change
    }
  }, [isOpen, platform, data]);

  const displayedItems = useMemo(() => {
    if (!searchQuery) return items;
    const q = searchQuery.toLowerCase();
    return items.filter(i => (i.schoolName || '').toLowerCase().includes(q));
  }, [items, searchQuery]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setItems((items) => {
        const oldIndex = items.findIndex((i) => i.id === active.id);
        const newIndex = items.findIndex((i) => i.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const handleManualIndexChange = (id: string, newIndex: number) => {
    setItems((currentItems) => {
      const oldIndex = currentItems.findIndex((i) => i.id === id);
      if (oldIndex === -1) return currentItems;
      const targetIndex = Math.max(0, Math.min(newIndex, currentItems.length - 1));
      
      const newItems = arrayMove(currentItems, oldIndex, targetIndex);
      
      // Attempt to scroll the moved item into view so the user doesn't lose it
      setTimeout(() => {
        const el = document.getElementById(`ordering-item-${id}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 50);

      return newItems;
    });
  };

  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const updatedData = data.map(d => {
        const itemIndex = items.findIndex(i => i.id === d.id);
        return {
          ...d,
          [`order_${platform}`]: itemIndex === -1 ? 999 : itemIndex + 1
        };
      });

      // Write order fields directly to Firestore so they persist on refresh.
      // This is a lightweight write — only the order_* field changes, not votes.
      const writePromises = updatedData
        .filter(d => !d.id.toString().startsWith('new_'))
        .map(d =>
          setDoc(
            doc(firestoreDb, 'leaderboard', d.id),
            { [`order_${platform}`]: d[`order_${platform}`] },
            { merge: true }
          )
        );
      await Promise.all(writePromises);

      // Also update the _summary doc so the public leaderboard reflects the new order
      const summaryRef = doc(firestoreDb, 'leaderboard', '_summary');
      const summarySnap = await getDoc(summaryRef);
      if (summarySnap.exists()) {
        const summaryData = summarySnap.data();
        const updatedSummarySchools = (summaryData.schools || []).map((s: any) => {
          const match = updatedData.find(d => d.id === s.id);
          if (match) return { ...s, [`order_${platform}`]: match[`order_${platform}`] };
          return s;
        });
        await setDoc(
          summaryRef,
          { schools: updatedSummarySchools },
          { merge: true }
        );
      }

      onSave(updatedData);
      toast.success(`${platform.charAt(0).toUpperCase() + platform.slice(1)} order saved to database!`);
    } catch (err) {
      console.error('Failed to save ordering:', err);
      toast.error('Failed to save ordering. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-black-primary border border-border-gold w-full max-w-3xl max-h-[90vh] rounded-sm flex flex-col shadow-2xl">
        <div className="flex justify-between items-center p-4 border-b border-border-subtle bg-black-surface">
          <div>
            <h2 className="text-lg font-serif text-white font-bold">Custom Ordering</h2>
            <p className="text-xs text-text-muted mt-1">Set the exact order schools appear on social media platforms.</p>
          </div>
          <button onClick={onClose} className="p-2 text-text-muted hover:text-white transition-colors"><X className="h-5 w-5" /></button>
        </div>

        <div className="p-4 border-b border-border-subtle bg-black-elevated">
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
            <div className="flex gap-2">
              {['instagram', 'facebook', 'whatsapp', 'linkedin'].map(p => (
                <button
                  key={p}
                  onClick={() => setPlatform(p as any)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-sm border transition-colors ${platform === p ? 'bg-gold-primary text-black-primary border-gold-primary' : 'bg-black-surface text-text-muted border-border-gold hover:text-white'}`}
                >
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-48">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted pointer-events-none" />
                <input
                  type="text"
                  placeholder="Find school..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-black-primary border border-border-gold pl-7 pr-2 py-1.5 text-xs text-white placeholder-text-muted focus:outline-none focus:border-gold-primary rounded-sm"
                />
              </div>
              <button
                onClick={() => {
                  setItems([...items].sort((a, b) => String(a.schoolName || '').localeCompare(String(b.schoolName || ''))));
                }}
                className="px-2 py-1.5 text-xs font-bold bg-black-surface border border-border-gold text-text-secondary hover:text-white rounded-sm transition-colors"
                title="Sort All A-Z"
              >
                A-Z
              </button>
              <button
                onClick={() => {
                  setItems([...items].sort((a, b) => String(b.schoolName || '').localeCompare(String(a.schoolName || ''))));
                }}
                className="px-2 py-1.5 text-xs font-bold bg-black-surface border border-border-gold text-text-secondary hover:text-white rounded-sm transition-colors"
                title="Sort All Z-A"
              >
                Z-A
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={displayedItems.map(i => i.id)} strategy={verticalListSortingStrategy}>
              {displayedItems.map((item) => (
                <div key={item.id} id={`ordering-item-${item.id}`}>
                  <SortableSchoolItem
                    id={item.id}
                    schoolName={item.schoolName}
                    index={items.findIndex(i => i.id === item.id)} // Pass global index for the manual input!
                    onManualIndexChange={handleManualIndexChange}
                  />
                </div>
              ))}
            </SortableContext>
          </DndContext>
        </div>

        <div className="flex justify-between items-center p-4 border-t border-border-subtle bg-black-surface">
          <span className="text-xs text-text-muted">Order is saved directly to the database when you click below.</span>
          <div className="flex gap-3">
            <button onClick={onClose} disabled={isSaving} className="px-4 py-2 text-sm font-bold text-text-muted hover:text-white disabled:opacity-50">Cancel</button>
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center gap-2 px-6 py-2 text-sm font-bold bg-gold-primary text-black-primary rounded-sm hover:bg-gold-light disabled:opacity-60 disabled:cursor-not-allowed transition-all"
            >
              {isSaving ? (
                <><span className="animate-spin inline-block w-4 h-4 border-2 border-black-primary border-t-transparent rounded-full" /> Saving...</>
              ) : (
                <><Save className="h-4 w-4" /> Save Order to Database</>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Keyboard Shortcuts Hint — floating ? button
function KeyboardShortcutsHint() {
  const [open, setOpen] = useState(false);
  return (
    <div className="fixed bottom-6 right-6 z-50">
      <div className="relative">
        {open && (
          <div className="absolute bottom-10 right-0 bg-black-surface border border-border-gold p-3 rounded-sm text-xs whitespace-nowrap shadow-xl">
            <p className="text-text-muted uppercase tracking-wider mb-2 text-[10px]">Keyboard Shortcuts</p>
            <div className="flex items-center gap-3 text-white">
              <kbd className="bg-black-primary border border-border-gold px-2 py-0.5 rounded text-gold-primary font-mono">Ctrl+S</kbd>
              <span>Save &amp; Publish</span>
            </div>
          </div>
        )}
        <button
          onClick={() => setOpen(o => !o)}
          className="w-8 h-8 rounded-full bg-black-elevated border border-border-gold/30 text-text-muted hover:text-white text-xs flex items-center justify-center opacity-30 hover:opacity-100 transition-opacity shadow-lg"
          title="Keyboard shortcuts"
        >
          ?
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components for Admin
function LeaderboardManager({ onRequestPublish }: { onRequestPublish: (data: any[], doPublish: () => Promise<void>) => void }) {
  const { user } = useAuth();
  const [data, setData] = useState<any[]>([]);
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<'name-asc' | 'name-desc' | 'score-desc' | 'score-asc' | 'order-instagram' | 'order-facebook' | 'order-whatsapp' | 'order-linkedin'>('name-asc');

  const [editingSchool, setEditingSchool] = useState<any | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const [focusMode, setFocusMode] = useState<'all' | 'instagram' | 'facebook' | 'whatsapp' | 'linkedin'>('all');
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isOrderingModalOpen, setIsOrderingModalOpen] = useState(false);

  const DRAFT_KEY = 'aissa_admin_draft';

  // Ctrl+S keyboard shortcut → open confirm modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        setIsConfirmModalOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
   getDocs(collection(db, 'leaderboard'))
      .then(snap => {
        const fetchedData = snap.docs
          .filter(doc => doc.id !== '_summary') // exclude summary meta-doc
          .map(doc => ({ id: doc.id, ...doc.data() }));
        setData(fetchedData);
        setLoading(false);
      })
      .catch((err) => {
        console.error('LeaderboardManager fetch error:', err);
        toast.error('Failed to load leaderboard data. Check your connection and permissions.');
        setLoading(false);
      });
  }, []);

  const getScore = (item: any) =>
    (item.instagram || 0) + (item.facebook || 0) + (item.whatsapp || 0) + (item.linkedin || 0);

  const handleUpdate = (id: string, field: string, value: string | number | boolean) => {
    setData(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const displayedData = useMemo(() => {
    const q = searchQuery.toLowerCase();
    const filtered = q ? data.filter(s => String(s.schoolName || '').toLowerCase().includes(q)) : data;
    return [...filtered].sort((a, b) => {
      if (sortMode === 'name-asc')   return String(a.schoolName || '').localeCompare(String(b.schoolName || ''));
      if (sortMode === 'name-desc')  return String(b.schoolName || '').localeCompare(String(a.schoolName || ''));
      if (sortMode === 'score-desc') return getScore(b) - getScore(a);
      if (sortMode === 'score-asc')  return getScore(a) - getScore(b);
      
      if (sortMode === 'order-instagram') return (a.order_instagram || 999) - (b.order_instagram || 999);
      if (sortMode === 'order-facebook') return (a.order_facebook || 999) - (b.order_facebook || 999);
      if (sortMode === 'order-whatsapp') return (a.order_whatsapp || 999) - (b.order_whatsapp || 999);
      if (sortMode === 'order-linkedin') return (a.order_linkedin || 999) - (b.order_linkedin || 999);
      
      return 0;
    });
  }, [data, searchQuery, sortMode]);


  const syncToDB = async () => {
    try {
      // Step 1: delete removed schools from Firestore
      for (const delId of deletedIds) {
         await deleteDoc(doc(db, 'leaderboard', delId));
      }

      const now = new Date().toISOString();
      const nowMs = new Date(now).getTime();
      const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;

      // Step 2: upsert each school + build deltaBaseline
      const deltaBaseline: Record<string, { instagram: number; facebook: number; whatsapp: number; linkedin: number }> = {};
      const hasNewItems = data.some(item => item.id.toString().startsWith('new_'));

      for (const item of data) {
         const { id, ...rest } = item;
         if (id.toString().startsWith('new_')) {
            const newRef = doc(collection(db, 'leaderboard'));
            await setDoc(newRef, rest, { merge: true });
         } else {
            const historyEntry = {
              timestamp: now,
              instagram: item.instagram || 0,
              facebook:  item.facebook  || 0,
              whatsapp:  item.whatsapp  || 0,
              linkedin:  item.linkedin  || 0,
            };
            await setDoc(
              doc(db, 'leaderboard', id),
              { ...rest, lastUpdated: now, history: arrayUnion(historyEntry) },
              { merge: true }
            );
            // ── compute 4h baseline for this school ──
            const history: any[] = item.history || [];
            // Find the latest history entry that is at least 4h before now
            const baseline = history
              .filter((h: any) => (nowMs - new Date(h.timestamp).getTime()) >= FOUR_HOURS_MS)
              .sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
            deltaBaseline[id] = baseline
              ? { instagram: baseline.instagram || 0, facebook: baseline.facebook || 0, whatsapp: baseline.whatsapp || 0, linkedin: baseline.linkedin || 0 }
              : { instagram: 0, facebook: 0, whatsapp: 0, linkedin: 0 };
         }
      }

      // ── Step 3: Write _summary doc with deltaBaseline ────────────────────────
      const summarySchools = data
        .filter(item => !item.id.toString().startsWith('new_'))
        .map(({ history: _h, adminComments: _c, ...rest }) => ({
          ...rest,
          lastUpdated: rest.lastUpdated || now,
        }));
      await setDoc(
        doc(db, 'leaderboard', '_summary'),
        { schools: summarySchools, lastUpdated: now, deltaBaseline },
        { merge: false }
      );

      sessionStorage.removeItem('aissa_leaderboard');
      sessionStorage.removeItem('aissa_leaderboard_time');

      // ── Step 4: Immutable snapshot for rollback ─────────────────────────────
      const totalScore = summarySchools.reduce((sum: number, s: any) =>
        sum + (s.instagram || 0) + (s.facebook || 0) + (s.whatsapp || 0) + (s.linkedin || 0), 0
      );
      await addDoc(collection(db, 'leaderboardSnapshots'), {
        timestamp: now,
        publishedBy: user?.email || user?.uid || 'admin',
        schoolCount: summarySchools.length,
        totalScore,
        schools: summarySchools,
        note: '',
      });

      toast.success('Leaderboard synced successfully!');
      createAuditLog(user, 'Leaderboard Sync', `Updated ${data.length} entries`);

      if (hasNewItems) {
        const snap = await getDocsFromServer(query(collection(db, 'leaderboard')));
        const fetchedData = snap.docs
          .filter(d => d.id !== '_summary')
          .map(d => ({ id: d.id, ...d.data() }));
        setData(fetchedData);
      }

      setDeletedIds([]);
    } catch (err) {
      console.error(err);
      toast.error('Failed to sync. Check console.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const parsed = parseCSV(text);

      if (parsed.length === 0) {
        toast.error('CSV is empty or could not be parsed.');
        return;
      }

      // Validate required columns: must have at least schoolName OR id
      const firstRow = parsed[0];
      const hasName = Object.prototype.hasOwnProperty.call(firstRow, 'schoolName');
      const hasId   = Object.prototype.hasOwnProperty.call(firstRow, 'id');
      if (!hasName && !hasId) {
        toast.error('Invalid CSV: needs at least a "schoolName" or "id" column.');
        return;
      }

      // Smart upsert: match existing schools by id (primary) or schoolName (fallback)
      const updatedData = [...data];
      let updatedCount = 0;
      let addedCount = 0;

      for (let i = 0; i < parsed.length; i++) {
        const csvRow = parsed[i];

        // Build the defaults so every field is always present
        const defaults = {
          instagram: 0,
          facebook: 0,
          whatsapp: 0,
          linkedin: 0,
          societyTheme: '',
          schoolLogo: '',
          societyLogo: '',
          themeColors: ['#D4AF37', '#0A0A0A', '#FFFFFF'],
          postLink: '',
          lastUpdated: new Date().toISOString(),
        };

        // Only overwrite vote columns from CSV; ignore anything else (logos, links, etc.)
        // This makes the slim format (id/schoolName + votes only) work perfectly.
        const VOTE_COLS = ['instagram', 'facebook', 'whatsapp', 'linkedin'];
        const votePatch: any = {};
        for (const col of VOTE_COLS) {
          if (col in csvRow) {
            const parsed = parseInt(String(csvRow[col]).replace(/[^0-9]/g, ''), 10);
            votePatch[col] = isNaN(parsed) ? 0 : parsed;
          }
        }

        // Try matching by id first, then by schoolName
        let existingIndex = -1;
        if (csvRow.id && !String(csvRow.id).startsWith('new_')) {
          existingIndex = updatedData.findIndex(d => d.id === csvRow.id);
        }
        if (existingIndex === -1 && csvRow.schoolName) {
          existingIndex = updatedData.findIndex(
            d => String(d.schoolName || '').toLowerCase() === String(csvRow.schoolName).toLowerCase()
          );
        }

        if (existingIndex !== -1) {
          // UPDATE: merge only vote columns into the existing entry — preserve logos, links, etc.
          const existingId = updatedData[existingIndex].id;
          updatedData[existingIndex] = {
            ...updatedData[existingIndex],
            ...votePatch,
            id: existingId,
            lastUpdated: new Date().toISOString(),
          };
          updatedCount++;
        } else if (hasName && csvRow.schoolName) {
          // INSERT: brand new school — only when schoolName was in the CSV
          const newId = 'new_' + Date.now() + i;
          updatedData.push({ ...defaults, ...votePatch, schoolName: String(csvRow.schoolName), id: newId });
          addedCount++;
        }
      }

      setData(updatedData);

      const parts = [];
      if (updatedCount > 0) parts.push(`Updated ${updatedCount} existing school${updatedCount !== 1 ? 's' : ''}`);
      if (addedCount > 0) parts.push(`Added ${addedCount} new school${addedCount !== 1 ? 's' : ''}`);
      const summary = parts.length > 0 ? parts.join(', ') : 'No changes';
      toast.success(`CSV Imported — ${summary}. Click "Save & Publish" to commit.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleModalSave = (schoolData: any) => {
    if (editingIndex !== null) {
      const newData = [...data];
      newData[editingIndex] = {
        ...newData[editingIndex],
        ...schoolData
      };
      setData(newData);
      toast.success("School details updated in preview. Click 'Save & Publish' to save changes permanently.");
    } else {
      const schoolExists = data.some(item => String(item.schoolName || '').toLowerCase() === String(schoolData.schoolName || '').toLowerCase());
      if (schoolExists) {
        toast.error("A school with this name already exists in the preview list.");
        return;
      }
      const newId = 'new_' + Date.now();
      setData([...data, { id: newId, ...schoolData }]);
      toast.success("New school added to preview. Click 'Save & Publish' to save changes permanently.");
    }
    setIsModalOpen(false);
    setEditingSchool(null);
    setEditingIndex(null);
  };

  if (loading) return (
    <div className="space-y-4 animate-pulse">
       <div className="h-8 bg-white/5 rounded-sm w-1/4 mb-6"></div>
       {[1, 2, 3, 4, 5].map(i => (
          <div key={i} className="h-12 bg-white/5 rounded-sm w-full"></div>
       ))}
    </div>
  );

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-serif text-white">Manage Leaderboard</h2>
        <div className="flex gap-2">
          <label className="flex items-center gap-2 bg-black-surface border border-border-gold px-4 py-2 text-sm font-bold rounded-sm hover:bg-black-elevated cursor-pointer text-text-secondary" title="CSV format: id (or schoolName), instagram, facebook, whatsapp, linkedin">
            <FileUp className="h-4 w-4" /> Import CSV
            <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
          </label>
          {/* Template download — gives admin a pre-filled CSV with real school IDs & names */}
          <button
            onClick={() => {
              const rows = data.map(s => [
                s.id,
                s.schoolName,
                s.instagram ?? 0,
                s.facebook ?? 0,
                s.whatsapp ?? 0,
                s.linkedin ?? 0,
              ]);
              const lines = [
                'id,schoolName,instagram,facebook,whatsapp,linkedin',
                ...rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')),
              ].join('\n');
              const blob = new Blob([lines], { type: 'text/csv;charset=utf-8;' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = `aissa_votes_${new Date().toISOString().slice(0,10)}.csv`;
              a.click();
              URL.revokeObjectURL(a.href);
            }}
            className="flex items-center gap-2 bg-black-surface border border-border-gold px-4 py-2 text-sm font-bold rounded-sm hover:bg-black-elevated text-text-secondary"
            title="Download current votes as a slim CSV (id + schoolName + votes only)"
          >
            <Download className="h-4 w-4" /> Export Votes
          </button>
          {/* Save Draft button */}
          <button
            onClick={() => {
              localStorage.setItem(DRAFT_KEY, JSON.stringify({ data, timestamp: Date.now() }));
              toast.success('Draft saved locally');
            }}
            className="flex items-center gap-2 bg-black-surface border border-border-gold px-4 py-2 text-sm font-bold rounded-sm hover:bg-black-elevated text-amber-400 transition-colors"
          >
            Save Draft
          </button>
          <button
            onClick={() => onRequestPublish(data, syncToDB)}
            className="flex items-center gap-2 bg-gold-primary text-black-primary px-4 py-2 text-sm font-bold rounded-sm hover:bg-gold-light"
          >
            <Save className="h-4 w-4" /> Save &amp; Publish
          </button>
        </div>
      </div>

      {/* Draft restore banner */}
      {(() => {
        const draft = localStorage.getItem(DRAFT_KEY);
        if (!draft || data.length > 0) return null;
        try {
          const { data: draftData, timestamp } = JSON.parse(draft);
          return (
            <div className="mb-4 p-3 bg-amber-900/20 border border-amber-500/40 rounded-sm flex items-center justify-between">
              <span className="text-amber-400 text-sm">Draft from {new Date(timestamp).toLocaleString()} available.</span>
              <div className="flex gap-2">
                <button onClick={() => { setData(draftData); localStorage.removeItem(DRAFT_KEY); }} className="text-xs font-bold text-amber-400 hover:text-amber-300 px-2 py-1 border border-amber-500/40 rounded-sm">Restore</button>
                <button onClick={() => localStorage.removeItem(DRAFT_KEY)} className="text-xs text-text-muted hover:text-white">Discard</button>
              </div>
            </div>
          );
        } catch { return null; }
      })()}

      {/* Search + Sort toolbar */}
      <div className="flex flex-col lg:flex-row gap-3 mb-4 p-3 bg-black-surface border border-border-gold rounded-sm sticky top-0 z-30 shadow-[0_4px_20px_rgba(0,0,0,0.8)]">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
          <input
            type="text"
            placeholder="Search schools..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-black-primary border border-border-gold pl-9 pr-3 py-2 text-sm text-white placeholder-text-muted focus:outline-none focus:border-gold-primary transition-colors"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 hide-scrollbar">
          <div className="flex items-center gap-1 border-r border-border-gold/30 pr-2">
            <span className="text-[10px] uppercase text-text-muted mr-1 font-bold">Focus:</span>
            <select
              value={focusMode}
              onChange={(e) => setFocusMode(e.target.value as any)}
              className="bg-black-primary border border-border-gold text-xs text-white py-1.5 px-2 rounded-sm focus:outline-none focus:border-gold-primary"
            >
              <option value="all">Show All</option>
              <option value="instagram">Instagram Only</option>
              <option value="facebook">Facebook Only</option>
              <option value="whatsapp">WhatsApp Only</option>
              <option value="linkedin">LinkedIn Only</option>
            </select>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] uppercase text-text-muted mx-1 font-bold">Sort:</span>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as any)}
              className="bg-black-primary border border-border-gold text-xs text-white py-1.5 px-2 rounded-sm focus:outline-none focus:border-gold-primary"
            >
              <option value="name-asc">A → Z</option>
              <option value="name-desc">Z → A</option>
              <option value="score-desc">↓ Score (High-Low)</option>
              <option value="score-asc">↑ Score (Low-High)</option>
              <option value="order-instagram">Instagram Order</option>
              <option value="order-facebook">Facebook Order</option>
              <option value="order-whatsapp">WhatsApp Order</option>
              <option value="order-linkedin">LinkedIn Order</option>
            </select>
          </div>
        </div>
        <span className="text-xs text-text-muted self-center whitespace-nowrap">
          {displayedData.length}/{data.length} schools
        </span>
      </div>

      {/* Desktop Table View */}
      <div className="hidden lg:block overflow-x-auto overflow-y-auto max-h-[65vh] border border-border-gold rounded-sm">
        <table className="w-full text-left text-sm text-text-secondary whitespace-nowrap border-collapse">
          <thead className="text-xs uppercase bg-black-surface text-text-muted sticky top-0 z-20 shadow-[0_1px_0_#d4af37]">
            <tr>
               <th className="px-4 py-3 sticky left-0 z-30 bg-black-surface shadow-[1px_0_0_#d4af37]">School Name</th>
               <th className="px-4 py-3">District</th>
               <th className="px-4 py-3">Theme/Society</th>
               {(focusMode === 'all' || focusMode === 'instagram') && <th className="px-4 py-3">Insta</th>}
               {(focusMode === 'all' || focusMode === 'facebook') && <th className="px-4 py-3">FB</th>}
               {(focusMode === 'all' || focusMode === 'whatsapp') && <th className="px-4 py-3">WA</th>}
               {(focusMode === 'all' || focusMode === 'linkedin') && <th className="px-4 py-3">LI</th>}
               <th className="px-4 py-3 text-gold-primary">Score</th>
               <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {displayedData.map((item) => (
              <tr key={item.id} className="border-b border-border-subtle hover:bg-black-surface group">
                 <td className="px-4 py-3 font-medium text-white sticky left-0 z-10 bg-black-primary group-hover:bg-black-surface shadow-[1px_0_0_#333] transition-colors">{item.schoolName}</td>
                 <td className="px-4 py-3">{item.district}</td>
                 <td className="px-4 py-3">
                   <input type="text" value={item.societyTheme || ''} onChange={(e) => handleUpdate(item.id, 'societyTheme', e.target.value)} className="bg-black-primary border border-border-gold p-1 text-xs text-white" />
                 </td>
                {(focusMode === 'all' || focusMode === 'instagram') && (
                  <td className="px-4 py-2">
                    <input type="number" onWheel={(e) => e.currentTarget.blur()} value={item.instagram || 0} onChange={(e) => handleUpdate(item.id, 'instagram', parseInt(e.target.value) || 0)} disabled={!!item.locked} className={`w-20 bg-black-primary border border-border-gold p-1 text-center ${item.locked ? 'opacity-60 cursor-not-allowed' : ''}`} />
                  </td>
                )}
                {(focusMode === 'all' || focusMode === 'facebook') && (
                  <td className="px-4 py-2">
                    <input type="number" onWheel={(e) => e.currentTarget.blur()} value={item.facebook || 0} onChange={(e) => handleUpdate(item.id, 'facebook', parseInt(e.target.value) || 0)} disabled={!!item.locked} className={`w-20 bg-black-primary border border-border-gold p-1 text-center ${item.locked ? 'opacity-60 cursor-not-allowed' : ''}`} />
                  </td>
                )}
                {(focusMode === 'all' || focusMode === 'whatsapp') && (
                  <td className="px-4 py-2">
                    <input type="number" onWheel={(e) => e.currentTarget.blur()} value={item.whatsapp || 0} onChange={(e) => handleUpdate(item.id, 'whatsapp', parseInt(e.target.value) || 0)} disabled={!!item.locked} className={`w-20 bg-black-primary border border-border-gold p-1 text-center ${item.locked ? 'opacity-60 cursor-not-allowed' : ''}`} />
                  </td>
                )}
                {(focusMode === 'all' || focusMode === 'linkedin') && (
                  <td className="px-4 py-2">
                    <input type="number" onWheel={(e) => e.currentTarget.blur()} value={item.linkedin || 0} onChange={(e) => handleUpdate(item.id, 'linkedin', parseInt(e.target.value) || 0)} disabled={!!item.locked} className={`w-20 bg-black-primary border border-border-gold p-1 text-center ${item.locked ? 'opacity-60 cursor-not-allowed' : ''}`} />
                  </td>
                )}
                <td className="px-4 py-3 font-mono font-bold text-gold-primary">
                  {getScore(item).toLocaleString()}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Lock
                      className={`h-4 w-4 cursor-pointer transition-colors ${item.locked ? 'text-gold-primary' : 'text-text-muted hover:text-white'}`}
                      onClick={() => handleUpdate(item.id, 'locked', !item.locked)}
                      title={item.locked ? 'Unlock school' : 'Lock school (prevents editing)'}
                    />
                    <Edit
                      className="h-4 w-4 text-gold-primary cursor-pointer hover:text-gold-light transition-colors"
                      onClick={() => {
                        const origIdx = data.findIndex(d => d.id === item.id);
                        setEditingSchool(item);
                        setEditingIndex(origIdx);
                        setIsModalOpen(true);
                      }}
                      title="Edit Details"
                    />
                    <Trash2
                      className="h-4 w-4 text-red-400 cursor-pointer hover:text-red-300 transition-colors"
                      onClick={() => {
                        if (window.confirm(`Delete ${item.schoolName} from the leaderboard preview?`)) {
                          if (!item.id.toString().startsWith('new_')) {
                            setDeletedIds(prev => [...prev, item.id]);
                          }
                          setData(prev => prev.filter(d => d.id !== item.id));
                        }
                      }}
                      title="Delete"
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="lg:hidden space-y-4">
        {displayedData.map((item) => (
          <div key={item.id} className="bg-black-surface border border-border-gold rounded-sm p-4 relative">
            <div className="flex justify-between items-start gap-2 mb-3">
              <div>
                <h3 className="font-bold text-white leading-tight">{item.schoolName}</h3>
                <span className="text-xs text-text-muted">{item.district}</span>
              </div>
              <div className="text-right flex-shrink-0">
                <span className="block text-[10px] text-text-muted uppercase mb-0.5">Total Score</span>
                <span className="font-mono font-bold text-gold-primary text-lg leading-none">{getScore(item).toLocaleString()}</span>
              </div>
            </div>
            
            <div className="mb-3">
              <label className="text-[10px] text-text-muted uppercase mb-1 block">Theme / Society</label>
              <input type="text" value={item.societyTheme || ''} onChange={(e) => handleUpdate(item.id, 'societyTheme', e.target.value)} className="w-full bg-black-primary border border-border-gold p-2 text-xs text-white rounded-sm" />
            </div>

            <div className={`grid gap-2 mb-3 ${
              focusMode === 'all' ? 'grid-cols-4' : 'grid-cols-1'
            }`}>
              {(focusMode === 'all' || focusMode === 'instagram') && (
                <div>
                  <label className="text-[10px] text-text-muted uppercase mb-1 block text-center">Insta</label>
                  <input type="number" onWheel={(e) => e.currentTarget.blur()} value={item.instagram || 0} onChange={(e) => handleUpdate(item.id, 'instagram', parseInt(e.target.value) || 0)} disabled={!!item.locked} className={`w-full bg-black-primary border border-border-gold p-1.5 text-xs text-center rounded-sm text-white ${item.locked ? 'opacity-60 cursor-not-allowed' : ''}`} />
                </div>
              )}
              {(focusMode === 'all' || focusMode === 'facebook') && (
                <div>
                  <label className="text-[10px] text-text-muted uppercase mb-1 block text-center">FB</label>
                  <input type="number" onWheel={(e) => e.currentTarget.blur()} value={item.facebook || 0} onChange={(e) => handleUpdate(item.id, 'facebook', parseInt(e.target.value) || 0)} disabled={!!item.locked} className={`w-full bg-black-primary border border-border-gold p-1.5 text-xs text-center rounded-sm text-white ${item.locked ? 'opacity-60 cursor-not-allowed' : ''}`} />
                </div>
              )}
              {(focusMode === 'all' || focusMode === 'whatsapp') && (
                <div>
                  <label className="text-[10px] text-text-muted uppercase mb-1 block text-center">WA</label>
                  <input type="number" onWheel={(e) => e.currentTarget.blur()} value={item.whatsapp || 0} onChange={(e) => handleUpdate(item.id, 'whatsapp', parseInt(e.target.value) || 0)} disabled={!!item.locked} className={`w-full bg-black-primary border border-border-gold p-1.5 text-xs text-center rounded-sm text-white ${item.locked ? 'opacity-60 cursor-not-allowed' : ''}`} />
                </div>
              )}
              {(focusMode === 'all' || focusMode === 'linkedin') && (
                <div>
                  <label className="text-[10px] text-text-muted uppercase mb-1 block text-center">LI</label>
                  <input type="number" onWheel={(e) => e.currentTarget.blur()} value={item.linkedin || 0} onChange={(e) => handleUpdate(item.id, 'linkedin', parseInt(e.target.value) || 0)} disabled={!!item.locked} className={`w-full bg-black-primary border border-border-gold p-1.5 text-xs text-center rounded-sm text-white ${item.locked ? 'opacity-60 cursor-not-allowed' : ''}`} />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-4 mt-3 pt-3 border-t border-border-subtle">
              <button
                onClick={() => handleUpdate(item.id, 'locked', !item.locked)}
                className={`flex items-center gap-1.5 text-xs font-bold ${item.locked ? 'text-gold-primary' : 'text-text-muted hover:text-white'}`}
                title={item.locked ? 'Unlock school' : 'Lock school'}
              >
                <Lock className="h-3.5 w-3.5" /> {item.locked ? 'Locked' : 'Lock'}
              </button>
              <button 
                onClick={() => {
                  const origIdx = data.findIndex(d => d.id === item.id);
                  setEditingSchool(item);
                  setEditingIndex(origIdx);
                  setIsModalOpen(true);
                }}
                className="flex items-center gap-1.5 text-xs font-bold text-gold-primary hover:text-gold-light"
              >
                <Edit className="h-3.5 w-3.5" /> Edit
              </button>
              <button 
                onClick={() => {
                  if (window.confirm(`Delete ${item.schoolName}?`)) {
                    if (!item.id.toString().startsWith('new_')) {
                      setDeletedIds(prev => [...prev, item.id]);
                    }
                    setData(prev => prev.filter(d => d.id !== item.id));
                  }
                }}
                className="flex items-center gap-1.5 text-xs font-bold text-red-400 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      {displayedData.length === 0 && (
        <div className="py-8 mt-4 text-center text-text-muted bg-black-surface border border-border-gold border-dashed rounded-sm">
          {searchQuery ? `No schools match "${searchQuery}"` : 'No schools added yet.'}
        </div>
      )}
      
      <div className="flex justify-between items-center mt-4">
        <button
          onClick={() => {
            setEditingSchool(null);
            setEditingIndex(null);
            setIsModalOpen(true);
          }}
          className="flex items-center gap-1.5 text-gold-primary text-sm hover:underline font-bold"
        >
          <Plus className="h-4 w-4" /> Add New School Card
        </button>

        <button
          onClick={() => setIsOrderingModalOpen(true)}
          className="flex items-center gap-2 bg-black-surface border border-border-gold px-4 py-2 text-sm font-bold rounded-sm hover:bg-black-elevated text-white transition-colors"
        >
          <ArrowUpDown className="h-4 w-4 text-gold-primary" /> Custom Social Media Ordering
        </button>
      </div>

      <SchoolRegistrationModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingSchool(null);
          setEditingIndex(null);
        }}
        onSave={handleModalSave}
        school={editingSchool}
      />

      <CustomOrderingModal
        isOpen={isOrderingModalOpen}
        onClose={() => setIsOrderingModalOpen(false)}
        data={data}
        db={db}
        onSave={(updatedData) => {
          setData(updatedData);
          setIsOrderingModalOpen(false);
        }}
      />

      {/* Confirm modal is now gated through ScoreAnalysis — kept here as fallback but not directly triggered */}

      <SnapshotHistory currentData={data} onRestore={(schools) => { setData(schools); }} user={user} />
      <KeyboardShortcutsHint />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SnapshotHistory — view + restore past Save & Publish snapshots
// ─────────────────────────────────────────────────────────────────────────────
function SnapshotHistory({ currentData, onRestore, user }: { currentData: any[]; onRestore: (schools: any[]) => void; user: any }) {
  const [open, setOpen] = useState(false);
  const [snapshots, setSnapshots] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [preview, setPreview] = useState<any | null>(null);

  const formatSLT = (iso: string) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('en-LK', {
      timeZone: 'Asia/Colombo', year: 'numeric', month: 'short',
      day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
    });
  };

  const loadSnapshots = async () => {
    if (snapshots.length > 0) return; // already loaded
    setLoading(true);
    try {
      const snap = await getDocs(query(
        collection(db, 'leaderboardSnapshots'),
        orderBy('timestamp', 'desc'),
        limit(15)
      ));
      setSnapshots(snap.docs.map(d => ({ snapId: d.id, ...d.data() })));
    } catch (e) {
      console.error(e);
      toast.error('Failed to load snapshot history.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) loadSnapshots();
  };

  const handleRestore = async (snap: any) => {
    const confirmMsg = `Restore to snapshot from ${formatSLT(snap.timestamp)}?\n\nThis will overwrite the current leaderboard for all ${snap.schoolCount} schools. The current data will be saved as a new snapshot first.`;
    if (!window.confirm(confirmMsg)) return;

    setRestoring(snap.snapId);
    try {
      const now = new Date().toISOString();

      // 1. Save current state as a snapshot before overwriting
      const currentScore = currentData.reduce(
        (s: number, x: any) => s + (x.instagram || 0) + (x.facebook || 0) + (x.whatsapp || 0) + (x.linkedin || 0), 0
      );
      const safeCurrentData = currentData.map(({ history: _h, ...rest }) => rest);
      await addDoc(collection(db, 'leaderboardSnapshots'), {
        timestamp: now,
        publishedBy: user?.email || 'admin',
        schoolCount: safeCurrentData.length,
        totalScore: currentScore,
        schools: safeCurrentData,
        note: 'Auto-saved before restore',
      });

      // 2. Restore each school doc from the snapshot
      for (const school of snap.schools) {
        const { id, ...rest } = school;
        if (!id || id === '_summary') continue;
        const historyEntry = {
          timestamp: now,
          instagram: school.instagram || 0,
          facebook: school.facebook  || 0,
          whatsapp: school.whatsapp  || 0,
          linkedin: school.linkedin  || 0,
        };
        await setDoc(
          doc(db, 'leaderboard', id),
          { ...rest, lastUpdated: now, history: arrayUnion(historyEntry) },
          { merge: true }
        );
      }

      // 3. Rewrite _summary with restored data
      await setDoc(
        doc(db, 'leaderboard', '_summary'),
        { schools: snap.schools, lastUpdated: now },
        { merge: false }
      );

      // 4. Write a restore snapshot record
      const restoredScore = snap.schools.reduce(
        (s: number, x: any) => s + (x.instagram || 0) + (x.facebook || 0) + (x.whatsapp || 0) + (x.linkedin || 0), 0
      );
      await addDoc(collection(db, 'leaderboardSnapshots'), {
        timestamp: now,
        publishedBy: user?.email || 'admin',
        schoolCount: snap.schools.length,
        totalScore: restoredScore,
        schools: snap.schools,
        note: `Restored from ${formatSLT(snap.timestamp)}`,
      });

      // 5. Update local admin state
      onRestore(snap.schools.map((s: any) => ({ ...s })));
      sessionStorage.removeItem('aissa_leaderboard');
      sessionStorage.removeItem('aissa_leaderboard_time');

      toast.success(`Restored to ${formatSLT(snap.timestamp)}`);
      // Refresh snapshot list
      setSnapshots([]);
      loadSnapshots();
    } catch (e) {
      console.error(e);
      toast.error('Restore failed. Check console.');
    } finally {
      setRestoring(null);
    }
  };

  return (
    <div className="mt-8 border border-border-gold rounded-sm overflow-hidden">
      <button
        onClick={handleToggle}
        className="w-full flex items-center justify-between px-4 py-3 bg-black-surface hover:bg-black-elevated transition-colors text-sm font-bold text-text-secondary"
      >
        <span className="flex items-center gap-2">
          <span className="text-base">📸</span> Publish History &amp; Rollback
          <span className="text-xs text-text-muted font-normal">(last 15 publishes)</span>
        </span>
        <span className="text-text-muted text-lg">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="p-4 bg-black-primary">
          {loading && <p className="text-text-muted text-sm py-4 text-center">Loading snapshots…</p>}
          {!loading && snapshots.length === 0 && (
            <p className="text-text-muted text-sm py-4 text-center">No snapshots yet. Snapshots are created on every "Save &amp; Publish".</p>
          )}
          {!loading && snapshots.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-text-secondary whitespace-nowrap">
                <thead className="text-xs uppercase text-text-muted border-b border-border-gold">
                  <tr>
                    <th className="px-3 py-2 text-left">Published</th>
                    <th className="px-3 py-2 text-left">By</th>
                    <th className="px-3 py-2 text-right">Schools</th>
                    <th className="px-3 py-2 text-right">Total Engagement</th>
                    <th className="px-3 py-2 text-left">Note</th>
                    <th className="px-3 py-2 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshots.map((snap, idx) => (
                    <tr key={snap.snapId} className={`border-b border-border-gold/20 ${idx === 0 ? 'bg-gold-primary/5' : ''}`}>
                      <td className="px-3 py-2 text-white">
                        {idx === 0 && <span className="text-[9px] font-bold text-gold-primary uppercase tracking-wider mr-1">Latest</span>}
                        {formatSLT(snap.timestamp)}
                      </td>
                      <td className="px-3 py-2 text-text-muted max-w-[140px] truncate">{snap.publishedBy}</td>
                      <td className="px-3 py-2 text-right">{snap.schoolCount}</td>
                      <td className="px-3 py-2 text-right font-mono">{(snap.totalScore || 0).toLocaleString()}</td>
                      <td className="px-3 py-2 text-text-muted italic text-xs max-w-[160px] truncate">{snap.note || '—'}</td>
                      <td className="px-3 py-2 text-center">
                        <div className="flex items-center gap-2 justify-center">
                          <button
                            onClick={() => setPreview(snap)}
                            className="px-2 py-1 text-xs border border-border-gold text-text-secondary hover:text-white hover:border-white rounded-sm transition-colors"
                          >
                            Preview
                          </button>
                          {idx > 0 && (
                            <button
                              onClick={() => handleRestore(snap)}
                              disabled={restoring === snap.snapId}
                              className="px-2 py-1 text-xs border border-amber-500/60 text-amber-400 hover:bg-amber-500/10 rounded-sm transition-colors disabled:opacity-50"
                            >
                              {restoring === snap.snapId ? 'Restoring…' : 'Restore'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Preview Modal */}
      {preview && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={() => setPreview(null)}>
          <div className="bg-black-card border border-border-gold rounded-sm max-w-2xl w-full max-h-[80vh] overflow-y-auto p-6" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="text-white font-bold text-lg">Snapshot Preview</h3>
                <p className="text-text-muted text-xs">{formatSLT(preview.timestamp)} · {preview.publishedBy}</p>
                {preview.note && <p className="text-amber-400 text-xs italic mt-0.5">{preview.note}</p>}
              </div>
              <button onClick={() => setPreview(null)} className="text-text-muted hover:text-white text-2xl leading-none">×</button>
            </div>
            <table className="w-full text-sm text-text-secondary">
              <thead className="text-xs uppercase text-text-muted border-b border-border-gold">
                <tr>
                  <th className="pb-2 text-left">#</th>
                  <th className="pb-2 text-left">School</th>
                  <th className="pb-2 text-right">IG</th>
                  <th className="pb-2 text-right">FB</th>
                  <th className="pb-2 text-right">WA</th>
                  <th className="pb-2 text-right">LI</th>
                  <th className="pb-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {[...(preview.schools || [])]
                  .sort((a: any, b: any) =>
                    ((b.instagram||0)+(b.facebook||0)+(b.whatsapp||0)+(b.linkedin||0)) -
                    ((a.instagram||0)+(a.facebook||0)+(a.whatsapp||0)+(a.linkedin||0))
                  )
                  .map((s: any, i: number) => {
                    const total = (s.instagram||0)+(s.facebook||0)+(s.whatsapp||0)+(s.linkedin||0);
                    return (
                      <tr key={s.id || i} className="border-b border-border-gold/10 hover:bg-white/5">
                        <td className="py-1.5 px-1 text-text-muted text-xs">{i+1}</td>
                        <td className="py-1.5 px-1 text-white font-medium">{s.schoolName}</td>
                        <td className="py-1.5 px-1 text-right text-pink-400">{(s.instagram||0).toLocaleString()}</td>
                        <td className="py-1.5 px-1 text-right text-blue-400">{(s.facebook||0).toLocaleString()}</td>
                        <td className="py-1.5 px-1 text-right text-green-400">{(s.whatsapp||0).toLocaleString()}</td>
                        <td className="py-1.5 px-1 text-right text-sky-400">{(s.linkedin||0).toLocaleString()}</td>
                        <td className="py-1.5 px-1 text-right text-gold-primary font-bold">{total.toLocaleString()}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function NominationsViewer({ setTab }: { setTab?: (t: string) => void }) {
  const { user } = useAuth();
  const [data, setData] = useState<any[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  
  useEffect(() => {
    getDocs(collection(db, 'nominations'))
      .then(snap => {
        setData(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      })
      .catch(console.error);
  }, []);

  const handleStatusChange = async (nomId: string, newStatus: string) => {
    try {
      await updateDoc(doc(db, 'nominations', nomId), { status: newStatus });
      setData(data.map(d => d.id === nomId ? { ...d, status: newStatus } : d));
      toast.success(`Nomination ${newStatus}`);
      createAuditLog(user, 'Nomination Status Update', `${nomId} set to ${newStatus}`);
    } catch (err) {
      console.error(err);
      toast.error('Failed to update status.');
    }
  };

  const handleRegisterToLeaderboard = async (item: any) => {
    if (!window.confirm(`Are you sure you want to register ${item.schoolName} directly to the leaderboard?`)) {
      return;
    }
    const loadingToast = toast.loading(`Registering ${item.schoolName} to leaderboard...`);
    try {
      const q = query(collection(db, 'leaderboard'), where('schoolName', '==', item.schoolName));
      const querySnap = await getDocs(q);
      if (!querySnap.empty) {
        toast.error(`${item.schoolName} is already registered on the leaderboard!`, { id: loadingToast });
        return;
      }
      
      const newSchool = {
        schoolName: item.schoolName,
        district: item.district || '',
        societyTheme: item.scienceUnionName || '',
        postLink: '',
        schoolLogo: item.schoolLogo || '',
        societyLogo: item.societyLogo || '',
        themeColors: [item.color1 || '#D4AF37', item.color2 || '#0A0A0A', item.color3 || '#FFFFFF'],
        instagram: 0,
        facebook: 0,
        whatsapp: 0,
        linkedin: 0,
        lastUpdated: new Date().toISOString()
      };
      
      await addDoc(collection(db, 'leaderboard'), newSchool);
      
      sessionStorage.removeItem('aissa_leaderboard');
      sessionStorage.removeItem('aissa_leaderboard_time');
      
      toast.success(`${item.schoolName} registered successfully!`, { id: loadingToast });
      createAuditLog(user, 'Leaderboard Auto-Register', `Registered ${item.schoolName} from nomination`);
      
      if (setTab) {
        setTab('leaderboard');
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to register school. Check console.', { id: loadingToast });
    }
  };

  const exportCSV = () => {
    const headers = ['Award Category', 'Type', 'Nominee/School', 'Email', 'District', 'Phone', 'Status', 'Submitted At', 'Justification', 'Evidence Links'];
    const rows = data.map(item => [
      item.awardCategory || '', item.type || '', item.nomineeName || item.schoolName || '',
      item.email || '', item.district || '', item.phone || '', item.status || 'pending',
      item.submittedAt || '', item.details?.justification || '', item.details?.evidenceLinks || ''
    ]);
    const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `aissa_nominations_${new Date().toISOString().slice(0,10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  const filteredData = (statusFilter === 'all' ? data : data.filter(d => (d.status || 'pending') === statusFilter))
    .filter(d => (d.nomineeName || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
                 (d.schoolName || '').toLowerCase().includes(searchTerm.toLowerCase()));

  return (
    <div>
      <div className="flex flex-wrap justify-between items-center mb-6 gap-4">
        <h2 className="text-xl font-serif text-white">Submitted Nominations ({data.length})</h2>
        <div className="flex flex-wrap items-center gap-4">
          <input 
            type="text" 
            placeholder="Search by school or nominee..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="bg-black border border-border-gold text-white px-3 py-1 rounded-sm text-sm focus:outline-none focus:border-gold-primary min-w-[200px]"
          />
          <div className="flex gap-2">
          {['all', 'pending', 'approved', 'rejected'].map(s => (
            <button key={s} onClick={() => setStatusFilter(s)} className={`px-3 py-1 text-xs font-bold uppercase rounded-sm border ${statusFilter === s ? 'bg-gold-primary text-black-primary border-gold-primary' : 'border-border-gold text-text-muted hover:text-white'}`}>{s}</button>
          ))}
          <button onClick={exportCSV} className="flex items-center gap-1 px-3 py-1 text-xs font-bold uppercase rounded-sm border border-border-gold text-text-muted hover:text-gold-primary hover:border-gold-primary">
            <Download className="h-3 w-3" /> CSV
          </button>
          {profile?.role === 'superadmin' && (
            <button 
              onClick={async () => {
                if(!window.confirm('Are you sure you want to approve ALL pending nominations?')) return;
                const pending = data.filter(d => (d.status || 'pending') === 'pending');
                if(pending.length === 0) { toast.error('No pending nominations found.'); return; }
                const toastId = toast.loading(`Approving ${pending.length} nominations...`);
                try {
                  const b = writeBatch(db);
                  pending.forEach(d => {
                    b.update(doc(db, 'nominations', d.id), { status: 'approved' });
                  });
                  await b.commit();
                  setData(data.map(d => (d.status || 'pending') === 'pending' ? { ...d, status: 'approved' } : d));
                  toast.success(`Successfully approved ${pending.length} nominations!`, { id: toastId });
                  createAuditLog(user, 'Bulk Approve', `Approved ${pending.length} nominations`);
                } catch(err) {
                  console.error(err);
                  toast.error('Failed to bulk approve', { id: toastId });
                }
              }}
              className="flex items-center gap-1 px-3 py-1 text-xs font-bold uppercase rounded-sm bg-green-600 text-white hover:bg-green-500 transition-colors"
            >
              <CheckCircle className="h-3 w-3" /> Approve All
            </button>
          )}
        </div>
        </div>
      </div>

      {filteredData.length === 0 ? (
        <div className="text-center py-10 text-text-muted">No nominations found for this filter.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-text-secondary whitespace-nowrap">
            <thead className="text-xs uppercase bg-black-surface text-text-muted border-b border-border-gold">
              <tr>
                <th className="px-4 py-3">Cat</th>
                <th className="px-4 py-3">Nominee/School</th>
                <th className="px-4 py-3">Submitted By</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.map((item, idx) => (
                <React.Fragment key={item.id || idx}>
                  <tr 
                    onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
                    className="border-b border-border-subtle hover:bg-black-surface cursor-pointer"
                  >
                    <td className="px-4 py-3 uppercase text-xs font-bold text-gold-primary">{item.awardCategory || item.type}</td>
                    <td className="px-4 py-3 text-white truncate max-w-[200px]">{item.nomineeName || item.schoolName}</td>
                    <td className="px-4 py-3">{item.nominatorName || item.presidentName}</td>
                    <td className="px-4 py-3">{item.submittedAt ? new Date(item.submittedAt).toLocaleDateString() : 'N/A'}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${(item.status || 'pending') === 'approved' ? 'bg-green-500/20 text-green-400' : (item.status || 'pending') === 'rejected' ? 'bg-red-500/20 text-red-400' : 'bg-gold-primary/20 text-gold-primary'}`}>
                        {item.status || 'pending'}
                      </span>
                    </td>
                    <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                      <div className="flex gap-1">
                        <button onClick={() => handleStatusChange(item.id, 'approved')} title="Approve" className="text-green-400 hover:text-green-300"><CheckCircle className="h-4 w-4" /></button>
                        <button onClick={() => handleStatusChange(item.id, 'rejected')} title="Reject" className="text-red-400 hover:text-red-300"><XCircle className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                  {expandedId === item.id && (
                    <tr className="bg-black-elevated/50 border-b border-border-gold">
                      <td colSpan={6} className="p-4 whitespace-normal">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                           <div>
                              <h4 className="font-bold text-white mb-2 underline decoration-gold-primary">Basic Info</h4>
                              <p><strong>Email:</strong> {item.email}</p>
                              <p><strong>District:</strong> {item.district}</p>
                              {item.phone && <p><strong>Phone:</strong> {item.phone}</p>}
                              {item.memberId && <p><strong>Mem. ID:</strong> {item.memberId}</p>}
                              {item.aissaRegNumber && <p><strong>Reg. Num:</strong> {item.aissaRegNumber}</p>}
                              {item.scienceUnionName && <p><strong>Science Union:</strong> {item.scienceUnionName}</p>}
                              {item.schoolLogo && <p><strong>School Logo:</strong> <a href={item.schoolLogo} target="_blank" rel="noreferrer" className="text-blue-400 underline">View</a></p>}
                              {item.societyLogo && <p><strong>Society Logo:</strong> <a href={item.societyLogo} target="_blank" rel="noreferrer" className="text-blue-400 underline">View</a></p>}
                              
                              {item.type === 'school' && (
                                <div className="mt-4 pt-4 border-t border-white/5">
                                  <button 
                                    onClick={() => handleRegisterToLeaderboard(item)}
                                    className="flex items-center gap-2 bg-gold-primary text-black-primary px-4 py-2 text-xs font-bold rounded-sm hover:bg-gold-light transition-all shadow-[0_0_10px_rgba(212,175,55,0.2)]"
                                  >
                                    <Plus className="h-4 w-4" /> Register to Leaderboard
                                  </button>
                                </div>
                              )}
                           </div>
                           <div>
                              <h4 className="font-bold text-white mb-2 underline decoration-gold-primary">Award Details</h4>
                              {item.details?.justification && <p className="mb-2"><strong>Justification:</strong><br />{item.details.justification}</p>}
                              {item.details?.projectDesc && <p className="mb-2"><strong>Description:</strong><br />{item.details.projectDesc}</p>}
                              
                              {item.details?.evidenceLinks && (
                                <p className="mb-2"><strong>Links:</strong> <a href={item.details.evidenceLinks} target="_blank" rel="noopener noreferrer" className="text-blue-400 break-all">{item.details.evidenceLinks}</a></p>
                              )}

                              
                              {item.details?.uploadedFiles && item.details.uploadedFiles.length > 0 && (
                                <div className="mt-4 p-3 bg-black-surface border border-border-subtle rounded-sm">
                                  <strong>Attachments:</strong>
                                  <ul className="mt-2 space-y-1">
                                    {item.details.uploadedFiles.map((f: any, i: number) => (
                                      <li key={i}><a href={f.url} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">{f.name}</a></li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                           </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AwardsManager() {
   const { user } = useAuth();
   const [awards, setAwards] = useState<any[]>([]);
   const [loading, setLoading] = useState(true);

   useEffect(() => {
     getDocs(collection(db, 'awards'))
       .then(snap => {
         setAwards(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
         setLoading(false);
       })
       .catch(console.error);
   }, []);

   const handleUpdate = (index: number, field: string, value: any) => {
     const newData = [...awards];
     newData[index][field] = value;
     setAwards(newData);
   };

   const deleteAward = async (id: string, index: number) => {
      if (window.confirm('Are you sure you want to delete this award?')) {
         if (id && !id.toString().startsWith('new_')) {
            try {
               await deleteDoc(doc(db, 'awards', id));
               sessionStorage.removeItem('aissa_awards');
               toast.success('Award deleted');
               createAuditLog(user, 'Award Delete', id);
            } catch (err) {
               console.error('Failed to delete from DB:', err);
               toast.error('Failed to delete from database.');
               return;
            }
         }
         const newData = [...awards];
         newData.splice(index, 1);
         setAwards(newData);
      }
   };

   const syncToDB = async () => {
     try {
       for (const item of awards) {
          const { id, ...rest } = item;
          if (id && id.toString().startsWith('new_')) {
             await addDoc(collection(db, 'awards'), rest);
          } else {
             await updateDoc(doc(db, 'awards', id), rest);
          }
       }
       sessionStorage.removeItem('aissa_awards');
       sessionStorage.removeItem('aissa_settings');
       toast.success('Awards synced successfully!');
       createAuditLog(user, 'Awards Sync', `Updated ${awards.length} awards`);
     } catch (err) {
        console.error(err);
       toast.error('Failed to sync. Check console.');
     }
   };

   const populateDefaultAwards = async () => {
      const DEFAULT_AWARDS = [
         { category: 'individual-aissa', title: 'AISSA Member of the Year', desc: 'Outstanding contributions to AISSA.', details: 'Presented to the most deserving AISSA member who made outstanding contributions to the development and advancement of AISSA — in both Male and Female categories.', active: true },
         { category: 'individual-aissa', title: 'Best Graphic Designer of the Year — AISSA Category', desc: 'Outstanding design skills for AISSA.', details: 'Awarded to the designer who demonstrated outstanding skill, innovation and dedication, significantly contributing to AISSA\'s visual identity.', active: true },
         { category: 'individual-school', title: 'Best Graphic Designer of the Year — School Category', desc: 'Points accumulated through design competitions.', details: 'Awarded via point system — the member accumulating the highest points through graphic-related competitions and challenges.', active: true },
         { category: 'individual-school', title: 'Best Quizzer of the Year', desc: 'Top scorer in quiz competitions.', details: 'Awarded to the participant accumulating the most points in quiz competitions organized by science unions.', active: true },
         { category: 'school', title: 'Most Popular School Science Society of the Year', desc: 'Most dynamic school science society.', details: 'Lauds the most dynamic school science society organized by member unions, judged by impact, popularity and engagement.', active: true },
         { category: 'district', title: 'Most Outstanding District of the Year', desc: 'Awarded based on project density.', details: 'Awarded based on project density (projects ÷ science unions × 100%) plus total points from project contributions.', active: true },
         { category: 'special', title: 'Island Scholar Excellence Award', desc: 'First rank at A/L exam.', details: 'Recognizes individuals securing the island\'s first rank in their science stream at the A/L examination.', active: true }
      ];
      try {
         for (const aw of DEFAULT_AWARDS) {
            await addDoc(collection(db, 'awards'), aw);
         }
         toast.success("Defaults inserted!");
         createAuditLog(user, 'Awards Populate', 'Inserted default awards');
         setTimeout(() => window.location.reload(), 1500);
      } catch (e) {
         console.error(e);
         toast.error("Failed to populate.");
      }
   };

   if (loading) return (
      <div className="space-y-4 animate-pulse">
         <div className="h-8 bg-white/5 rounded-sm w-1/4 mb-6"></div>
         {[1, 2, 3].map(i => (
            <div key={i} className="h-48 bg-white/5 rounded-sm w-full"></div>
         ))}
      </div>
   );

   return (
      <div>
         <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-serif text-white">Manage Awards</h2>
            <div className="flex gap-2">
               <button onClick={syncToDB} className="flex items-center gap-2 bg-gold-primary text-black-primary px-4 py-2 text-sm font-bold rounded-sm hover:bg-gold-light">
               <Save className="h-4 w-4" /> Save Changes
               </button>
            </div>
         </div>

         <div className="space-y-6">
            {awards.length === 0 && (
               <div className="text-center p-10 border border-border-gold border-dashed">
                  <p className="text-text-muted mb-4">No awards found.</p>
                  <button onClick={populateDefaultAwards} className="bg-white/10 hover:bg-white/20 px-4 py-2 text-sm rounded-sm">
                     Populate Default Awards
                  </button>
               </div>
            )}
            
            {awards.map((award, idx) => (
               <div key={award.id} className="bg-black-surface border border-border-gold p-4 mt-4 rounded-sm relative group">
                  <button 
                     onClick={() => deleteAward(award.id, idx)}
                     className="absolute top-2 right-2 text-red-400 hover:text-red-300 transition-colors"
                     title="Delete Award"
                  >
                     <Trash2 className="h-5 w-5" />
                  </button>
                  <div className="flex flex-col md:flex-row gap-4 mb-4 pr-8">
                     <div className="flex-1">
                        <label className="block text-xs uppercase text-text-muted mb-1">Title</label>
                        <input className="w-full bg-black-primary border border-border-subtle p-2 text-white" value={award.title || ''} onChange={(e) => handleUpdate(idx, 'title', e.target.value)} />
                     </div>
                     <div className="w-32">
                        <label className="block text-xs uppercase text-text-muted mb-1">Category</label>
                        <select className="w-full bg-black-primary border border-border-subtle p-2 text-white" value={award.category || 'individual-aissa'} onChange={(e) => handleUpdate(idx, 'category', e.target.value)}>
                           <option value="individual-aissa">Individual (AISSA)</option>
                           <option value="individual-school">Individual (School)</option>
                           <option value="individual">Individual (Legacy)</option>
                           <option value="school">School</option>
                           <option value="district">District</option>
                           <option value="special">Special</option>
                        </select>
                     </div>
                  </div>
                  <div className="mb-4">
                     <label className="block text-xs uppercase text-text-muted mb-1">Short Description</label>
                     <textarea className="w-full bg-black-primary border border-border-subtle p-2 text-white" rows={2} value={award.desc || ''} onChange={(e) => handleUpdate(idx, 'desc', e.target.value)} />
                  </div>
                  <div className="mb-4">
                     <label className="block text-xs uppercase text-text-muted mb-1">Detailed Info</label>
                     <textarea className="w-full bg-black-primary border border-border-subtle p-2 text-white" rows={4} value={award.details || ''} onChange={(e) => handleUpdate(idx, 'details', e.target.value)} />
                     <div className="flex flex-col md:flex-row items-start gap-4">
                      <div className="flex-1">
                         <label className="block text-xs uppercase text-text-muted mb-1">Award Post Image</label>
                         {award.postUrl && (
                            <div className="mb-2 relative group">
                               <img src={award.postUrl} alt="Preview" className="w-32 h-32 object-cover border border-border-gold rounded-sm" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                               <button onClick={() => handleUpdate(idx, 'postUrl', '')} className="absolute top-1 right-1 bg-red-500/80 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity">×</button>
                            </div>
                         )}
                         <div className="flex gap-2">
                            <label className="flex items-center gap-2 px-3 py-2 bg-gold-primary/10 border border-gold-primary/30 text-gold-primary text-xs font-bold rounded-sm cursor-pointer hover:bg-gold-primary/20 transition-colors">
                               <UploadCloud className="h-3 w-3" />
                               Upload Image
                               <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                                  if (!e.target.files?.[0]) return;
                                  const file = e.target.files[0];
                                  const result = await uploadToCloudinary(file, 'aissa-awards');
                                  if (result.success) {
                                     handleUpdate(idx, 'postUrl', result.url);
                                  } else {
                                     alert(result.error || 'Upload failed');
                                  }
                                  e.target.value = '';
                               }} />
                            </label>
                            <span className="text-text-muted text-xs self-center">or</span>
                            <input type="url" className="flex-1 bg-black-primary border border-border-subtle p-2 text-white text-sm" value={award.postUrl || ''} onChange={(e) => handleUpdate(idx, 'postUrl', e.target.value)} placeholder="Paste image URL..." />
                         </div>
                         <p className="text-[10px] text-text-muted mt-1">Upload directly to Cloudinary or paste any public image URL.</p>
                      </div>
                      <label className="flex items-center gap-2 text-white cursor-pointer mt-5">
                         <input type="checkbox" checked={award.active !== false} onChange={(e) => handleUpdate(idx, 'active', e.target.checked)} className="w-4 h-4 bg-black-primary border border-border-gold accent-gold-primary" /> Active
                      </label>
                   </div>
                  </div>
               </div>
            ))}
         </div>
         <button 
         onClick={() => setAwards([{ id: 'new_'+Date.now(), title: 'New Award', category: 'individual-aissa', desc: '', active: true }, ...awards])}
         className="mt-6 text-gold-primary text-sm hover:underline font-bold"
         >
         + Add New Award
         </button>
      </div>
   );
}

function SiteSettings() {
   const { user } = useAuth();
   const [settings, setSettings] = useState<any>(null);
   const [scorer, setScorer] = useState<any>({
     autoSyncEnabled: false,
     metaPageAccessToken: '',
     showToken: false,
   });
   const [saving, setSaving] = useState(false);
   const [savingScorer, setSavingScorer] = useState(false);
   
   useEffect(() => {
     getDoc(doc(db, 'settings', 'global'))
       .then(snap => {
          if (snap.exists()) {
             const data = snap.data();
             setSettings({
                 ...data,
                 scoringWeights: data.scoringWeights || { instagram: 1.5, facebook: 1.0, whatsapp: 0.8, linkedin: 1.2 }
             });
          } else {
             setSettings({
                nominationsOpen: true,
                nominationsOpenDate: new Date().getTime(),
                nominationDeadline: new Date().getTime() + 86400000 * 7,
                judgingStartDate: new Date().getTime() + 86400000 * 14,
                installationDate: new Date().getTime() + 86400000 * 30,
                scoringWeights: { instagram: 1.5, facebook: 1.0, whatsapp: 0.8, linkedin: 1.2 },
                showDelta: false,
             });
          }
       })
       .catch(console.error);

     getDoc(doc(db, 'settings', 'scorer'))
       .then(snap => {
         if (snap.exists()) {
           const d = snap.data();
           setScorer({ autoSyncEnabled: d.autoSyncEnabled ?? false, metaPageAccessToken: d.metaPageAccessToken ?? '', showToken: false });
         }
       })
       .catch(console.error);
   }, []);

   const handleSave = async () => {
      if (!settings) return;
      setSaving(true);
      try {
         await setDoc(doc(db, 'settings', 'global'), settings);
         invalidateSettingsCache(); 
         toast.success("Settings saved successfully.");
         createAuditLog(user, 'Settings Update', 'Global settings changed');
      } catch (err) {
         console.error(err);
         toast.error("Failed to save settings.");
      } finally {
         setSaving(false);
      }
   };

   const handleSaveScorer = async () => {
     setSavingScorer(true);
     try {
       await setDoc(doc(db, 'settings', 'scorer'), {
         autoSyncEnabled: scorer.autoSyncEnabled,
         metaPageAccessToken: scorer.metaPageAccessToken,
         updatedAt: new Date().toISOString(),
         updatedBy: user?.email,
       });
       toast.success('Scorer settings saved.');
       createAuditLog(user, 'Scorer Settings Update', `autoSync=${scorer.autoSyncEnabled}`);
     } catch (err) {
       toast.error('Failed to save scorer settings.');
     } finally {
       setSavingScorer(false);
     }
   };

   if (!settings) return <div className="text-center py-20 text-gold-primary">Loading Settings...</div>;

   return (
      <div className="max-w-xl mx-auto">
         <h2 className="text-xl font-serif text-white mb-6">Global Site Settings</h2>
         
         <div className="space-y-6">
            <div className="bg-black-surface p-4 border border-border-gold rounded-sm space-y-4">
               <h3 className="text-gold-primary font-bold">General Settings</h3>
               
               <label className="flex items-center gap-3 text-white cursor-pointer mb-2">
                  <input 
                     type="checkbox" 
                     checked={settings.leaderboardVisible} 
                     onChange={(e) => setSettings({...settings, leaderboardVisible: e.target.checked})}
                     className="w-4 h-4 bg-black-primary border border-border-gold rounded-sm accent-gold-primary"
                  />
                  Show Leaderboard Page (Public)
               </label>

               <label className="flex items-center gap-3 text-white cursor-pointer mt-4">
                  <input 
                     type="checkbox" 
                     checked={settings.winnersVisible} 
                     onChange={(e) => setSettings({...settings, winnersVisible: e.target.checked})}
                     className="w-4 h-4 bg-black-primary border border-border-gold rounded-sm accent-gold-primary"
                  />
                  Show Winners Page (Public)
               </label>

               {/* showDelta toggle */}
               <div className="flex items-center justify-between py-3 border-b border-border-subtle mt-2">
                  <div>
                    <p className="text-sm font-bold text-white">Show Vote Delta on Leaderboard</p>
                    <p className="text-xs text-text-muted mt-0.5">Shows ▲/▼ change indicators next to vote counts for the public</p>
                  </div>
                  <button
                    onClick={() => setSettings((prev: any) => ({ ...prev, showDelta: !prev.showDelta }))}
                    className={`relative w-12 h-6 rounded-full transition-colors ${settings.showDelta ? 'bg-gold-primary' : 'bg-border-gold/30'}`}
                  >
                    <span className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${settings.showDelta ? 'left-7' : 'left-1'}`} />
                  </button>
               </div>

               <label className="flex items-center gap-3 text-white cursor-pointer mt-4">
                  <input 
                     type="checkbox" 
                     checked={settings.nominationsOpen} 
                     onChange={(e) => setSettings({...settings, nominationsOpen: e.target.checked})}
                     className="w-4 h-4 bg-black-primary border border-border-gold rounded-sm accent-gold-primary"
                  />
                  Allow incoming nominations
               </label>
               
               <div>
                  <label className="block text-sm text-text-muted mb-1">Nominations Open Date & Time</label>
                  <input 
                     type="datetime-local" 
                     value={
                        settings.nominationsOpenDate 
                          ? new Date(settings.nominationsOpenDate - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
                          : ''
                     } 
                     onChange={(e) => {
                        const dt = new Date(e.target.value);
                        setSettings({...settings, nominationsOpenDate: dt.getTime()});
                     }}
                     className="w-full bg-black-primary border border-border-gold p-2 text-white"
                  />
               </div>

               <div>
                  <label className="block text-sm text-text-muted mb-1">Submissions Close Date & Time</label>
                  <input 
                     type="datetime-local" 
                     value={
                        settings.nominationDeadline 
                          ? new Date(settings.nominationDeadline - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
                          : ''
                     } 
                     onChange={(e) => {
                        const dt = new Date(e.target.value);
                        setSettings({...settings, nominationDeadline: dt.getTime()});
                     }}
                     className="w-full bg-black-primary border border-border-gold p-2 text-white"
                  />
               </div>

               <div>
                  <label className="block text-sm text-text-muted mb-1">Judging Start Date & Time</label>
                  <input 
                     type="datetime-local" 
                     value={
                        settings.judgingStartDate 
                          ? new Date(settings.judgingStartDate - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
                          : ''
                     } 
                     onChange={(e) => {
                        const dt = new Date(e.target.value);
                        setSettings({...settings, judgingStartDate: dt.getTime()});
                     }}
                     className="w-full bg-black-primary border border-border-gold p-2 text-white"
                  />
               </div>

               <div>
                  <label className="block text-sm text-text-muted mb-1">AISSA Installation Date & Time</label>
                  <input 
                     type="datetime-local" 
                     value={
                        settings.installationDate 
                          ? new Date(settings.installationDate - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
                          : ''
                     } 
                     onChange={(e) => {
                        const dt = new Date(e.target.value);
                        setSettings({...settings, installationDate: dt.getTime()});
                     }}
                     className="w-full bg-black-primary border border-border-gold p-2 text-white"
                  />
               </div>
            </div>

            <div className="bg-black-surface p-4 border border-border-gold rounded-sm space-y-4">
               <h3 className="text-gold-primary font-bold">Leaderboard Scoring Weights</h3>
               
               <div className="grid grid-cols-2 gap-4">
                  {['instagram', 'facebook', 'whatsapp', 'linkedin'].map(platform => (
                     <div key={platform}>
                        <label className="block text-sm capitalize text-text-muted mb-1">{platform}</label>
                        <input 
                           type="number" 
                           step="0.1"
                           value={settings.scoringWeights?.[platform] || 1} 
                           onChange={(e) => setSettings({
                              ...settings, 
                              scoringWeights: { ...settings.scoringWeights, [platform]: parseFloat(e.target.value) }
                           })}
                           className="w-full bg-black-primary border border-border-gold p-2 text-white"
                        />
                     </div>
                  ))}
               </div>
               <p className="text-xs text-text-secondary leading-relaxed">
                  These weights multiply the raw counts entered in the Leaderboard Manager.
               </p>
            </div>

            <button 
               onClick={handleSave} 
               disabled={saving}
               className="w-full flex justify-center items-center gap-2 bg-gold-primary text-black-primary font-bold py-3 rounded-sm hover:bg-gold-light disabled:opacity-50 transition-colors"
            >
               <Save className="w-4 h-4" /> Save General Settings
            </button>

            {/* ── Scorer Settings ──────────────────────────────────── */}
            <div className="bg-black-surface p-4 border border-border-gold rounded-sm space-y-4">
               <div className="flex items-center justify-between">
                  <h3 className="text-gold-primary font-bold">Most Popular Award — Score Sync</h3>
                  <span className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-sm border ${
                    scorer.autoSyncEnabled
                      ? 'bg-green-500/20 text-green-400 border-green-500/30'
                      : 'bg-white/5 text-text-muted border-white/10'
                  }`}>{scorer.autoSyncEnabled ? '🟢 Auto Sync ON' : '⚪ Manual Mode'}</span>
               </div>

               <div className="p-3 bg-yellow-500/5 border border-yellow-500/20 rounded-sm">
                  <p className="text-xs text-yellow-300 font-medium mb-1">ℹ️ How this works</p>
                  <p className="text-xs text-yellow-200/70 leading-relaxed">
                    The Python scorer script (<code className="font-mono">scorer/main.py</code>) runs on your PC every 4 hours via Task Scheduler.
                    When <strong>Manual Mode</strong> is on, the script will check this setting and skip the Firestore write — you control when scores publish.
                    When <strong>Auto Sync</strong> is on, runs automatically write to Firestore without prompting.
                  </p>
               </div>

               <label className="flex items-center justify-between gap-3 cursor-pointer p-3 bg-black-primary border border-border-gold rounded-sm">
                  <div>
                    <p className="text-white text-sm font-medium">Auto Sync Enabled</p>
                    <p className="text-text-muted text-xs mt-0.5">If OFF, scorer runs in manual review mode — nothing is published without your approval.</p>
                  </div>
                  <button
                    onClick={() => setScorer({...scorer, autoSyncEnabled: !scorer.autoSyncEnabled})}
                    className={`relative w-12 h-6 rounded-full transition-colors flex-shrink-0 ${
                      scorer.autoSyncEnabled ? 'bg-green-500' : 'bg-white/20'
                    }`}
                  >
                    <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                      scorer.autoSyncEnabled ? 'translate-x-6' : 'translate-x-0'
                    }`} />
                  </button>
               </label>

               <div>
                  <label className="block text-sm text-text-muted mb-1">Meta Page Access Token</label>
                  <p className="text-xs text-text-muted/70 mb-2">The long-lived Page Access Token from developers.facebook.com. Covers Facebook + Instagram.</p>
                  <div className="flex gap-2">
                    <input
                      type={scorer.showToken ? 'text' : 'password'}
                      placeholder="EAAxxxxxxxxxx..."
                      value={scorer.metaPageAccessToken}
                      onChange={e => setScorer({...scorer, metaPageAccessToken: e.target.value})}
                      className="flex-1 bg-black-primary border border-border-gold p-2 text-white text-sm font-mono"
                    />
                    <button
                      onClick={() => setScorer({...scorer, showToken: !scorer.showToken})}
                      className="px-3 border border-border-gold text-text-muted text-xs hover:text-white transition-colors"
                    >{scorer.showToken ? 'Hide' : 'Show'}</button>
                  </div>
                  {scorer.metaPageAccessToken && (
                    <p className="text-xs text-green-400 mt-1">✓ Token is set ({scorer.metaPageAccessToken.length} chars)</p>
                  )}
               </div>

               <div className="grid grid-cols-3 gap-3 text-center">
                 {[
                   { label: 'Instagram', note: 'Auto via Meta API', color: 'text-purple-400' },
                   { label: 'Facebook', note: 'Auto via Meta API', color: 'text-blue-400' },
                   { label: 'LinkedIn', note: 'Auto via Playwright', color: 'text-sky-400' },
                 ].map(p => (
                   <div key={p.label} className="p-2 bg-black-primary border border-border-gold rounded-sm">
                     <p className={`text-xs font-bold ${p.color}`}>{p.label}</p>
                     <p className="text-[10px] text-text-muted mt-0.5">{p.note}</p>
                   </div>
                 ))}
               </div>
               <div className="p-2 bg-black-primary border border-border-gold rounded-sm text-center">
                 <p className="text-xs font-bold text-green-300">WhatsApp</p>
                 <p className="text-[10px] text-text-muted mt-0.5">Always manual — no public API exists</p>
               </div>

               <button
                 onClick={handleSaveScorer}
                 disabled={savingScorer}
                 className="w-full flex justify-center items-center gap-2 bg-black-elevated border border-gold-primary text-gold-primary font-bold py-3 rounded-sm hover:bg-gold-primary/10 disabled:opacity-50 transition-colors"
               >
                 <Save className="w-4 h-4" /> Save Scorer Settings
               </button>
            </div>

         </div>
      </div>
   );
}

function UserManagement({ setTab }: { setTab?: (t: string) => void }) {
   const [users, setUsers] = useState<any[]>([]);
   
   useEffect(() => {
     getDocs(collection(db, 'users'))
       .then(snap => {
         setUsers(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
       })
       .catch(console.error);
   }, []);

   const handleRoleChange = async (uid: string, newRole: string) => {
      try {
         await updateDoc(doc(db, 'users', uid), { role: newRole });
         setUsers(users.map(u => u.id === uid ? { ...u, role: newRole } : u));
      } catch (err) {
         console.error("Failed to update role", err);
         alert("Failed to update role. Are you sure you are a superadmin?");
      }
   }

   return (
      <div>
         <h2 className="text-xl font-serif text-white mb-6">Super Admin: User Management</h2>
         <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-text-secondary whitespace-nowrap">
              <thead className="text-xs uppercase bg-black-surface text-text-muted border-b border-border-gold">
                <tr>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Role</th>
                   <th className="px-4 py-3">Activity</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="border-b border-border-subtle hover:bg-black-surface">
                    <td className="px-4 py-3 text-white">{user.email}</td>
                    <td className="px-4 py-3">{user.displayName || 'N/A'}</td>
                    <td className="px-4 py-3">
                       <select 
                         value={user.role || 'user'} 
                         onChange={(e) => handleRoleChange(user.id, e.target.value)}
                         className="bg-black-primary border border-border-gold text-white p-1"
                       >
                          <option value="user">User</option>
                          <option value="counter">Counter</option>
                          <option value="admin">Admin</option>
                          <option value="superadmin">Super Admin</option>
                        </select>
                     </td>
                     <td className="px-4 py-3">
                        <button 
                          onClick={() => {
                             sessionStorage.setItem('footprint_filter', user.email);
                             if (setTab) setTab('footprints');
                          }}
                          className="text-gold-primary hover:underline text-xs font-bold uppercase tracking-tighter"
                        >
                           View Footprint
                        </button>
                     </td>
                  </tr>
                ))}
              </tbody>
            </table>
         </div>
      </div>
   );
}
function AuditLogViewer() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    getDocs(query(collection(db, 'footprints'), orderBy('timestamp', 'desc'), limit(100)))
      .then(snap => {
        setLogs(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const filtered = search
    ? logs.filter(l =>
        (l.userEmail || '').toLowerCase().includes(search.toLowerCase()) ||
        (l.action || '').toLowerCase().includes(search.toLowerCase())
      )
    : logs;

  const typeColor = (type: string) => {
    if (type === 'error') return 'text-red-400';
    if (type === 'action') return 'text-gold-primary';
    return 'text-text-muted';
  };

  return (
    <div>
      <h2 className="text-xl font-serif text-white mb-4">Admin Audit Log</h2>
      <div className="flex items-center gap-3 mb-4">
        <input
          type="text"
          placeholder="Search by user or action..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="flex-1 bg-black-primary border border-border-gold px-3 py-2 text-sm text-white placeholder-text-muted focus:outline-none focus:border-gold-primary"
        />
        <span className="text-xs text-text-muted">{filtered.length} entries</span>
      </div>
      {loading ? (
        <div className="text-center py-8 text-text-muted">Loading audit log...</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-text-muted uppercase border-b border-border-gold">
              <tr>
                <th className="pb-2 pr-4">Timestamp</th>
                <th className="pb-2 pr-4">User</th>
                <th className="pb-2 pr-4">Action</th>
                <th className="pb-2 pr-4">Details</th>
                <th className="pb-2">Type</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(log => (
                <tr key={log.id} className="border-b border-border-subtle hover:bg-black-surface">
                  <td className="py-2 pr-4 whitespace-nowrap font-mono text-text-muted">
                    {log.timestamp ? new Date(log.timestamp).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' }) : 'N/A'}
                  </td>
                  <td className="py-2 pr-4 text-white truncate max-w-[160px]">{log.userEmail || log.userId || '?'}</td>
                  <td className="py-2 pr-4 font-bold text-white">{log.action || '-'}</td>
                  <td className="py-2 pr-4 text-text-secondary truncate max-w-[200px]">{log.details || '-'}</td>
                  <td className={`py-2 uppercase font-bold ${typeColor(log.type)}`}>{log.type || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function FootprintViewer() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(sessionStorage.getItem('footprint_filter') || '');

  useEffect(() => {
    // Clear the temporary filter after loading
    sessionStorage.removeItem('footprint_filter');

    const q = query(collection(db, 'footprints'), orderBy('timestamp', 'desc'), limit(500));
    getDocs(q)
      .then(snap => {
        setLogs(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  const filteredLogs = logs.filter(log => 
    log.userEmail?.toLowerCase().includes(search.toLowerCase()) ||
    log.userName?.toLowerCase().includes(search.toLowerCase()) ||
    log.action?.toLowerCase().includes(search.toLowerCase()) ||
    log.details?.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <div className="text-center py-10 text-gold-primary">Loading Footprints...</div>;

  return (
    <div>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <h2 className="text-xl font-serif text-white">User Footprints</h2>
        <div className="relative w-full md:w-64">
           <input 
             type="text" 
             placeholder="Search footprints..." 
             value={search}
             onChange={(e) => setSearch(e.target.value)}
             className="w-full bg-black-surface border border-border-gold rounded-sm px-4 py-2 text-sm text-white focus:outline-none focus:border-gold-primary"
           />
           {search && (
             <button onClick={() => setSearch('')} className="absolute right-3 top-2 text-text-muted hover:text-white text-xl">×</button>
           )}
        </div>
      </div>

      <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2 scrollbar-thin">
        {filteredLogs.length === 0 ? (
          <div className="text-center py-10 text-text-muted italic">No footprints found.</div>
        ) : (
          filteredLogs.map(log => (
            <div key={log.id} className="bg-black-surface border border-border-subtle p-4 rounded-sm text-sm hover:border-gold-primary/30 transition-colors">
              <div className="flex justify-between text-[10px] uppercase tracking-wider text-text-muted mb-2">
                <span className="font-bold text-gold-light">{log.userName} ({log.userEmail})</span>
                <span>{log.timestamp ? new Date(log.timestamp).toLocaleString() : 'N/A'}</span>
              </div>
              <div className="flex items-center gap-2 mb-1">
                <span className={`px-1.5 py-0.5 rounded-[2px] text-[9px] font-bold uppercase ${
                  log.type === 'page_view' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' : 
                  log.type === 'admin' ? 'bg-red-500/10 text-red-400 border border-red-500/20' : 
                  'bg-gold-primary/10 text-gold-primary border border-gold-primary/20'
                }`}>
                  {log.type || 'action'}
                </span>
                <span className="text-white font-medium">{log.action}</span>
              </div>
              <div className="text-text-secondary text-xs">{log.details}</div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SchoolComments — per-school admin comment thread
// ─────────────────────────────────────────────────────────────────────────────
function SchoolComments({ schoolId, schoolName, user }: { schoolId: string; schoolName: string; user: any }) {
  const [comments, setComments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [newComment, setNewComment] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!schoolId) return;
    getDoc(doc(db, 'leaderboard', schoolId))
      .then(snap => {
        if (snap.exists()) setComments(snap.data().adminComments || []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [schoolId]);

  const handleAdd = async () => {
    const text = newComment.trim();
    if (!text) return;
    setSaving(true);
    const entry = {
      text,
      author: user?.displayName || user?.email || 'Admin',
      authorEmail: user?.email || '',
      timestamp: new Date().toISOString(),
    };
    try {
      await updateDoc(doc(db, 'leaderboard', schoolId), { adminComments: arrayUnion(entry) });
      setComments(prev => [...prev, entry]);
      setNewComment('');
    } catch (e) {
      toast.error('Failed to save comment');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entry: any) => {
    try {
      await updateDoc(doc(db, 'leaderboard', schoolId), { adminComments: comments.filter(c => c.timestamp !== entry.timestamp) });
      setComments(prev => prev.filter(c => c.timestamp !== entry.timestamp));
    } catch { toast.error('Failed to delete comment'); }
  };

  if (loading) return <div className="text-xs text-text-muted py-2">Loading comments...</div>;

  return (
    <div className="mt-3 border-t border-white/5 pt-3">
      <p className="text-[9px] uppercase tracking-widest text-text-muted mb-2">Admin Notes — {schoolName}</p>
      <div className="space-y-2 max-h-32 overflow-y-auto mb-2">
        {comments.length === 0 && <p className="text-xs text-text-muted italic">No notes yet.</p>}
        {comments.map((c, i) => (
          <div key={i} className="flex gap-2 items-start bg-black-primary/60 rounded-sm p-2">
            <div className="flex-1 min-w-0">
              <p className="text-xs text-white leading-snug">{c.text}</p>
              <p className="text-[9px] text-text-muted mt-0.5">{c.author} · {new Date(c.timestamp).toLocaleString('en-LK', { timeZone: 'Asia/Colombo', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
            </div>
            <button onClick={() => handleDelete(c)} className="text-red-400/60 hover:text-red-400 text-xs flex-shrink-0 mt-0.5">✕</button>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={newComment}
          onChange={e => setNewComment(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleAdd()}
          placeholder="Add a note..."
          className="flex-1 bg-black-primary border border-border-gold text-xs text-white px-2 py-1.5 rounded-sm focus:outline-none focus:border-gold-primary"
        />
        <button
          onClick={handleAdd}
          disabled={saving || !newComment.trim()}
          className="text-xs font-bold bg-gold-primary/10 border border-gold-primary/40 text-gold-primary px-3 py-1.5 rounded-sm hover:bg-gold-primary/20 disabled:opacity-40 transition-colors"
        >
          {saving ? '...' : 'Add'}
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ScoreAnalysis — pre-publish review dashboard + standalone historical view
// ─────────────────────────────────────────────────────────────────────────────
const PLATFORMS = [
  { key: 'instagram', label: 'Instagram', color: '#c084fc' },
  { key: 'facebook',  label: 'Facebook',  color: '#60a5fa' },
  { key: 'whatsapp',  label: 'WhatsApp',  color: '#4ade80' },
  { key: 'linkedin',  label: 'LinkedIn',  color: '#38bdf8' },
] as const;

function ScoreAnalysis({ pendingPublish, onApprovePublish, onCancelPublish, user }: {
  pendingPublish: { data: any[]; doPublish: () => Promise<void> } | null;
  onApprovePublish: () => Promise<void>;
  onCancelPublish: () => void;
  user: any;
}) {
  const [liveData, setLiveData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [platform, setPlatform] = useState<'instagram'|'facebook'|'whatsapp'|'linkedin'>('instagram');
  const [showFlaggedOnly, setShowFlaggedOnly] = useState(false);
  const [expandedComment, setExpandedComment] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null);
  const [activePieIndex, setActivePieIndex] = useState<number | null>(null);
  const [growthPctThreshold, setGrowthPctThreshold] = useState(150);
  const [absThreshold, setAbsThreshold] = useState(50000);
  const [localEdits, setLocalEdits] = useState<Record<string, number | string>>({});
  const [editMode, setEditMode] = useState(false);

  // Touch handling for mobile scrolling over charts
  const [isSwiping, setIsSwiping] = useState(false);
  const touchStartRef = React.useRef<{x: number, y: number} | null>(null);
  const lastSwipeTimeRef = React.useRef<number>(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    setIsSwiping(false);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const dx = Math.abs(e.touches[0].clientX - touchStartRef.current.x);
    const dy = Math.abs(e.touches[0].clientY - touchStartRef.current.y);
    if (dx > 10 || dy > 10) {
      setIsSwiping(true);
    }
  };

  const handleTouchEnd = () => {
    if (isSwiping) {
      lastSwipeTimeRef.current = Date.now();
    }
    setTimeout(() => {
      setIsSwiping(false);
      touchStartRef.current = null;
    }, 50);
  };

  const handleChartClick = (e: any) => {
    if (!editMode || isSwiping || Date.now() - lastSwipeTimeRef.current < 500) return;
    
    // Support clicking on the BarChart container (activePayload)
    if (e?.activePayload?.[0]?.payload?.id) {
      setSelectedSchoolId(e.activePayload[0].payload.id);
      return;
    } 
    // Support clicking directly on the Bar component (payload or id)
    if (e?.payload?.id) {
      setSelectedSchoolId(e.payload.id);
      return;
    }
    if (e?.id) {
      setSelectedSchoolId(e.id);
      return;
    }
    // Fallback: use activeLabel if activePayload is broken
    if (e?.activeLabel) {
      const match = displayed.find(s => 
        (s.schoolName || '').split(' ').slice(0, 2).join(' ') === e.activeLabel || 
        s.schoolName === e.activeLabel
      );
      if (match) {
        setSelectedSchoolId(match.id);
        return;
      }
    }

    if (e) {
      console.log('Chart click failed to find ID. Event keys:', Object.keys(e));
      toast.error('Could not identify school from click area. Please try clicking directly on the colored bar.');
    }
  };

  const handleStandaloneSave = async (schoolId: string) => {
    setPublishing(true);
    try {
      const updates: Record<string, number> = {};
      Object.keys(localEdits).forEach(key => {
         const [id, plat] = key.split('__');
         if (id === schoolId) {
            updates[plat] = Number(localEdits[key]) || 0;
         }
      });

      if (Object.keys(updates).length > 0) {
        await updateDoc(doc(db, 'leaderboard', schoolId), updates);
        toast.success('Scores updated successfully');
        
        // Update liveData locally so the chart refreshes immediately
        setLiveData(prev => prev.map(s => s.id === schoolId ? { ...s, ...updates } : s));
      }
      setSelectedSchoolId(null);
    } catch (err: any) {
      toast.error('Failed to save: ' + err.message);
    } finally {
      setPublishing(false);
    }
  };

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const snap = await getDocs(collection(db, 'leaderboard'));
        const docs = snap.docs
          .filter(d => d.id !== '_summary')
          .map(d => ({ id: d.id, ...d.data() }));
        setLiveData(docs);
      } catch (e) { console.error(e); }
      finally { setLoading(false); }
    };
    load();
  }, []);

  // Merge Firestore history with pending counts + local edits
  const analysisData = React.useMemo(() => {
    const sourceData = pendingPublish ? pendingPublish.data : liveData;
    const historyById = new Map(liveData.map(s => [s.id, s.history || []]));
    const now = Date.now();

    return sourceData
      .map(school => {
        const history: any[] = historyById.get(school.id) || school.history || [];
        const sorted = [...history].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        const getAt = (hoursAgo: number) =>
          sorted.find(h => (now - new Date(h.timestamp).getTime()) >= (hoursAgo - 2) * 60 * 60 * 1000) || null;

        const h4 = getAt(4);
        const h8 = getAt(8);
        const h12 = getAt(12);

        // Apply local edits on top of source data
        const editKey = `${school.id}__${platform}`;
        const editedVal = localEdits[editKey] !== undefined ? localEdits[editKey] : (school[platform] || 0);
        const current = {
          instagram: school.id && localEdits[`${school.id}__instagram`] !== undefined ? Number(localEdits[`${school.id}__instagram`]) || 0 : (school.instagram || 0),
          facebook:  school.id && localEdits[`${school.id}__facebook`]  !== undefined ? Number(localEdits[`${school.id}__facebook`])  || 0 : (school.facebook  || 0),
          whatsapp:  school.id && localEdits[`${school.id}__whatsapp`]  !== undefined ? Number(localEdits[`${school.id}__whatsapp`])  || 0 : (school.whatsapp  || 0),
          linkedin:  school.id && localEdits[`${school.id}__linkedin`]  !== undefined ? Number(localEdits[`${school.id}__linkedin`])  || 0 : (school.linkedin  || 0),
        };

        const flags: string[] = [];
        for (const p of ['instagram', 'facebook', 'whatsapp', 'linkedin'] as const) {
          const cur = current[p];
          const prev = h4 ? (h4[p] || 0) : 0;
          const delta = cur - prev;
          if (prev > 0 && (delta / prev * 100) > growthPctThreshold) flags.push(`${p}: +${Math.round(delta/prev*100)}% in ~4h`);
          if (delta > absThreshold) flags.push(`${p}: +${delta.toLocaleString()} absolute spike`);
          if (delta < 0) flags.push(`${p}: count decreased by ${Math.abs(delta).toLocaleString()}`);
        }

        const combined = current.instagram + current.facebook + current.whatsapp + current.linkedin;
        return { ...school, current, h4, h8, h12, flags, combined };
      })
      .sort((a, b) => b.combined - a.combined)
      .map((s, i) => ({ ...s, rank: i + 1 }));
  }, [liveData, pendingPublish, growthPctThreshold, absThreshold, localEdits, platform]);

  const displayed = showFlaggedOnly ? analysisData.filter(s => s.flags.some((f: string) => f.startsWith(platform))) : analysisData;
  const flaggedCount = analysisData.filter(s => s.flags.some((f: string) => f.startsWith(platform))).length;
  const selectedSchool = analysisData.find(s => s.id === selectedSchoolId) || null;
  const pColor = PLATFORMS.find(p => p.key === platform)?.color || '#D4AF37';

  // Build data for Recharts grouped bar chart — all schools side by side
  const barChartData = displayed.map(s => ({
    name: (s.schoolName || '').split(' ').slice(0, 2).join(' '), // short label
    fullName: s.schoolName,
    id: s.id,
    rank: s.rank,
    flagged: s.flags.some((f: string) => f.startsWith(platform)),
    h12: s.h12 ? (s.h12[platform] || 0) : 0,
    h8:  s.h8  ? (s.h8[platform]  || 0) : 0,
    h4:  s.h4  ? (s.h4[platform]  || 0) : 0,
    current: s.current[platform],
  }));

  const handleEditChange = (schoolId: string, plat: string, val: string | number) => {
    const key = `${schoolId}__${plat}`;
    setLocalEdits(prev => ({ ...prev, [key]: val }));
    // Also mutate pendingPublish.data in place so the real publish uses the edited value
    if (pendingPublish) {
      const ref = pendingPublish.data.find((s: any) => s.id === schoolId);
      if (ref) ref[plat] = Number(val) || 0;
    }
  };

  const handleApprove = async () => {
    setPublishing(true);
    try { await onApprovePublish(); }
    finally { setPublishing(false); setShowConfirm(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-20 text-gold-primary">Loading analysis data...</div>;

  return (
    <div className="space-y-5">
      {/* Header + action buttons */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-serif text-white">Score Analysis</h2>
          <p className="text-text-muted text-sm mt-1">All schools side-by-side. Sorted by overall ranking. Click a bar to select &amp; edit that school.</p>
        </div>
        {pendingPublish ? (
          <div className="flex items-center gap-3 flex-shrink-0">
            <button onClick={onCancelPublish} className="px-4 py-2 text-sm font-bold border border-border-gold text-text-muted hover:text-white rounded-sm transition-colors">Cancel Publish</button>
            <button onClick={() => setShowConfirm(true)} className="flex items-center gap-2 bg-gold-primary text-black-primary px-5 py-2 text-sm font-bold rounded-sm hover:bg-gold-light">
              <Save className="h-4 w-4" /> Approve &amp; Publish
            </button>
          </div>
        ) : (
          <div className="text-xs text-text-muted italic bg-black-surface border border-border-subtle px-3 py-2 rounded-sm">
            Read-only — click <strong className="text-white">Save &amp; Publish</strong> in Leaderboard Manager to activate the publish flow.
          </div>
        )}
      </div>

      {/* Pending banner */}
      {pendingPublish && (
        <div className="bg-amber-900/20 border border-amber-500/40 rounded-sm p-4 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-400 flex-shrink-0" />
          <div className="flex-1">
            <p className="text-amber-400 font-bold text-sm">Pending Publish — {pendingPublish.data.length} schools queued</p>
            <p className="text-amber-300/70 text-xs mt-0.5">Click a bar to select a school and edit its count. Flagged bars appear in red.</p>
          </div>
          <span className="text-amber-400 font-black text-lg">{flaggedCount > 0 ? `⚠️ ${flaggedCount}` : '✅ 0'} flags</span>
        </div>
      )}

      {/* Controls row */}
      <div className="flex flex-wrap gap-3 items-center bg-black-surface border border-border-gold rounded-sm p-3">
        {PLATFORMS.map(p => (
          <button key={p.key} onClick={() => setPlatform(p.key)}
            className={`px-3 py-1.5 text-xs font-bold rounded-sm transition-colors ${platform === p.key ? 'text-black-primary' : 'bg-black-primary border border-border-gold text-text-muted hover:text-white'}`}
            style={platform === p.key ? { backgroundColor: p.color } : {}}>
            {p.label}
          </button>
        ))}
        <div className="h-6 w-px bg-border-subtle mx-1 hidden sm:block"></div>
        <button
          onClick={() => setEditMode(e => !e)}
          className={`flex items-center gap-2 px-3 py-1.5 text-xs font-bold rounded-sm border transition-colors ${editMode ? 'bg-gold-primary text-black-primary border-gold-primary' : 'bg-black-primary text-text-muted border-border-gold hover:text-white'}`}
        >
          <Edit className="h-3.5 w-3.5" />
          {editMode ? 'Edit Mode ON' : 'Edit Mode OFF'}
        </button>
        <div className="flex items-center gap-3 ml-auto flex-wrap">
          <label className="flex items-center gap-2 text-xs text-text-muted whitespace-nowrap">
            Spike %: <input type="number" value={growthPctThreshold} onChange={e => setGrowthPctThreshold(Number(e.target.value))} onWheel={e => e.currentTarget.blur()} className="w-16 bg-black-primary border border-border-gold text-white text-xs px-2 py-1 rounded-sm focus:outline-none" />
          </label>
          <label className="flex items-center gap-2 text-xs text-text-muted whitespace-nowrap">
            Abs limit: <input type="number" value={absThreshold} onChange={e => setAbsThreshold(Number(e.target.value))} onWheel={e => e.currentTarget.blur()} className="w-20 bg-black-primary border border-border-gold text-white text-xs px-2 py-1 rounded-sm focus:outline-none" />
          </label>
          <button onClick={() => setShowFlaggedOnly(f => !f)}
            className={`px-3 py-1.5 text-xs font-bold rounded-sm border transition-colors ${showFlaggedOnly ? 'border-amber-500 text-amber-400 bg-amber-900/20' : 'border-border-gold text-text-muted hover:text-white bg-black-primary'}`}>
            {showFlaggedOnly ? '⚠️ Flagged Only' : 'Show All'}
          </button>
        </div>
      </div>

      {/* Main charts area */}
      <div className="w-full">
        {/* ── Grouped bar chart — all schools side by side ── */}
        <div 
          className="bg-black-surface border border-border-gold rounded-sm p-4 overflow-x-auto hide-scrollbar"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <p className="text-xs uppercase tracking-widest text-text-muted mb-3">
            {PLATFORMS.find(p => p.key === platform)?.label} counts · 4-period comparison
            {editMode ? ' · click a bar to select' : ' · enable Edit Mode to adjust scores'}
          </p>
          {barChartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-text-muted text-sm">No data.</div>
          ) : (
            <div style={{ minWidth: Math.max(barChartData.length * 68, 400), height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <RechartsBarChart
                  data={barChartData}
                  margin={{ top: 8, right: 8, left: 0, bottom: 60 }}
                  onClick={handleChartClick}
                  style={{ cursor: 'pointer' }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1a1a1a" />
                  <XAxis dataKey="name" tick={{ fill: '#666', fontSize: 8 }} angle={-40} textAnchor="end" interval={0} />
                  <YAxis tick={{ fill: '#666', fontSize: 9 }} tickFormatter={(v: number) => v >= 1000 ? `${(v/1000).toFixed(0)}k` : String(v)} width={38} />
                  <Tooltip cursor={{ fill: 'rgba(255, 215, 0, 0.1)' }} content={() => null} />
                  <Legend wrapperStyle={{ paddingTop: 50, fontSize: 10 }} />
                  <Bar dataKey="h12" name="12h ago" fill={`${pColor}30`} radius={[2,2,0,0]} />
                  <Bar dataKey="h8"  name="8h ago"  fill={`${pColor}55`} radius={[2,2,0,0]} />
                  <Bar dataKey="h4"  name="4h ago"  fill={`${pColor}85`} radius={[2,2,0,0]} />
                  <Bar dataKey="current" name="Current" radius={[3,3,0,0]} onClick={handleChartClick}>
                    {barChartData.map((entry, index) => {
                      const isSelected = selectedSchoolId === entry.id;
                      return (
                        <Cell 
                          key={`cell-${entry.id}`} 
                          fill={entry.flagged ? '#f87171' : pColor} 
                          stroke={isSelected ? '#fff' : 'none'} 
                          strokeWidth={isSelected ? 1.5 : 0} 
                        />
                      );
                    })}
                  </Bar>
                </RechartsBarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* ── Selected school edit panel ── */}
      {/* ── Selected school edit panel MODAL ── */}
      {selectedSchool && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto" onClick={(e) => { if (e.target === e.currentTarget) setSelectedSchoolId(null); }}>
          <div className={`relative w-full max-w-2xl rounded-sm shadow-2xl overflow-hidden border transition-colors ${ selectedSchool.flags.length > 0 ? 'border-red-500/60 bg-black-primary' : 'border-gold-primary/50 bg-black-surface' }`}>
            
            {/* Header */}
            <div className={`p-5 flex items-center gap-3 border-b ${selectedSchool.flags.length > 0 ? 'border-red-500/30 bg-red-900/10' : 'border-white/5 bg-black-primary'}`}>
              <span className={`text-xl font-black ${selectedSchool.rank <= 3 ? 'text-gold-primary' : 'text-text-muted'}`}>#{selectedSchool.rank}</span>
              <div className="flex-1">
                <h3 className="font-bold text-white text-lg">{selectedSchool.schoolName}</h3>
                <p className="text-xs text-text-muted">{selectedSchool.district}</p>
              </div>
              {selectedSchool.flags.length > 0 && (
                <span className="text-xs font-bold text-red-400 bg-red-900/20 border border-red-500/30 px-3 py-1 rounded-sm">⚠️ {selectedSchool.flags.length} flag{selectedSchool.flags.length > 1 ? 's' : ''}</span>
              )}
              <button onClick={() => setSelectedSchoolId(null)} className="p-2 text-text-muted hover:text-white hover:bg-white/10 rounded-sm transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5">
              {/* Spike flags */}
              {selectedSchool.flags.length > 0 && (
                <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedSchool.flags.map((f: string, i: number) => (
                    <p key={i} className="text-xs text-red-400 bg-red-900/10 border border-red-500/20 rounded-sm px-3 py-2">{f}</p>
                  ))}
                </div>
              )}

              {/* Per-platform count editors */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
                {PLATFORMS.map(p => {
                  const editKey = `${selectedSchool.id}__${p.key}`;
                  const val = localEdits[editKey] !== undefined ? localEdits[editKey] : (selectedSchool[p.key] || 0);
                  const h4val = selectedSchool.h4 ? (selectedSchool.h4[p.key] || 0) : 0;
                  const delta = (Number(val) || 0) - h4val;
                  return (
                    <div key={p.key} className="bg-black-primary border border-white/5 rounded-sm p-4 relative group">
                      <p className="text-[10px] uppercase tracking-widest mb-3 font-bold" style={{ color: p.color }}>{p.label}</p>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={val}
                        onChange={e => {
                          const raw = e.target.value.replace(/[^0-9]/g, '');
                          handleEditChange(selectedSchool.id, p.key, raw);
                        }}
                        onWheel={e => e.currentTarget.blur()}
                        className="w-full text-center text-2xl font-black bg-transparent border-b-2 border-white/10 text-white pb-2 focus:outline-none focus:border-gold-primary transition-colors"
                      />
                      <div className="mt-3 text-center">
                        <p className="text-[10px] text-text-muted">4h ago: {h4val.toLocaleString()}</p>
                        {delta !== 0 && (
                          <p className={`text-[11px] font-bold mt-1 ${delta > 0 ? 'text-green-400' : 'text-red-400'}`}>
                            {delta > 0 ? '▲ +' : '▼ '}{delta.toLocaleString()}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-between pt-4 border-t border-white/5">
                <button onClick={() => setExpandedComment(expandedComment === selectedSchool.id ? null : selectedSchool.id)}
                  className={`text-sm font-bold border px-4 py-2 rounded-sm transition-colors flex items-center gap-2 ${expandedComment === selectedSchool.id ? 'border-gold-primary text-gold-primary bg-gold-primary/10' : 'border-border-subtle text-text-muted hover:text-white hover:border-white/20'}`}>
                  💬 Admin Notes
                </button>
                <div className="flex gap-2">
                  <button onClick={() => setSelectedSchoolId(null)} className="px-4 py-2 text-sm text-text-muted hover:text-white font-bold transition-colors">
                    Close
                  </button>
                  {!pendingPublish && Object.keys(localEdits).some(k => k.startsWith(selectedSchool.id + '__')) ? (
                    <button onClick={() => handleStandaloneSave(selectedSchool.id)} disabled={publishing} className="bg-gold-primary text-black-primary text-sm font-bold px-6 py-2 rounded-sm hover:bg-gold-light transition-colors">
                      {publishing ? 'Saving...' : 'Save & Submit'}
                    </button>
                  ) : (
                    <button onClick={() => setSelectedSchoolId(null)} className="bg-gold-primary text-black-primary text-sm font-bold px-6 py-2 rounded-sm hover:bg-gold-light transition-colors">
                      Done Editing
                    </button>
                  )}
                </div>
              </div>

              {/* Comments panel */}
              {expandedComment === selectedSchool.id && (
                <div className="mt-4 pt-4 border-t border-white/5">
                  <SchoolComments schoolId={selectedSchool.id} schoolName={selectedSchool.schoolName} user={user} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Spike flags summary */}
      {flaggedCount > 0 && !showFlaggedOnly && (
        <div className="bg-red-900/10 border border-red-500/30 rounded-sm p-4">
          <p className="text-red-400 font-bold text-sm mb-2">⚠️ {flaggedCount} school{flaggedCount > 1 ? 's' : ''} flagged</p>
          <div className="space-y-1">
            {analysisData.filter(s => s.flags.length > 0).map(s => (
              <button key={s.id} onClick={() => setSelectedSchoolId(s.id)}
                className="flex items-start gap-2 w-full text-left hover:bg-red-900/20 p-1.5 rounded-sm transition-colors">
                <span className="text-red-400 font-bold text-xs whitespace-nowrap">#{s.rank} {s.schoolName}:</span>
                <span className="text-red-300/80 text-xs">{s.flags.join(' · ')}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Confirm publish modal */}
      {showConfirm && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-black-primary border border-border-gold w-full max-w-md rounded-sm shadow-2xl overflow-hidden">
            <div className="bg-gold-primary p-4 flex items-center gap-3">
              <AlertTriangle className="h-6 w-6 text-black-primary" />
              <h2 className="text-lg font-serif font-bold text-black-primary">Confirm Save &amp; Publish</h2>
            </div>
            <div className="p-6">
              {flaggedCount > 0 && (
                <div className="bg-red-900/20 border border-red-500/40 rounded-sm p-3 mb-4">
                  <p className="text-red-400 font-bold text-sm">⚠️ {flaggedCount} school{flaggedCount > 1 ? 's' : ''} still flagged</p>
                  <p className="text-red-300/70 text-xs mt-0.5">Make sure you've reviewed and adjusted all spike warnings above.</p>
                </div>
              )}
              <p className="text-sm text-text-secondary mb-4 leading-relaxed">
                Publishing <strong className="text-white">{pendingPublish?.data.length}</strong> schools to the live leaderboard. Immediately visible to the public.
              </p>
              <div className="bg-black-surface border border-border-subtle p-3 rounded-sm mb-6 flex items-center gap-2">
                <span className="text-xs text-text-muted uppercase">Publish Time:</span>
                <span className="font-mono text-gold-primary font-bold text-sm">{new Date().toLocaleString('en-LK', { timeZone: 'Asia/Colombo' })}</span>
              </div>
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowConfirm(false)} className="px-4 py-2 text-sm font-bold text-text-muted hover:text-white">Cancel</button>
                <button onClick={handleApprove} disabled={publishing}
                  className="flex items-center gap-2 bg-gold-primary text-black-primary px-6 py-2 text-sm font-bold rounded-sm hover:bg-gold-light disabled:opacity-60">
                  <Save className="h-4 w-4" /> {publishing ? 'Publishing...' : 'Yes, Publish Now'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Fraud Review — reviews flagged schools from the automated scorer
// ─────────────────────────────────────────────────────────────────────────────
function FraudReview() {
  const { user } = useAuth();
  const [schools, setSchools] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [overrides, setOverrides] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState<Record<string, boolean>>({});

  useEffect(() => {
   getDocs(collection(db, 'leaderboard'))
      .then(snap => {
        const flagged = snap.docs
          .filter(d => d.id !== '_summary')
          .map(d => ({ id: d.id, ...d.data() }))
          .filter((s: any) => s.flagged || s.blocked);
        setSchools(flagged);
        setLoading(false);
      })
      .catch(err => { console.error(err); setLoading(false); });
  }, []);

  const refreshSchools = async () => {
    setLoading(true);
    const snap = await getDocs(collection(db, 'leaderboard'));
    const flagged = snap.docs
      .filter(d => d.id !== '_summary')
      .map(d => ({ id: d.id, ...d.data() }))
      .filter((s: any) => s.flagged || s.blocked);
    setSchools(flagged);
    setLoading(false);
  };

  const handleApproveRaw = async (school: any) => {
    setSaving(s => ({ ...s, [school.id]: true }));
    try {
      await updateDoc(doc(db, 'leaderboard', school.id), {
        instagram:  school.raw_instagram ?? school.instagram,
        facebook:   school.raw_facebook  ?? school.facebook,
        linkedin:   school.raw_linkedin  ?? school.linkedin,
        whatsapp:   school.raw_whatsapp  ?? school.whatsapp,
        blocked:    false,
        flagged:    false,
        fraudScore: 0,
        flagReasons: [],
        override:   true,
        overrideBy: user?.email,
        overrideAt: new Date().toISOString(),
        lastUpdated: new Date().toISOString(),
      });
      toast.success(`${school.schoolName} — raw counts approved and published.`);
      createAuditLog(user, 'Fraud Override: Approve Raw', `School: ${school.schoolName}`);
      await refreshSchools();
    } catch (err) {
      toast.error('Failed to approve');
    } finally {
      setSaving(s => ({ ...s, [school.id]: false }));
    }
  };

  const handleManualSave = async (school: any) => {
    const ov = overrides[school.id];
    if (!ov) return;
    setSaving(s => ({ ...s, [school.id]: true }));
    try {
      await updateDoc(doc(db, 'leaderboard', school.id), {
        instagram:  Number(ov.instagram ?? school.instagram),
        facebook:   Number(ov.facebook  ?? school.facebook),
        linkedin:   Number(ov.linkedin  ?? school.linkedin),
        whatsapp:   Number(ov.whatsapp  ?? school.whatsapp),
        blocked:    false,
        flagged:    false,
        fraudScore: 0,
        flagReasons: [],
        override:   true,
        overrideBy: user?.email,
        overrideAt: new Date().toISOString(),
        lastUpdated: new Date().toISOString(),
      });
      toast.success(`${school.schoolName} — manual override saved.`);
      createAuditLog(user, 'Fraud Override: Manual', `School: ${school.schoolName} — values: ${JSON.stringify(ov)}`);
      setOverrides(o => { const n = { ...o }; delete n[school.id]; return n; });
      await refreshSchools();
    } catch (err) {
      toast.error('Failed to save override');
    } finally {
      setSaving(s => ({ ...s, [school.id]: false }));
    }
  };

  const handleKeep = async (school: any) => {
    setSaving(s => ({ ...s, [school.id]: true }));
    try {
      await updateDoc(doc(db, 'leaderboard', school.id), {
        blocked:    false,
        flagged:    true,        // stays flagged but no longer frozen
        fraudScore: school.fraudScore ?? 1,
        override:   false,
        overrideBy: null,
        overrideAt: null,
      });
      toast.success(`${school.schoolName} — unblocked, scores kept.`);
      createAuditLog(user, 'Fraud Override: Keep Current', `School: ${school.schoolName}`);
      await refreshSchools();
    } catch (err) {
      toast.error('Failed');
    } finally {
      setSaving(s => ({ ...s, [school.id]: false }));
    }
  };

  const fraudBadge = (score: number, blocked: boolean) => {
    if (blocked) return <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-red-500/20 text-red-400 border border-red-500/30 rounded-sm">⛔ BLOCKED</span>;
    if (score >= 2) return <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-orange-500/20 text-orange-400 border border-orange-500/30 rounded-sm">🔴 REVIEW</span>;
    return <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-yellow-500/20 text-yellow-400 border border-yellow-500/30 rounded-sm">⚠️ WATCH</span>;
  };

  if (loading) return <div className="text-center py-20 text-gold-primary">Loading Fraud Review...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-serif text-white flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-red-400" /> Fraud Review
          </h2>
          <p className="text-text-muted text-xs mt-1">
            Schools flagged by the automated scorer. Blocked schools are frozen until you act.
          </p>
        </div>
        <button onClick={refreshSchools} className="text-xs text-gold-primary hover:underline">↻ Refresh</button>
      </div>

      {schools.length === 0 ? (
        <div className="text-center py-20 border border-dashed border-border-gold rounded-sm">
          <ShieldCheck className="h-12 w-12 text-green-400/40 mx-auto mb-3" />
          <p className="text-white font-medium mb-1">All Clear</p>
          <p className="text-text-muted text-sm">No flagged or blocked schools right now.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {schools.map(school => {
            const ov = overrides[school.id] || {};
            const isSaving = saving[school.id];
            return (
              <div key={school.id} className={`bg-black-surface border rounded-sm p-5 ${school.blocked ? 'border-red-500/50' : 'border-yellow-500/30'}`}>
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                  <div>
                    <div className="flex items-center gap-3 mb-1">
                      <h3 className="text-white font-bold">{school.schoolName}</h3>
                      {fraudBadge(school.fraudScore ?? 0, school.blocked)}
                    </div>
                    <p className="text-text-muted text-xs">Fraud Score: {school.fraudScore ?? 0}/3</p>
                  </div>
                </div>

                {/* Flag reasons */}
                {school.flagReasons?.length > 0 && (
                  <div className="mb-4 p-3 bg-red-500/5 border border-red-500/20 rounded-sm">
                    <p className="text-xs font-bold text-red-400 uppercase tracking-wider mb-2">Flag Reasons</p>
                    <ul className="space-y-1">
                      {school.flagReasons.map((r: string, i: number) => (
                        <li key={i} className="text-xs text-red-300 font-mono">• {r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Counts comparison */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
                  {['instagram', 'facebook', 'linkedin', 'whatsapp'].map(p => (
                    <div key={p} className="bg-black-primary p-3 rounded-sm border border-border-subtle">
                      <p className="text-[10px] uppercase tracking-wider text-text-muted mb-1 capitalize">{p}</p>
                      <div className="text-xs text-text-secondary mb-0.5">
                        Raw: <span className="text-white font-bold">{(school[`raw_${p}`] ?? school[p] ?? 0).toLocaleString()}</span>
                      </div>
                      <div className="text-xs text-text-secondary">
                        Shown: <span className="text-gold-primary font-bold">{(school[p] ?? 0).toLocaleString()}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Manual override inputs */}
                <div className="mb-4">
                  <p className="text-xs text-text-muted uppercase tracking-wider mb-2">Manual Override Values (optional)</p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {['instagram', 'facebook', 'linkedin', 'whatsapp'].map(p => (
                      <div key={p}>
                        <label className="block text-[10px] text-text-muted mb-1 capitalize">{p}</label>
                        <input
                          type="number"
                          placeholder={String(school[`raw_${p}`] ?? school[p] ?? 0)}
                          value={ov[p] ?? ''}
                          onChange={e => setOverrides(o => ({ ...o, [school.id]: { ...ov, [p]: e.target.value } }))}
                          className="w-full bg-black-primary border border-border-subtle p-2 text-white text-sm rounded-sm focus:border-gold-primary focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => handleApproveRaw(school)}
                    disabled={isSaving}
                    className="flex items-center gap-2 px-4 py-2 bg-green-500/10 border border-green-500/30 text-green-400 text-sm font-bold rounded-sm hover:bg-green-500/20 transition-colors disabled:opacity-50"
                  >
                    <ShieldCheck className="h-4 w-4" /> Approve Raw Counts
                  </button>
                  {Object.keys(ov).length > 0 && (
                    <button
                      onClick={() => handleManualSave(school)}
                      disabled={isSaving}
                      className="flex items-center gap-2 px-4 py-2 bg-gold-primary/10 border border-gold-primary/30 text-gold-primary text-sm font-bold rounded-sm hover:bg-gold-primary/20 transition-colors disabled:opacity-50"
                    >
                      <Save className="h-4 w-4" /> Save Manual Override
                    </button>
                  )}
                  <button
                    onClick={() => handleKeep(school)}
                    disabled={isSaving}
                    className="flex items-center gap-2 px-4 py-2 bg-white/5 border border-white/10 text-text-secondary text-sm rounded-sm hover:bg-white/10 transition-colors disabled:opacity-50"
                  >
                    Keep Current Scores
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
