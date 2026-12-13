import React, { useState, useEffect } from 'react';
import { Trophy, Star, Medal, Crown } from 'lucide-react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db, getSettings } from '../lib/firebase';
import { SkeletonCard, ScrollReveal } from '../components/ui';
import { motion } from 'framer-motion';

const CATEGORY_CONFIG: Record<string, { label: string; color: string; border: string; bg: string }> = {
  'individual-aissa':  { label: 'Individual — AISSA',  color: 'text-gold-primary',  border: 'border-gold-primary/40',  bg: 'bg-gold-primary/5' },
  'individual-school': { label: 'Individual — School', color: 'text-gold-primary',  border: 'border-gold-primary/40',  bg: 'bg-gold-primary/5' },
  'individual':        { label: 'Individual',          color: 'text-gold-primary',  border: 'border-gold-primary/40',  bg: 'bg-gold-primary/5' },
  'school':            { label: 'School',              color: 'text-cyan-400',       border: 'border-cyan-500/40',      bg: 'bg-cyan-500/5' },
  'district':          { label: 'District',            color: 'text-amber-400',      border: 'border-amber-500/40',     bg: 'bg-amber-500/5' },
  'special':           { label: 'Special',             color: 'text-purple-400',     border: 'border-purple-500/40',    bg: 'bg-purple-500/5' },
};

const CATEGORY_ORDER = ['individual-aissa', 'individual-school', 'individual', 'school', 'district', 'special'];

