import React, { useState, useEffect, useRef } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, Star, MapPin, RefreshCw } from 'lucide-react';

const AWARD_CATEGORY = 'Most Popular Science Day of the Year';

interface Nominee {
  id: string;
  schoolName: string;
  scienceUnionName?: string;
  district?: string;
  votes: number;
}

// Medal colors for top 3
const MEDAL = ['#FFD700', '#C0C0C0', '#CD7F32'];

export default function LiveVoting() {
  const [nominees, setNominees] = useState<Nominee[]>([]);
  const [voteMap, setVoteMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Step 1: Load approved nominations for "Most Popular Science Day of the Year"
  useEffect(() => {
    const q = query(
      collection(db, 'nominations'),
      where('awardCategory', '==', AWARD_CATEGORY),
      where('status', '==', 'approved')
    );

    const unsub = onSnapshot(q, (snap) => {
      // Deduplicate by schoolName — if same school is nominated multiple times, merge
      const schoolMap: Record<string, Nominee> = {};
      snap.forEach((d) => {
        const data = d.data();
        const key = (data.schoolName || data.nomineeName || d.id).trim().toLowerCase();
        if (!schoolMap[key]) {
          schoolMap[key] = {
            id: key,
            schoolName: data.schoolName || data.nomineeName || 'Unknown School',
            scienceUnionName: data.scienceUnionName || '',
            district: data.district || '',
            votes: 0,
          };
        }
      });

      const list = Object.values(schoolMap);
      setNominees(list);
      setLoading(false);
    });

    return () => unsub();
  }, []);

  // Step 2: Listen to real-time vote counts from scienceDayVotes collection
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'scienceDayVotes'), (snap) => {
      const map: Record<string, number> = {};
      snap.forEach((d) => {
        map[d.id] = d.data().count || 0;
      });
      setVoteMap(map);
      setLastUpdated(new Date());
    });
    return () => unsub();
  }, []);

  // Merge votes into nominees and sort
  const ranked = [...nominees]
    .map((n) => ({ ...n, votes: voteMap[n.id] || 0 }))
    .sort((a, b) => b.votes - a.votes);

  const maxVotes = Math.max(...ranked.map((n) => n.votes), 1);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-12 h-12 border-4 border-gold-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-12">
      {/* Header */}
      <div className="text-center mb-14">
        <p className="text-gold-primary/60 text-xs uppercase tracking-[0.3em] mb-3">AISSA Awards 2026</p>
        <h1 className="text-4xl md:text-5xl font-serif text-white font-bold mb-3">
          Most Popular{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-gold-primary to-amber-300">
            Science Day
          </span>
        </h1>
        <p className="text-text-muted text-sm">Live voting progress • Updates in real-time</p>

        {lastUpdated && (
          <div className="flex items-center justify-center gap-1.5 mt-4 text-[10px] text-text-muted/60 uppercase tracking-widest">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            Last updated {lastUpdated.toLocaleTimeString('en-LK', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
        )}
      </div>

      {nominees.length === 0 ? (
        <div className="text-center py-20 text-text-muted">
          <Star className="w-12 h-12 mx-auto mb-4 opacity-20" />
          <p className="text-sm">No approved nominees yet for this category.</p>
        </div>
      ) : (
        <AnimatePresence>
          <div className="space-y-5">
            {ranked.map((school, index) => {
              const percentage = maxVotes > 0 ? (school.votes / maxVotes) * 100 : 0;
              const medal = MEDAL[index] ?? null;

              return (
                <motion.div
                  key={school.id}
                  layout
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.07, duration: 0.4 }}
                  className="relative bg-black-surface border border-border-gold/50 rounded-sm overflow-hidden hover:border-gold-primary/40 transition-colors"
                >
                  {/* Rank glow for top 3 */}
                  {medal && (
                    <div
                      className="absolute inset-0 opacity-5 pointer-events-none"
                      style={{ background: `radial-gradient(ellipse at left, ${medal}, transparent 70%)` }}
                    />
                  )}

                  <div className="p-5">
                    <div className="flex items-center justify-between gap-4 mb-3">
                      {/* Left: rank + info */}
                      <div className="flex items-center gap-4 min-w-0">
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 font-black text-sm border"
                          style={
                            medal
                              ? { background: `${medal}22`, borderColor: medal, color: medal }
                              : { background: 'rgba(255,255,255,0.05)', borderColor: 'rgba(255,255,255,0.1)', color: '#888' }
                          }
                        >
                          {index + 1}
                        </div>

                        <div className="min-w-0">
                          {school.scienceUnionName ? (
                            <>
                              <h3 className="text-gold-primary font-bold text-base leading-tight truncate">
                                {school.scienceUnionName}
                              </h3>
                              <div className="text-text-muted/70 text-xs truncate mt-0.5">{school.schoolName}</div>
                            </>
                          ) : (
                            <h3 className="text-white font-bold text-base leading-tight truncate">
                              {school.schoolName}
                            </h3>
                          )}
                          {school.district && (
                            <span className="flex items-center gap-1 text-text-muted/60 text-[10px] mt-0.5">
                              <MapPin className="w-3 h-3" /> {school.district}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right: vote count */}
                      <div className="flex-shrink-0 text-right">
                        <div
                          className="text-2xl font-black font-mono"
                          style={{ color: medal ?? '#D4AF37' }}
                        >
                          {school.votes.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-text-muted uppercase tracking-wider">votes</div>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="h-2 bg-black-primary rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${percentage}%` }}
                        transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full rounded-full relative overflow-hidden"
                        style={{
                          background: medal
                            ? `linear-gradient(90deg, ${medal}88, ${medal})`
                            : 'linear-gradient(90deg, rgba(212,175,55,0.4), rgba(212,175,55,0.8))',
                        }}
                      >
                        <div className="absolute inset-0 bg-white/10 animate-pulse" />
                      </motion.div>
                    </div>

                    {percentage > 0 && (
                      <div className="text-right text-[10px] text-text-muted/50 mt-1">
                        {percentage.toFixed(1)}%
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </AnimatePresence>
      )}

      <p className="text-center text-xs text-text-muted/40 mt-12">
        Showing approved nominations · AISSA Awards 2026
      </p>
    </div>
  );
}
