import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { LogIn, Send, UploadCloud, Link as LinkIcon, CheckCircle, Info, X } from 'lucide-react';
import { collection, doc, getDoc, getDocs, setDoc, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useLocation, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { signInWithGoogle } from '../lib/firebase';
import { uploadToCloudinary } from '../lib/cloudinary';
import toast from 'react-hot-toast';
import { StepProgress } from '../components/ui';
import { logFootprint } from '../lib/footprints';

const DISTRICTS = [
  "Colombo", "Gampaha", "Kalutara", "Kandy", "Matale", "Nuwara Eliya", 
  "Galle", "Matara", "Hambantota", "Jaffna", "Kilinochchi", "Mannar", 
  "Mullaitivu", "Vavuniya", "Trincomalee", "Batticaloa", "Ampara", 
  "Kegalle", "Ratnapura", "Anuradhapura", "Polonnaruwa", "Kurunegala", 
  "Puttalam", "Badulla", "Monaragala"
];

export default function Nominations() {
  const { user, profile } = useAuth();
  const [tab, setTab] = useState<'individual' | 'school'>('individual');
  const [step, setStep] = useState(1);
  const [submittedNominee, setSubmittedNominee] = useState<string | null>(null);
  const [isNominationOpen, setIsNominationOpen] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [availableAwards, setAvailableAwards] = useState<any[]>([]);
  const [loadingAwards, setLoadingAwards] = useState(true);
  
  const location = useLocation();

  useEffect(() => {
     // Settings
     const cachedSettings = sessionStorage.getItem('aissa_settings');
     if (cachedSettings) {
        const data = JSON.parse(cachedSettings);
        if (data.nominationsOpen !== undefined) {
           setIsNominationOpen(data.nominationsOpen && data.nominationDeadline > Date.now());
        }
     } else {
        getDoc(doc(db, 'settings', 'global')).then(snap => {
           if (snap.exists()) {
              const data = snap.data();
              sessionStorage.setItem('aissa_settings', JSON.stringify(data));
              setIsNominationOpen(data.nominationsOpen && data.nominationDeadline > Date.now());
           }
        }).catch(console.error);
     }

     // Awards
     setLoadingAwards(true);
     const cachedAwards = sessionStorage.getItem('aissa_awards');
     
     const processAwards = (d: any[]) => {
        const activeAwards = d.filter((a: any) => a.active !== false);
        setAvailableAwards(activeAwards);
        
        const params = new URLSearchParams(location.search);
        const preselect = params.get('preselect');
        if (preselect) {
           const preselectAward = activeAwards.find((a: any) => a.title === preselect);
           if (preselectAward) {
              if (preselectAward.category === 'school' || preselectAward.category === 'district') setTab('school');
              else setTab('individual');
              setSelectedAwards([preselectAward.title]);
              setAwardSpecificData({
                [preselectAward.title]: { justification: '', achievements: '', evidenceLinks: '', projectTitle: '', projectDesc: '', attendees: '', uploadedFiles: [] }
              });
           }
        }
        setLoadingAwards(false);
     };

     if (cachedAwards) {
        processAwards(JSON.parse(cachedAwards));
     } else {
        getDocs(collection(db, 'awards')).then(snap => {
           const d = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
           sessionStorage.setItem('aissa_awards', JSON.stringify(d));
           processAwards(d);
        }).catch((err) => {
           console.error(err);
           setLoadingAwards(false);
        });
     }
  }, [location.search]);

  // Core Data
  const [baseData, setBaseData] = useState({
    nominatorName: '', email: profile?.email || '', memberId: '', schoolName: profile?.schoolName || '', district: '', phone: profile?.phoneNumber || '',
    presidentName: '', teacherName: '', teacherContact: '', scienceUnionName: '',
    nomineeName: profile?.displayName || '', nomineeSchool: '',
    schoolLogo: '', societyLogo: '', color1: profile?.themeColor || '#D4AF37', color2: '#0A0A0A', color3: '#FFFFFF'
  });

  useEffect(() => {
    if (profile) {
      setBaseData(prev => ({
        ...prev,
        email: prev.email || profile.email || '',
        schoolName: prev.schoolName || profile.schoolName || '',
        phone: prev.phone || profile.phoneNumber || '',
        nomineeName: prev.nomineeName || profile.displayName || '',
        color1: prev.color1 !== '#D4AF37' ? prev.color1 : (profile.themeColor || '#D4AF37')
      }));
    }
  }, [profile]);

  const [selectedAwards, setSelectedAwards] = useState<string[]>([]);
  
  // Award Specific details mapping (Award Name -> Details)
  const [awardSpecificData, setAwardSpecificData] = useState<Record<string, any>>({});

  const handleBaseChange = (e: any) => {
    const newData = { ...baseData, [e.target.name]: e.target.value };
    setBaseData(newData);
    localStorage.setItem('aissa_nom_base', JSON.stringify(newData));
  };

  // Load drafts
  useEffect(() => {
    const baseDraft = localStorage.getItem('aissa_nom_base');
    const selectedDraft = localStorage.getItem('aissa_nom_selected');
    const specificDraft = localStorage.getItem('aissa_nom_specific');
    
    if (baseDraft) setBaseData(prev => ({ ...prev, ...JSON.parse(baseDraft) }));
    if (selectedDraft) setSelectedAwards(JSON.parse(selectedDraft));
    if (specificDraft) setAwardSpecificData(JSON.parse(specificDraft));
  }, []);

  const handleAwardSelection = (award: string) => {
    let newSelected: string[];
    if (selectedAwards.includes(award)) {
      newSelected = selectedAwards.filter(a => a !== award);
      setSelectedAwards(newSelected);
      const newSpecific = { ...awardSpecificData };
      delete newSpecific[award];
      setAwardSpecificData(newSpecific);
    } else {
      newSelected = [...selectedAwards, award];
      setSelectedAwards(newSelected);
      setAwardSpecificData({
        ...awardSpecificData,
        [award]: { justification: '', achievements: '', evidenceLinks: '', projectTitle: '', projectDesc: '', attendees: '', uploadedFiles: [] }
      });
    }
    localStorage.setItem('aissa_nom_selected', JSON.stringify(newSelected));
  };

  const handleAwardSpecificChange = (award: string, field: string, value: any) => {
    const newData = {
      ...awardSpecificData,
      [award]: { ...awardSpecificData[award], [field]: value }
    };
    setAwardSpecificData(newData);
    localStorage.setItem('aissa_nom_specific', JSON.stringify(newData));
  };

const generateEmailHTML = (tab: 'individual' | 'school', baseData: any, selectedAwards: string[], awardSpecificData: Record<string, any>) => {
  // Escape user-controlled strings to prevent HTML injection in email clients
  const htmlEsc = (s: any) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');

  const awardsList = selectedAwards.map(a => `
    <div style="background-color: rgba(255, 255, 255, 0.03); border: 1px solid rgba(212, 175, 55, 0.2); border-radius: 4px; padding: 16px; margin-bottom: 12px;">
      <h3 style="color: #D4AF37; margin: 0 0 8px 0; font-family: 'Outfit', sans-serif; font-size: 16px; text-transform: uppercase; letter-spacing: 1px;">${htmlEsc(a)}</h3>
      ${tab === 'individual' ? `
        <p style="margin: 4px 0; font-size: 14px;"><strong style="color: #C0B090;">Justification:</strong> ${htmlEsc(awardSpecificData[a]?.justification) || 'N/A'}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong style="color: #C0B090;">Specific Achievements:</strong> ${htmlEsc(awardSpecificData[a]?.achievements) || 'None specified'}</p>
      ` : `
        <p style="margin: 4px 0; font-size: 14px;"><strong style="color: #C0B090;">Project/Theme Title:</strong> ${htmlEsc(awardSpecificData[a]?.projectTitle) || 'N/A'}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong style="color: #C0B090;">Description &amp; Impact:</strong> ${htmlEsc(awardSpecificData[a]?.projectDesc) || 'N/A'}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong style="color: #C0B090;">Attendees Involved:</strong> ${htmlEsc(awardSpecificData[a]?.attendees) || 'N/A'}</p>
      `}
      ${awardSpecificData[a]?.evidenceLinks ? `<p style="margin: 8px 0 0 0; font-size: 13px;"><strong style="color: #C0B090;">Evidence Links:</strong> <a href="${htmlEsc(awardSpecificData[a].evidenceLinks)}" target="_blank" style="color: #4A90E2; text-decoration: underline;">${htmlEsc(awardSpecificData[a].evidenceLinks)}</a></p>` : ''}
    </div>
  `).join('');

  const detailRows = tab === 'individual' ? `
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold; width: 180px;">Nominator Name</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.nominatorName)}</td></tr>
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold;">Nominator Email</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.email)}</td></tr>
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold;">AISSA Member ID</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.memberId) || 'N/A'}</td></tr>
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold;">Nominator School</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.schoolName)}</td></tr>
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold;">Nominee Name</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.nomineeName)}</td></tr>
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold;">Nominee School</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.nomineeSchool)}</td></tr>
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold;">District</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.district)}</td></tr>
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold;">Phone</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.phone) || 'N/A'}</td></tr>
  ` : `
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold; width: 180px;">School Name</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.schoolName)}</td></tr>
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold;">Science Union Name</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.scienceUnionName)}</td></tr>
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold;">School Email</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.email)}</td></tr>
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold;">President Name</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.presidentName)}</td></tr>
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold;">Teacher-in-Charge</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.teacherName)}</td></tr>
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold;">Teacher Contact</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.teacherContact) || 'N/A'}</td></tr>
    <tr><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #7A6A4A; font-weight: bold;">District</td><td style="padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); color: #FFFFFF;">${htmlEsc(baseData.district)}</td></tr>
  `;


  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>Nomination Submitted</title>
      </head>
      <body style="background-color: #0A0A0A; color: #E5E5E5; margin: 0; padding: 40px 0; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;">
        <table align="center" border="0" cellpadding="0" cellspacing="0" width="600" style="background-color: #111111; border: 1px solid rgba(212, 175, 55, 0.3); border-radius: 8px; overflow: hidden;">
          <tr>
            <td style="background-color: #0A0A0A; padding: 30px; text-align: center; border-bottom: 1px solid rgba(212, 175, 55, 0.2);">
              <img src="https://awards.aissa.lk/Award.png" alt="AISSA Logo" style="width: 60px; height: 60px; margin-bottom: 15px; display: inline-block;" onError="this.style.display='none'">
              <h1 style="color: #D4AF37; margin: 0; font-size: 24px; letter-spacing: 2px; text-transform: uppercase;">AISSA Awards 2026</h1>
              <p style="color: #7A6A4A; font-size: 11px; text-transform: uppercase; margin: 5px 0 0 0;">Sri Lanka</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 40px 30px;">
              <h2 style="color: #FFFFFF; font-size: 20px; font-weight: normal; margin-top: 0; margin-bottom: 15px;">Nomination Submitted Successfully</h2>
              <p style="color: #C0B090; font-size: 14px; line-height: 1.6; margin-bottom: 30px;">
                Thank you for submitting your nomination/registration for the AISSA Awards 2026. Below are the details of the submission we have recorded. The AISSA crew will review your submission shortly.
              </p>
              <h3 style="color: #D4AF37; font-size: 14px; text-transform: uppercase; letter-spacing: 1.5px; border-bottom: 1px solid rgba(212,175,55,0.3); padding-bottom: 8px; margin-bottom: 15px;">General Details</h3>
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="font-size: 14px; margin-bottom: 35px;">
                ${detailRows}
              </table>
              <h3 style="color: #D4AF37; font-size: 14px; text-transform: uppercase; letter-spacing: 1.5px; border-bottom: 1px solid rgba(212,175,55,0.3); padding-bottom: 8px; margin-bottom: 15px;">Submitted Awards</h3>
              ${awardsList}
            </td>
          </tr>
          <tr>
            <td style="background-color: #0A0A0A; padding: 25px 30px; text-align: center; border-top: 1px solid rgba(255,255,255,0.05); font-size: 11px; color: #7A6A4A;">
              <p style="margin: 0 0 10px 0; text-transform: uppercase; letter-spacing: 1px;">Igniting passion for scientific exploration</p>
              <p style="margin: 0 0 15px 0;">© 2025 All Island Schools Science Association</p>
              <div style="margin-bottom: 15px;">
                <a href="https://aissa.lk" style="color: #D4AF37; margin: 0 8px; font-weight: bold; text-decoration: none;">Main Website</a> | 
                <a href="https://awards.aissa.lk/about" style="color: #D4AF37; margin: 0 8px; font-weight: bold; text-decoration: none;">About & Support</a>
              </div>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;
};

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Client-side rate limiting/throttling
    const lastSubmit = localStorage.getItem('aissa_last_submit');
    if (lastSubmit && (Date.now() - parseInt(lastSubmit) < 60000)) {
       toast.error("Please wait 1 minute before submitting again.");
       return;
    }

    if (!user) {
      toast.error("Please sign in to submit a nomination.");
      return;
    }
    if (selectedAwards.length === 0) {
      toast.error("Please select at least one award.");
      return;
    }
    
    setIsSubmitting(true);
    const loadingToast = toast.loading("Verifying and submitting your nomination...");
    
    try {
      // Spam prevention: Check existing pending nominations
      const q = query(
        collection(db, 'nominations'),
        where('userId', '==', user.uid),
        where('status', '==', 'pending')
      );
      const existingSnaps = await getDocs(q);
      if (existingSnaps.docs.length >= 3) {
        toast.dismiss(loadingToast);
        toast.error("You have reached the maximum limit of 3 pending nominations. Please wait for them to be reviewed.");
        setIsSubmitting(false);
        return;
      }
      
      toast.loading("Submitting your nomination...", { id: loadingToast });
      // Create a separate document for each award selected for easier admin querying natively
      for (const award of selectedAwards) {
        const payload = {
          type: tab,
          awardCategory: award,
          userId: user.uid,
          userEmail: user.email,
          submittedAt: new Date().toISOString(),
          status: 'pending',
          ...baseData,
          details: awardSpecificData[award] || {}
        };
        
        const nomId = `${user.uid}_${Date.now()}`;
        await setDoc(doc(db, 'nominations', nomId), payload);
        
        await logFootprint(user, 'Nomination Submitted', `Award: ${award}, Nominee: ${baseData.nomineeName || baseData.schoolName}`, 'action');
      }

      // Trigger dynamically generated elegant HTML email
      const scriptUrl = (import.meta as any).env.VITE_APPS_SCRIPT_URL as string;
      if (scriptUrl && baseData.email) {
        try {
          const emailHtml = generateEmailHTML(tab, baseData, selectedAwards, awardSpecificData);
          await fetch(scriptUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'text/plain;charset=utf-8',
            },
            body: JSON.stringify({
              action: 'sendEmail',
              email: baseData.email,
              subject: `Submission Recorded - AISSA Awards 2026`,
              htmlBody: emailHtml
            }),
          });
        } catch (emailErr) {
          console.error("Email sending failed:", emailErr);
          // Non-blocking, do not throw or rollback main submission
        }
      }

      toast.success("Nomination submitted successfully!", { id: loadingToast });
      setSubmittedNominee(tab === 'individual' ? (baseData.nomineeName || 'your nominee') : (baseData.schoolName || 'your school'));
      setStep(1);
      // Clear drafts
      localStorage.removeItem('aissa_nom_base');
      localStorage.removeItem('aissa_nom_selected');
      localStorage.removeItem('aissa_nom_specific');
      localStorage.setItem('aissa_last_submit', Date.now().toString());
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to submit nomination. Please try again.", { id: loadingToast });
    } finally {
      setIsSubmitting(false);
    }
  };


  if (!isNominationOpen) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-32 text-center">
        <h2 className="text-3xl font-serif text-white mb-6">Nominations Closed</h2>
        <p className="text-text-secondary mb-8">The deadline for submitting nominations has passed, or the administrative team has paused submissions.</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-32 text-center">
        <h2 className="text-3xl font-serif text-white mb-6">Sign In Required</h2>
        <p className="text-text-secondary mb-8">You must be signed in with your Google account to submit nominations. It acts as your unique profile for tracking.</p>
        <button 
          onClick={signInWithGoogle}
          className="mx-auto flex items-center justify-center gap-2 bg-gold-primary text-black-primary font-bold py-3 px-8 rounded-sm hover:bg-gold-light transition-colors"
        >
          Sign in with Google <LogIn className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (submittedNominee) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center max-w-md"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 200, delay: 0.2 }}
            className="w-20 h-20 rounded-full bg-green-900/30 border-2 border-green-500/50 flex items-center justify-center mx-auto mb-6"
          >
            <CheckCircle className="w-10 h-10 text-green-400" />
          </motion.div>
          <h2 className="text-3xl font-serif font-bold text-white mb-3">Nomination Submitted!</h2>
          <p className="text-text-muted mb-2">Thank you for nominating</p>
          <p className="text-gold-primary text-xl font-bold mb-2">{submittedNominee}</p>
          <p className="text-text-muted text-sm mb-8">Your submission has been received and will be reviewed by the AISSA team.</p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link to="/leaderboard" className="px-6 py-3 bg-gold-primary text-black-primary font-bold rounded-sm hover:bg-gold-light transition-colors text-center">
              View Leaderboard
            </Link>
            <button
              onClick={() => {
                setSubmittedNominee(null);
                setBaseData({
                  nominatorName: '', email: '', memberId: '', schoolName: '', district: '', phone: '', presidentName: '', teacherName: '', teacherContact: '', scienceUnionName: '', nomineeName: '', nomineeSchool: '', schoolLogo: '', societyLogo: '', color1: '#D4AF37', color2: '#0A0A0A', color3: '#FFFFFF'
                });
                setSelectedAwards([]);
                setAwardSpecificData({});
              }}
              className="px-6 py-3 border border-border-gold text-text-secondary hover:text-white hover:border-gold-primary rounded-sm transition-colors"
            >
              Submit Another
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-16">
      <div className="text-center mb-12">
        <h1 className="text-4xl md:text-5xl font-bold font-serif mb-6">Nominations Portal</h1>
        <p className="text-text-secondary max-w-2xl mx-auto">
          Officially recognize the outstanding individuals, projects, and science unions across Sri Lanka.
        </p>
      </div>

      <div className="flex border-b border-border-gold mb-12">
        <button 
          className={`flex-1 py-4 text-center font-medium font-serif text-lg transition-colors ${tab === 'individual' ? 'text-gold-primary border-b-2 border-gold-primary bg-gold-primary/5' : 'text-text-muted hover:text-white hover:bg-white/5'}`}
          onClick={() => { setTab('individual'); setSelectedAwards([]); setStep(1); }}
        >
          Individual Awards
        </button>
        <button 
          className={`flex-1 py-4 text-center font-medium font-serif text-lg transition-colors ${tab === 'school' ? 'text-gold-primary border-b-2 border-gold-primary bg-gold-primary/5' : 'text-text-muted hover:text-white hover:bg-white/5'}`}
          onClick={() => { setTab('school'); setSelectedAwards([]); setStep(1); }}
        >
          School Awards
        </button>
      </div>

      {/* Progress Bar */}
      <div className="max-w-2xl mx-auto mb-16">
        <StepProgress 
          currentStep={step} 
          totalSteps={3} 
          labels={['General Info', 'Select Awards', 'Specific Details']} 
        />
      </div>

      <form onSubmit={handleSubmit} className="space-y-12 relative mt-16 min-h-[400px]">
        
        {step === 1 && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-500">
            {/* Section 1: Basic Info */}
        <div className="bg-black-card p-8 border border-border-gold rounded-sm shadow-xl">
          <h3 className="text-xl font-serif text-gold-primary border-b border-border-gold pb-4 mb-6">
            Section 1 — {tab === 'individual' ? 'Nominator Information' : 'School Information'}
          </h3>
          <div className="grid md:grid-cols-2 gap-6">
            {tab === 'individual' ? (
              <>
                <Input label="Full Name *" name="nominatorName" value={baseData.nominatorName} onChange={handleBaseChange} required />
                <Input label="Email *" type="email" name="email" value={baseData.email} onChange={handleBaseChange} required />
                <Input label="AISSA Member ID (If applicable)" name="memberId" value={baseData.memberId} onChange={handleBaseChange} />
                <Input label="School Name *" name="schoolName" value={baseData.schoolName} onChange={handleBaseChange} required />
                <Input label="Nominee Full Name *" name="nomineeName" value={baseData.nomineeName} onChange={handleBaseChange} required />
                <Input label="Nominee School *" name="nomineeSchool" value={baseData.nomineeSchool} onChange={handleBaseChange} required />
              </>
            ) : (
              <>
                <Input label="School Name *" name="schoolName" value={baseData.schoolName} onChange={handleBaseChange} required />
                <Input label="Science Union Name *" name="scienceUnionName" value={baseData.scienceUnionName} onChange={handleBaseChange} required />
                <Input label="School Email *" type="email" name="email" value={baseData.email} onChange={handleBaseChange} required />
                <Input label="President Name *" name="presidentName" value={baseData.presidentName} onChange={handleBaseChange} required />
                <Input label="Teacher-in-Charge Name *" name="teacherName" value={baseData.teacherName} onChange={handleBaseChange} required />
                <Input label="Teacher Contact" name="teacherContact" value={baseData.teacherContact} onChange={handleBaseChange} />
                
                {/* Branding options for leaderboard */}
                <div className="md:col-span-2 mt-4 pt-4 border-t border-border-gold">
                  <h4 className="text-sm font-bold text-white mb-4 uppercase tracking-widest">Optional Branding (For Leaderboard)</h4>
                  <div className="grid md:grid-cols-2 gap-6 mb-4">
                    <SingleImageUploader 
                       label="School Logo" 
                       value={baseData.schoolLogo} 
                       onChange={(url) => setBaseData({ ...baseData, schoolLogo: url })} 
                    />
                    <SingleImageUploader 
                       label="Society/Union Logo" 
                       value={baseData.societyLogo} 
                       onChange={(url) => setBaseData({ ...baseData, societyLogo: url })} 
                    />
                  </div>
                  <div className="flex flex-wrap gap-4 items-center">
                    <label className="text-sm text-text-secondary w-full sm:w-auto">Theme Colors (Max 3):</label>
                    <div className="flex gap-4">
                      <input type="color" name="color1" value={baseData.color1} onChange={handleBaseChange} className="bg-transparent border-none cursor-pointer w-8 h-8 rounded-full overflow-hidden" />
                      <input type="color" name="color2" value={baseData.color2} onChange={handleBaseChange} className="bg-transparent border-none cursor-pointer w-8 h-8 rounded-full overflow-hidden" />
                      <input type="color" name="color3" value={baseData.color3} onChange={handleBaseChange} className="bg-transparent border-none cursor-pointer w-8 h-8 rounded-full overflow-hidden" />
                    </div>
                  </div>
                </div>
              </>
            )}
            
            <div className="flex flex-col md:col-span-2">
              <label className="mb-2 text-sm text-text-secondary">District *</label>
              <select name="district" value={baseData.district} onChange={handleBaseChange} required className="bg-black-surface border border-border-gold rounded-sm p-3 text-white focus:outline-none focus:border-gold-primary">
                <option value="">Select District</option>
                {DISTRICTS.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            
            {tab === 'individual' && <div className="md:col-span-2"><Input label="Phone Number" name="phone" value={baseData.phone} onChange={handleBaseChange} /></div>}
          </div>
          <div className="flex justify-end mt-8 border-t border-border-gold/30 pt-6">
            <button type="button" onClick={() => {
               if (tab === 'individual' && (!baseData.nominatorName || !baseData.email || !baseData.schoolName || !baseData.nomineeName || !baseData.nomineeSchool || !baseData.district)) {
                  toast.error("Please fill all required fields in this step.");
                  return;
               }
               if (tab === 'school' && (!baseData.schoolName || !baseData.scienceUnionName || !baseData.email || !baseData.presidentName || !baseData.teacherName || !baseData.district)) {
                  toast.error("Please fill all required fields in this step.");
                  return;
               }
               setStep(2);
            }} className="px-8 py-3 bg-gold-primary text-black-primary font-bold rounded-sm hover:bg-gold-light transition-all shadow-[0_0_20px_rgba(212,175,55,0.2)] hover:shadow-[0_0_30px_rgba(212,175,55,0.4)]">
               Next Step →
            </button>
          </div>
        </div>
        </div>
        )}

        {step === 2 && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-500">
        {/* Section 2: Award Selection */}
        <div className="bg-black-card p-8 border border-border-gold rounded-sm shadow-xl">
          <h3 className="text-xl font-serif text-gold-primary border-b border-border-gold pb-4 mb-6">
            Section 2 — Selecting Awards
          </h3>
          <p className="text-text-secondary mb-4 text-sm">Select one or more awards you are applying for. You will need to provide specific details for each selected award below.</p>
          
          <div className="max-h-96 overflow-y-auto pr-4 scrollbar-thin space-y-6">
            {loadingAwards ? (
              <div className="text-center text-text-muted py-8">Loading awards...</div>
            ) : tab === 'individual' ? (
              <>
                {availableAwards.some(a => a.category === 'individual-aissa' || a.category === 'individual') && (
                   <div>
                     <h4 className="text-sm font-bold text-gold-primary uppercase tracking-widest mb-3 border-b border-border-gold pb-2">AISSA Category</h4>
                     <div className="grid md:grid-cols-2 gap-3">
                       {availableAwards.filter(a => a.category === 'individual-aissa' || a.category === 'individual').map(a => (
                         <label key={a.title} className="flex items-start gap-3 p-3 border border-border-gold rounded-sm cursor-pointer hover:bg-black-surface hover:border-gold-primary transition-colors">
                           <input 
                             type="checkbox" 
                             checked={selectedAwards.includes(a.title)}
                             onChange={() => handleAwardSelection(a.title)}
                             className="mt-1 w-4 h-4 accent-gold-primary bg-black-primary border-border-gold rounded-sm"
                           />
                           <span className={`text-sm ${selectedAwards.includes(a.title) ? 'text-gold-primary font-medium' : 'text-white'}`}>{a.title}</span>
                         </label>
                       ))}
                     </div>
                   </div>
                )}
                {availableAwards.some(a => a.category === 'individual-school') && (
                   <div>
                     <h4 className="text-sm font-bold text-gold-primary uppercase tracking-widest mb-3 border-b border-border-gold pb-2">School Category</h4>
                     <div className="grid md:grid-cols-2 gap-3">
                       {availableAwards.filter(a => a.category === 'individual-school').map(a => (
                         <label key={a.title} className="flex items-start gap-3 p-3 border border-border-gold rounded-sm cursor-pointer hover:bg-black-surface hover:border-gold-primary transition-colors">
                           <input 
                             type="checkbox" 
                             checked={selectedAwards.includes(a.title)}
                             onChange={() => handleAwardSelection(a.title)}
                             className="mt-1 w-4 h-4 accent-gold-primary bg-black-primary border-border-gold rounded-sm"
                           />
                           <span className={`text-sm ${selectedAwards.includes(a.title) ? 'text-gold-primary font-medium' : 'text-white'}`}>{a.title}</span>
                         </label>
                       ))}
                     </div>
                   </div>
                )}
              </>
            ) : (
              <div className="grid md:grid-cols-2 gap-3">
                {availableAwards.filter(a => !a.category?.startsWith('individual') && a.category !== 'individual').map(a => (
                  <label key={a.title} className="flex items-start gap-3 p-3 border border-border-gold rounded-sm cursor-pointer hover:bg-black-surface hover:border-gold-primary transition-colors">
                    <input 
                      type="checkbox" 
                      checked={selectedAwards.includes(a.title)}
                      onChange={() => handleAwardSelection(a.title)}
                      className="mt-1 w-4 h-4 accent-gold-primary bg-black-primary border-border-gold rounded-sm"
                    />
                    <span className={`text-sm ${selectedAwards.includes(a.title) ? 'text-gold-primary font-medium' : 'text-white'}`}>{a.title}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-between items-center mt-8 border-t border-border-gold/30 pt-6">
            <button type="button" onClick={() => setStep(1)} className="px-8 py-3 border border-border-gold text-white font-bold rounded-sm hover:bg-white/5 transition-colors">
               ← Back
            </button>
            <button type="button" onClick={() => {
               if (selectedAwards.length === 0) {
                  toast.error("Please select at least one award to proceed.");
                  return;
               }
               
               // Validate AISSA ID requirement
               const requiresAissaId = selectedAwards.some(title => {
                  const award = availableAwards.find(a => a.title === title);
                  return award && (award.category === 'individual-aissa' || award.category === 'individual');
               });
               
               if (requiresAissaId && !baseData.memberId) {
                  toast.error("You must provide an AISSA Member ID in Step 1 to apply for AISSA Category awards.");
                  setStep(1);
                  return;
               }
               
               setStep(3);
            }} className="px-8 py-3 bg-gold-primary text-black-primary font-bold rounded-sm hover:bg-gold-light transition-all shadow-[0_0_20px_rgba(212,175,55,0.2)] hover:shadow-[0_0_30px_rgba(212,175,55,0.4)]">
               Next Step →
            </button>
          </div>
        </div>
        </div>
        )}

        {step === 3 && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-500 space-y-12">
        {/* Dynamic Sections per Award */}
        {selectedAwards.map(award => (
          <div key={award} className="bg-black-card p-8 border border-gold-primary/50 relative overflow-hidden rounded-sm shadow-[0_0_15px_rgba(212,175,55,0.05)]">
            <div className="absolute top-0 left-0 w-1 h-full bg-gold-primary"></div>
            <h3 className="text-xl font-serif text-white border-b border-border-gold pb-4 mb-6 flex justify-between items-center">
              <span>{award} Details</span>
              <button type="button" onClick={() => handleAwardSelection(award)} className="text-text-muted hover:text-red-400 text-sm font-sans uppercase tracking-wider">Remove</button>
            </h3>
            
            <div className="space-y-6">
              {tab === 'individual' ? (
                <>
                  <TextArea label="Why does this person deserve this specific award? *" value={awardSpecificData[award]?.justification} onChange={(e: any) => handleAwardSpecificChange(award, 'justification', e.target.value)} required />
                  <TextArea label="Specific Achievements for this category" value={awardSpecificData[award]?.achievements} onChange={(e: any) => handleAwardSpecificChange(award, 'achievements', e.target.value)} />
                </>
              ) : (
                <>
                  <Input label="Project/Theme Title" value={awardSpecificData[award]?.projectTitle} onChange={(e: any) => handleAwardSpecificChange(award, 'projectTitle', e.target.value)} />
                  <TextArea label="Description & Impact *" value={awardSpecificData[award]?.projectDesc} onChange={(e: any) => handleAwardSpecificChange(award, 'projectDesc', e.target.value)} required />
                  <div className="grid md:grid-cols-2 gap-6">
                    <Input label="Number of Attendees/Involved" type="number" value={awardSpecificData[award]?.attendees} onChange={(e: any) => handleAwardSpecificChange(award, 'attendees', e.target.value)} />
                  </div>
                </>
              )}
              
              <Input label="Evidence Links (Drive, Social Media, etc. - comma separated)" value={awardSpecificData[award]?.evidenceLinks} onChange={(e: any) => handleAwardSpecificChange(award, 'evidenceLinks', e.target.value)} />
              
              <FileUploader 
                files={awardSpecificData[award]?.uploadedFiles || []} 
                onFilesChange={(newFiles) => handleAwardSpecificChange(award, 'uploadedFiles', newFiles)} 
              />
            </div>
          </div>
        ))}

        {/* Section 5: Declaration */}
        <div className="bg-black-card p-8 border border-border-gold rounded-sm shadow-xl">
          <h3 className="text-xl font-serif text-gold-primary border-b border-border-gold pb-4 mb-6">
            Declaration
          </h3>
          <div className="space-y-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" required className="mt-1 w-4 h-4 accent-gold-primary bg-black-surface border-border-gold rounded-sm" />
              <span className="text-sm text-text-secondary">I confirm all information provided is accurate and authentic.</span>
            </label>
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" required className="mt-1 w-4 h-4 accent-gold-primary bg-black-surface border-border-gold rounded-sm" />
              <span className="text-sm text-text-secondary">I understand that false nominations will lead to disqualification.</span>
            </label>
            {tab === 'school' && (
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" required className="mt-1 w-4 h-4 accent-gold-primary bg-black-surface border-border-gold rounded-sm" />
                <span className="text-sm text-text-secondary">All information is certified by the Teacher-in-Charge.</span>
              </label>
            )}
          </div>
        </div>

        <div className="flex justify-between items-center sticky bottom-8 bg-black-primary/90 backdrop-blur-md p-4 rounded-sm border border-border-gold shadow-2xl z-20">
          <button type="button" onClick={() => setStep(2)} className="px-8 py-3 border border-border-gold text-white font-bold rounded-sm hover:bg-white/5 transition-colors">
             ← Back
          </button>
          <button type="submit" disabled={isSubmitting} className={`flex items-center gap-2 px-8 py-4 font-bold rounded-sm transition-all shadow-[0_0_20px_rgba(212,175,55,0.3)] hover:shadow-[0_0_30px_rgba(212,175,55,0.5)] ${!isSubmitting ? 'bg-gold-primary text-black-primary hover:bg-gold-light' : 'bg-black-surface text-text-muted cursor-not-allowed shadow-none'}`}>
            {isSubmitting ? 'Submitting...' : `Submit Nomination ${selectedAwards.length > 0 ? `(${selectedAwards.length})` : ''}`} <Send className="h-5 w-5" />
          </button>
        </div>
        
        </div>
        )}

      </form>
    </div>
  );
}

function Input({ label, ...props }: any) {
  return (
    <div className="flex flex-col">
      <label className="mb-2 text-sm text-text-secondary">{label}</label>
      <input 
        className="bg-black-surface border border-border-gold rounded-sm p-3 text-white focus:outline-none focus:border-gold-primary transition-colors"
        {...props} 
      />
    </div>
  );
}

function TextArea({ label, ...props }: any) {
  return (
    <div className="flex flex-col">
      <label className="mb-2 text-sm text-text-secondary">{label}</label>
      <textarea 
        rows={4}
        className="bg-black-surface border border-border-gold rounded-sm p-3 text-white focus:outline-none focus:border-gold-primary transition-colors resize-y"
        {...props} 
      />
    </div>
  );
}

function FileUploader({ files = [], onFilesChange }: { files: any[], onFilesChange: (files: any[]) => void }) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const toBase64 = (file: File) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const selectedFiles = Array.from(e.target.files) as File[];
    
    // Validate file sizes and types before uploading
    const MAX_MB = 10;
    for (const file of selectedFiles) {
      if (file.size > MAX_MB * 1024 * 1024) {
        toast.error(`File ${file.name} is too large. Maximum size is ${MAX_MB}MB.`);
        e.target.value = '';
        return;
      }
      
      const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
      if (!allowedTypes.includes(file.type) && !file.type.startsWith('image/')) {
        toast.error(`File ${file.name} has an unsupported format. Please upload PDF or image files.`);
        e.target.value = '';
        return;
      }
    }

    setUploading(true);
    const newFiles = [...files];
    const scriptUrl = (import.meta as any).env.VITE_APPS_SCRIPT_URL as string;

    if (!scriptUrl) {
      toast.error("Missing Google Apps Script URL. Please set VITE_APPS_SCRIPT_URL in your environment.");
      setUploading(false);
      return;
    }
    
    try {
      for (const file of selectedFiles) {
        const isImage = file.type.startsWith('image/');

        if (isImage) {
          // Upload images to Cloudinary (free tier, no backend needed)
          const result = await uploadToCloudinary(file, 'nominations', (pct) => setProgress(pct));
          if (result.success) {
            newFiles.push({ name: file.name, url: result.url });
          } else {
            throw new Error(result.error || 'Image upload failed');
          }
        } else {
          // Upload non-images to Google Drive via Apps Script
          const base64Str = await toBase64(file);
          const base64Data = base64Str.split('base64,')[1];
          const response = await fetch(scriptUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'text/plain;charset=utf-8',
            },
            body: JSON.stringify({
              filename: `${Date.now()}_${file.name}`,
              mimeType: file.type,
              data: base64Data
            }),
          });

          if (!response.ok) throw new Error(`Google Drive upload failed (HTTP ${response.status}). Make sure Apps Script URL is correct.`);
          
          const result = await response.json().catch(() => {
             throw new Error("Failed to parse response from Google Apps Script.");
          });
          
          if (result.status === 'success') {
            newFiles.push({ name: file.name, url: result.url });
            setProgress(100);
          } else {
            throw new Error(result.message || "Apps Script rejected the upload.");
          }
        }
      }
      onFilesChange(newFiles);
    } catch (error: any) {
      console.error("Upload error details:", error);
      toast.error(`Upload failed: ${error.message}\nIf using Google Drive, check your Apps Script deployment and permissions.`);
    } finally {
      setTimeout(() => {
        setUploading(false);
        setProgress(0);
      }, 500);
      e.target.value = ''; // reset input
    }
  };

  const removeFile = (idx: number) => {
    const newFiles = [...files];
    newFiles.splice(idx, 1);
    onFilesChange(newFiles);
  };

  return (
    <div className="mt-4">
      <div className="relative p-6 bg-black-surface border border-border-gold border-dashed rounded-sm text-center hover:border-gold-primary transition-colors">
        <input 
           type="file" 
           multiple 
           onChange={handleFileChange} 
           disabled={uploading}
           className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed" 
        />
        <div className="flex flex-col items-center gap-2">
           <UploadCloud className="w-8 h-8 text-gold-primary/80" />
           {uploading ? (
             <span className="text-sm font-bold text-gold-primary">Uploading... {Math.round(progress)}%</span>
           ) : (
             <>
               <span className="block text-sm text-gold-primary font-medium">Drag & Drop or Click to Upload Supporting Documents</span>
               <span className="text-xs text-text-muted">PDF or Images up to 10MB limit</span>
             </>
           )}
        </div>
      </div>
      
      {files.length > 0 && (
        <div className="mt-4 space-y-2">
          {files.map((file, idx) => (
            <div key={idx} className="flex items-center justify-between bg-black-primary border border-border-subtle p-2 px-3 rounded-sm">
              <a href={file.url} target="_blank" rel="noreferrer" className="text-sm text-blue-400 hover:underline truncate max-w-[80%]">
                {file.name}
              </a>
              <button type="button" onClick={() => removeFile(idx)} className="text-text-muted hover:text-red-400">
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SingleImageUploader({ label, value, onChange }: { label: string, value: string, onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false);
  
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    
    if (!file.type.startsWith('image/')) {
       toast.error('Please upload an image file.');
       e.target.value = '';
       return;
    }
    
    setUploading(true);
    try {
       const result = await uploadToCloudinary(file, 'nominations');
       if (result.success) {
          onChange(result.url);
       } else {
          toast.error('Failed to upload image.');
       }
    } catch (err) {
       console.error(err);
       toast.error('Failed to upload image.');
    } finally {
       setUploading(false);
       e.target.value = '';
    }
  };

  return (
    <div className="flex flex-col">
      <label className="mb-2 text-sm text-text-secondary">{label}</label>
      {value ? (
        <div className="relative w-full h-32 border border-border-gold rounded-sm group overflow-hidden">
           <img src={value} alt={label} className="w-full h-full object-contain bg-black-surface p-2" />
           <button 
             type="button" 
             onClick={() => onChange('')} 
             className="absolute top-2 right-2 bg-red-500/80 text-white rounded-full w-6 h-6 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
           >
              <X className="w-3 h-3" />
           </button>
        </div>
      ) : (
        <div className="relative w-full h-32 bg-black-surface border border-border-gold border-dashed rounded-sm hover:border-gold-primary transition-colors flex flex-col items-center justify-center cursor-pointer">
           <input 
             type="file" 
             accept="image/*" 
             onChange={handleFileChange} 
             disabled={uploading}
             className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed" 
           />
           <UploadCloud className="w-6 h-6 text-gold-primary/80 mb-2" />
           <span className="text-xs text-gold-primary font-medium">{uploading ? 'Uploading...' : 'Drag & Drop or Click'}</span>
        </div>
      )}
    </div>
  );
}