export default function Winners() {
  const [winners, setWinners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(false);
  const [year, setYear] = useState<string>('2026');

  useEffect(() => {
    const checkVisibilityAndFetch = async () => {
      try {
        // Use shared settings cache — 0 reads if visited recently
        const data = await getSettings();
        if (data.awardYear) setYear(String(data.awardYear));
        if (data.winnersVisible) {
          setVisible(true);
          // Cache winners list in sessionStorage with 5-minute TTL
          const cached = sessionStorage.getItem('aissa_winners');
          const cacheTime = sessionStorage.getItem('aissa_winners_time');
          const isCacheValid = cacheTime && (Date.now() - parseInt(cacheTime) < 5 * 60 * 1000);

          if (cached && isCacheValid) {
            setWinners(JSON.parse(cached));
          } else {
            const winnersSnap = await getDocs(query(collection(db, 'nominations'), where('status', '==', 'winner')));
            const winnersList = winnersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setWinners(winnersList);
            sessionStorage.setItem('aissa_winners', JSON.stringify(winnersList));
            sessionStorage.setItem('aissa_winners_time', Date.now().toString());
          }
        }
        setLoading(false);
      } catch (err) {
        console.error(err);
        setLoading(false);
      }
    };
    checkVisibilityAndFetch();
  }, []);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20">
        <div className="text-center mb-16">
          <div className="h-10 bg-white/5 w-64 mx-auto mb-4 animate-pulse rounded-sm" />
          <div className="h-1 w-24 bg-gold-primary mx-auto mb-8" />
        </div>
        <div className="grid md:grid-cols-3 gap-8">
          {[1, 2, 3].map(i => <SkeletonCard key={i} height="h-80" />)}
        </div>
      </div>
    );
  }

  if (!visible) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center text-center px-4">
        <div className="relative mb-6">
          <img src="/Award.png" alt="Award" className="h-24 w-24 object-contain opacity-30 grayscale mx-auto" onError={e => e.currentTarget.style.display = 'none'} />
        </div>
        <h2 className="text-3xl font-serif text-white mb-4">Winners Announcement Soon</h2>
        <p className="text-text-muted max-w-md">The results are being finalized. Stay tuned for the official AISSA Awards {year} announcement!</p>
      </div>
    );
  }

  // Group winners by category
  const grouped: Record<string, any[]> = {};
  for (const winner of winners) {
    const cat = winner.awardCategory || winner.category || 'special';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(winner);
  }

  const orderedCategories = [
    ...CATEGORY_ORDER.filter(c => grouped[c]?.length),
    ...Object.keys(grouped).filter(c => !CATEGORY_ORDER.includes(c)),
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-20">
      {/* Page Header */}
      <div className="text-center mb-20 relative">
        <motion.div initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 }}>
          <img
            src="/Award.png"
            alt="Award"
            className="h-20 w-20 object-contain mx-auto mb-6 drop-shadow-[0_0_20px_rgba(212,175,55,0.6)]"
            onError={e => e.currentTarget.style.display = 'none'}
          />
        </motion.div>
        <h1 className="text-5xl md:text-6xl font-bold font-serif text-white mb-4">The Hall of Fame</h1>
        <div className="h-1 w-32 bg-gold-primary mx-auto mb-6" />
        <p className="text-gold-light/60 uppercase tracking-[0.3em] text-sm">AISSA Awards {year} Winners</p>
      </div>

      {winners.length === 0 ? (
        <div className="text-center py-20 bg-black-card border border-border-gold border-dashed rounded-sm">
          <img src="/Award.png" alt="Award" className="h-12 w-12 object-contain mx-auto mb-4 opacity-20 grayscale" onError={e => e.currentTarget.style.display = 'none'} />
          <p className="text-text-muted">No winners have been announced yet.</p>
        </div>
      ) : (
        <div className="space-y-16">
          {orderedCategories.map((category, catIdx) => {
            const config = CATEGORY_CONFIG[category] || CATEGORY_CONFIG['special'];
            const categoryWinners = grouped[category];

            return (
              <ScrollReveal key={category} delay={catIdx * 0.1}>
                {/* Category Section Header */}
                <div className="flex items-center gap-4 mb-8">
                  <div className={`h-px flex-grow ${config.border.replace('border-', 'bg-').replace('/40', '/30')}`} />
                  <div className={`flex items-center gap-2 px-4 py-2 rounded-sm border ${config.border} ${config.bg}`}>
                    <Trophy className={`h-4 w-4 ${config.color}`} />
                    <span className={`text-xs font-bold uppercase tracking-widest ${config.color}`}>{config.label}</span>
                  </div>
                  <div className={`h-px flex-grow ${config.border.replace('border-', 'bg-').replace('/40', '/30')}`} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {categoryWinners.map((winner: any, idx: number) => (
                    <ScrollReveal
                      key={winner.id}
                      delay={idx * 0.08}
                      className={`bg-black-card border ${config.border} p-6 rounded-sm relative group hover:shadow-[0_0_30px_rgba(212,175,55,0.08)] transition-all duration-500 overflow-hidden`}
                    >
                      {/* Shimmer background on hover */}
                      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none"
                        style={{
                          background: 'linear-gradient(135deg, transparent 0%, rgba(212,175,55,0.03) 50%, transparent 100%)',
                          backgroundSize: '200% 200%',
                          animation: 'shimmer 2s linear infinite',
                        }}
                      />

                      {/* Decorative star watermark */}
                      <div className="absolute -top-6 -right-6 opacity-[0.04] group-hover:opacity-[0.08] transition-opacity duration-500">
                        <Star className="w-28 h-28 text-gold-primary" />
                      </div>

                      <div className="flex flex-col items-center text-center relative z-10">
                        {/* Photo */}
                        <div className="mb-5 relative">
                          <div className="w-24 h-24 rounded-full border-2 border-gold-primary/50 p-0.5 bg-black-surface group-hover:border-gold-primary transition-colors duration-300">
                            <img
                              src={winner.schoolLogo || winner.nomineePhoto || `https://ui-avatars.com/api/?name=${encodeURIComponent(winner.nomineeName || winner.schoolName || 'W')}&background=1A1A1A&color=D4AF37&size=96`}
                              alt="Winner"
                              className="w-full h-full object-cover rounded-full"
                            />
                          </div>
                          <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
                            className="absolute -top-1 -right-1 text-gold-primary"
                          >
                            <Crown className="w-5 h-5 fill-gold-primary drop-shadow-[0_0_6px_rgba(212,175,55,0.6)]" />
                          </motion.div>
                        </div>

                        {/* Award title */}
                        {winner.awardCategory && (
                          <div className={`mb-3 text-[10px] uppercase tracking-widest font-bold px-3 py-1 rounded-full border ${config.border} ${config.bg} ${config.color}`}>
                            {winner.awardCategory}
                          </div>
                        )}

                        <h3 className="text-xl font-bold text-white mb-1 leading-tight">{winner.nomineeName || winner.schoolName}</h3>
                        {winner.district && (
                          <p className="text-xs text-text-muted uppercase tracking-wider mb-4">{winner.district}</p>
                        )}

                        {(winner.details?.justification || winner.details?.projectTitle) && (
                          <p className="text-xs text-text-secondary leading-relaxed mb-4 line-clamp-3">
                            {winner.details?.projectTitle || winner.details?.justification}
                          </p>
                        )}

                        <div className="w-full pt-4 border-t border-white/5">
                          <div className="flex items-center justify-center gap-2 text-gold-primary">
                            <Medal className="w-4 h-4" />
                            <span className="text-xs font-bold uppercase tracking-widest">Official {year} Winner</span>
                          </div>
                        </div>
                      </div>
                    </ScrollReveal>
                  ))}
                </div>
              </ScrollReveal>
            );
          })}
        </div>
      )}

      {/* Background decoration */}
      <div className="fixed top-0 left-0 w-full h-full pointer-events-none z-[-1] opacity-15">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-gold-primary/10 rounded-full blur-[120px]" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-gold-primary/5 rounded-full blur-[120px]" />
      </div>
    </div>
  );
}
