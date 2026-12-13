import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, doc, getDoc, setDoc, updateDoc, increment, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle, ChevronRight, Award, Loader2, X, Star } from 'lucide-react';
import toast from 'react-hot-toast';

const AWARD_CATEGORY = 'Most Popular Science Day of the Year';

type Step = 'token' | 'details' | 'vote' | 'success';

interface Nominee {
  id: string;
  schoolName?: string;
  nomineeName?: string;
  scienceUnionName?: string;
  district?: string;
}

export default function Vote() {
  const [step, setStep] = useState<Step>('token');
  const [token, setToken] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [tokenData, setTokenData] = useState<any>(null);
  const [validating, setValidating] = useState(false);
  const [voterName, setVoterName] = useState('');
  const [voterSchool, setVoterSchool] = useState('');
  const [nominees, setNominees] = useState<Nominee[]>([]);
  const [selectedNominee, setSelectedNominee] = useState<Nominee | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadingNominees, setLoadingNominees] = useState(false);
  const [votedSchoolName, setVotedSchoolName] = useState('');

  // Load nominees
  useEffect(() => {
    const loadNominees = async () => {
      setLoadingNominees(true);
      try {
        const q = query(
          collection(db, 'nominations'),
          where('awardCategory', '==', AWARD_CATEGORY),
          where('status', '==', 'approved')
        );
        const snap = await getDocs(q);
        const fetched: Nominee[] = snap.docs.map(d => {
          const data = d.data();
          return {
            id: d.id,
            schoolName: data.schoolName,
            nomineeName: data.nomineeName,
            scienceUnionName: data.scienceUnionName,
          };
        });

        const deduped: Nominee[] = [];
        const seenKeys = new Set<string>();
        fetched.forEach(nom => {
          // Use same normalization as LiveVoting: trim+toLowerCase on schoolName or nomineeName
          const key = String(nom.schoolName || nom.nomineeName || nom.id).trim().toLowerCase();
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            deduped.push(nom);
          }
        });

        setNominees(deduped);
      } catch (err) {
        console.error("Failed to load nominees:", err);
      } finally {
        setLoadingNominees(false);
      }
    };
    loadNominees();
  }, []);

  // ── Step 1: Validate Token ──────────────────────────────────────────────────
  const handleValidateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tokenInput.trim().toUpperCase();
    if (!cleaned) return;
    setValidating(true);
    try {
      const tokenDoc = await getDoc(doc(db, 'tokens', cleaned));
      if (!tokenDoc.exists()) {
        toast.error('Token not found. Please check your token number and try again.');
        setValidating(false);
        return;
      }
      const data = tokenDoc.data();
      if (data.used) {
        toast.error('This token has already been used to vote. Each token can only vote once.');
        setValidating(false);
        return;
      }
      setToken(cleaned);
      setTokenData(data);
      setVoterSchool(data.schoolName || '');
      setStep('details');
    } catch (err) {
      toast.error('Could not validate token. Please try again.');
    } finally {
      setValidating(false);
    }
  };

  // ── Step 3: Submit Vote ─────────────────────────────────────────────────────
  const handleSubmitVote = async () => {
    if (!selectedNominee || !token) return;
    setSubmitting(true);

    // Use the same key as LiveVoting: normalized school name
    const voteKey = String(selectedNominee.schoolName || selectedNominee.nomineeName || selectedNominee.id).trim().toLowerCase();

    try {
      const batch = writeBatch(db);

      // 1. Write the vote record
      batch.set(doc(db, 'votes', token), {
        votedFor: voteKey,
        votedForName: selectedNominee.schoolName || selectedNominee.nomineeName || selectedNominee.id,
        voterName: voterName.trim() || 'Anonymous',
        voterSchool: voterSchool.trim() || 'Unknown',
        tokenData,
        votedAt: serverTimestamp(),
      });

      // 2. Mark token as used
      batch.update(doc(db, 'tokens', token), { used: true, usedAt: serverTimestamp() });

      // 3. Increment vote counter — key MUST match what LiveVoting uses
      batch.set(
        doc(db, 'scienceDayVotes', voteKey),
        {
          schoolName: selectedNominee.schoolName || selectedNominee.nomineeName || 'Unknown',
          scienceUnionName: selectedNominee.scienceUnionName || '',
          count: increment(1),
        },
        { merge: true }
      );

      await batch.commit();

      setVotedSchoolName(selectedNominee.schoolName || selectedNominee.nomineeName || 'Unknown');
      setStep('success');
    } catch (err: any) {
      if (err?.code === 'already-exists' || err?.code === 'permission-denied') {
        toast.error('This token has already been used.');
      } else {
        toast.error('Failed to submit vote. Please try again.');
      }
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      {/* Brand */}
      <div className="text-center mb-8">
        <p className="text-gold-primary/60 text-[10px] uppercase tracking-[0.3em] mb-2">AISSA Awards 2026</p>
        <h1 className="text-3xl font-serif font-bold text-white">
          Most Popular <span className="text-gold-primary">Science Day</span>
        </h1>
        <p className="text-text-muted text-sm mt-2">Cast your vote below</p>
      </div>

      {/* Step indicator */}
      {step !== 'success' && (
        <div className="flex items-center gap-2 mb-10">
          {(['token', 'details', 'vote'] as Step[]).map((s, i) => (
            <React.Fragment key={s}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border transition-all ${
                step === s
                  ? 'bg-gold-primary text-black-primary border-gold-primary'
                  : ['details', 'vote'].indexOf(step) > i
                  ? 'bg-gold-primary/20 text-gold-primary border-gold-primary/40'
                  : 'bg-black-surface text-text-muted border-border-gold/30'
              }`}>
                {i + 1}
              </div>
              {i < 2 && <div className={`h-px w-8 transition-colors ${['details', 'vote'].indexOf(step) > i ? 'bg-gold-primary/40' : 'bg-border-gold/20'}`} />}
            </React.Fragment>
          ))}
        </div>
      )}

      <div className="w-full max-w-md">
        <AnimatePresence mode="wait">

          {/* ── Step 1: Token ─────────────────────────────────────────────── */}
          {step === 'token' && (
            <motion.div key="token" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}>
              <div className="bg-black-card border border-border-gold rounded-sm p-6">
                <h2 className="text-lg font-bold text-white mb-1">Enter Your Token</h2>
                <p className="text-text-muted text-sm mb-5">
                  Your token number is printed on your registration badge (e.g. <span className="font-mono text-gold-primary">A-4923</span>).
                </p>
                <form onSubmit={handleValidateToken} className="space-y-4">
                  <input
                    type="text"
                    inputMode="text"
                    placeholder="e.g. A-4923"
                    value={tokenInput}
                    onChange={e => {
                      let val = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
                      // Remove any existing dashes to reformat cleanly
                      val = val.replace(/-/g, '');
                      
                      if (val.length > 0) {
                        // Extract first English letter
                        const letter = val.charAt(0).replace(/[^A-Z]/g, '');
                        // Extract up to 4 digits following the letter
                        const digits = val.substring(1).replace(/[^0-9]/g, '').substring(0, 4);
                        
                        if (letter) {
                          val = digits.length > 0 ? `${letter}-${digits}` : `${letter}-`;
                        } else {
                          val = digits; // If somehow starts with digit
                        }
                      }
                      
                      setTokenInput(val);
                    }}
                    className="w-full bg-black-surface border border-border-gold rounded-sm px-4 py-3 text-white font-mono text-lg text-center tracking-widest focus:outline-none focus:border-gold-primary transition-colors"
                    maxLength={6}
                    autoComplete="off"
                    autoFocus
                    required
                  />
                  <button
                    type="submit"
                    disabled={validating || !tokenInput.trim()}
                    className="w-full flex items-center justify-center gap-2 bg-gold-primary text-black-primary font-bold py-3 rounded-sm disabled:opacity-50 hover:bg-gold-light transition-colors"
                  >
                    {validating ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronRight className="w-4 h-4" />}
                    {validating ? 'Validating…' : 'Continue'}
                  </button>
                </form>
              </div>
            </motion.div>
          )}

          {/* ── Step 2: Details ──────────────────────────────────────────── */}
          {step === 'details' && (
            <motion.div key="details" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}>
              <div className="bg-black-card border border-border-gold rounded-sm p-6">
                <div className="flex items-center justify-between mb-1">
                  <h2 className="text-lg font-bold text-white">Your Details</h2>
                  <span className="text-[10px] text-gold-primary font-mono bg-gold-primary/10 border border-gold-primary/20 px-2 py-0.5 rounded">{token}</span>
                </div>
                <p className="text-text-muted text-sm mb-5">Tell us a little about yourself. (Optional)</p>
                <div className="space-y-3 mb-5">
                  <div>
                    <label className="text-xs text-text-muted uppercase tracking-wider mb-1.5 block">Your Name</label>
                    <input
                      type="text"
                      placeholder="Full name"
                      value={voterName}
                      onChange={e => setVoterName(e.target.value)}
                      className="w-full bg-black-surface border border-border-gold rounded-sm px-4 py-2.5 text-white text-sm focus:outline-none focus:border-gold-primary transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-text-muted uppercase tracking-wider mb-1.5 block">Your School</label>
                    <div className="w-full bg-black-surface/50 border border-border-gold/40 rounded-sm px-4 py-2.5 text-white text-sm cursor-default select-none">
                      {tokenData?.schoolName || <span className="text-text-muted italic">Not specified</span>}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setStep('vote')}
                  className="w-full flex items-center justify-center gap-2 bg-gold-primary text-black-primary font-bold py-3 rounded-sm hover:bg-gold-light transition-colors"
                >
                  <ChevronRight className="w-4 h-4" /> Choose who to vote for
                </button>
                <button
                  onClick={() => setStep('token')}
                  className="w-full text-center text-xs text-text-muted mt-3 hover:text-white transition-colors"
                >
                  ← Back
                </button>
              </div>
            </motion.div>
          )}

          {/* ── Step 3: Vote ─────────────────────────────────────────────── */}
          {step === 'vote' && (
            <motion.div key="vote" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}>
              <div className="bg-black-card border border-border-gold rounded-sm p-6">
                <div className="flex items-center justify-between mb-1">
                  <h2 className="text-lg font-bold text-white">Cast Your Vote</h2>
                  <span className="text-[10px] text-gold-primary font-mono bg-gold-primary/10 border border-gold-primary/20 px-2 py-0.5 rounded">{token}</span>
                </div>
                <p className="text-text-muted text-sm mb-5">
                  Select the school whose Science Day you want to vote for.
                </p>

                {loadingNominees ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="w-6 h-6 text-gold-primary animate-spin" />
                  </div>
                ) : (
                  <div className="space-y-2 mb-5 max-h-80 overflow-y-auto pr-1">
                    {nominees.map(n => (
                      <button
                        key={n.id}
                        onClick={() => setSelectedNominee(n)}
                        className={`w-full flex items-center gap-3 p-3.5 rounded-sm border text-left transition-all ${
                          selectedNominee?.id === n.id
                            ? 'border-gold-primary bg-gold-primary/10 text-white'
                            : 'border-border-gold/30 bg-black-surface text-text-muted hover:border-gold-primary/40 hover:text-white'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          {n.scienceUnionName ? (
                            <>
                              <div className="font-bold text-base text-gold-primary truncate">{n.scienceUnionName}</div>
                              <div className="text-xs text-text-muted/70 truncate">{n.schoolName}</div>
                            </>
                          ) : (
                            <div className="font-bold text-base truncate">{n.schoolName}</div>
                          )}
                          {n.district && <div className="text-[10px] opacity-40 mt-0.5">{n.district}</div>}
                        </div>
                        {selectedNominee?.id === n.id && (
                          <CheckCircle className="w-5 h-5 text-gold-primary flex-shrink-0 ml-auto" />
                        )}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  onClick={handleSubmitVote}
                  disabled={!selectedNominee || submitting}
                  className="w-full flex items-center justify-center gap-2 bg-gold-primary text-black-primary font-bold py-3 rounded-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gold-light transition-colors"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Star className="w-4 h-4" />}
                  {submitting ? 'Submitting…' : selectedNominee ? `Vote for ${selectedNominee.scienceUnionName || selectedNominee.schoolName}` : 'Select a school to vote'}
                </button>
                <button
                  onClick={() => setStep('details')}
                  className="w-full text-center text-xs text-text-muted mt-3 hover:text-white transition-colors"
                >
                  ← Back
                </button>
              </div>
            </motion.div>
          )}

          {/* ── Step 4: Success ───────────────────────────────────────────── */}
          {step === 'success' && (
            <motion.div key="success" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', bounce: 0.4 }}>
              <div className="bg-black-card border border-gold-primary/40 rounded-sm p-8 text-center">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.2, type: 'spring', bounce: 0.5 }}
                  className="w-20 h-20 rounded-full bg-gold-primary/10 border-2 border-gold-primary flex items-center justify-center mx-auto mb-6"
                >
                  <CheckCircle className="w-10 h-10 text-gold-primary" />
                </motion.div>
                <h2 className="text-2xl font-serif font-bold text-white mb-3">Vote Cast! 🎉</h2>
                <p className="text-text-muted text-sm mb-2">
                  You voted for
                </p>
                <p className="text-gold-primary font-bold text-lg mb-6">{votedSchoolName}</p>
                <p className="text-text-muted text-xs">
                  Thank you for participating in AISSA Awards 2026!<br />
                  Your token <span className="font-mono text-gold-primary">{token}</span> has been recorded.
                </p>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </div>
    </div>
  );
}
