import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Instagram, Facebook, MessageCircle, Linkedin, MapPin, ExternalLink, Search, Crown, RefreshCw, X, Map as MapIcon, Heart, Share2 } from 'lucide-react';
import SriLankaMap, { AISSA_DISTRICT_MAP, SL_DISTRICT_TO_AISSA } from '../components/SriLankaMap';
import { collection, doc, onSnapshot, getDocsFromCache, getDocs, getDoc } from 'firebase/firestore';
import { db, getSettings } from '../lib/firebase';
import { SkeletonCard, ScrollReveal } from '../components/ui';
import { motion } from 'framer-motion';

// Always display timestamps in Sri Lanka Standard Time (IST, UTC+5:30)
const formatSriLankaTime = (isoString: string): string => {
  if (!isoString) return 'N/A';
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return 'N/A';
  return date.toLocaleString('en-LK', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

// ── Feature #2: timeAgo helper ─────────────────────────────────────────────
function timeAgo(isoString: string): string {
  if (!isoString) return '';
  const diff = (Date.now() - new Date(isoString).getTime()) / 1000;
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min${Math.floor(diff / 60) !== 1 ? 's' : ''} ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} hour${Math.floor(diff / 3600) !== 1 ? 's' : ''} ago`;
  return formatSriLankaTime(isoString);
}

// ── Feature #1: Animated number hook ─────────────────────────────────────
function useAnimatedNumber(target: number, duration = 600): number {
  const [current, setCurrent] = useState(target);
  const prevRef = useRef(target);
  const rafRef = useRef<number | null>(null);
  useEffect(() => {
    const start = prevRef.current;
    const end = target;
    if (start === end) return;
    const startTime = performance.now();
    const animate = (now: number) => {
      const elapsed = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const val = Math.round(start + (end - start) * eased);
      setCurrent(val);
      if (elapsed < 1) rafRef.current = requestAnimationFrame(animate);
      else prevRef.current = end;
    };
    rafRef.current = requestAnimationFrame(animate);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [target, duration]);
  return current;
}

interface SchoolData {
  id: string;
  schoolName: string;
  district: string;
  societyTheme: string;
  postLink: string;
  instagram: number;
  facebook: number;
  whatsapp: number;
  linkedin: number;
  schoolLogo?: string;
  societyLogo?: string;
  themeColors?: string[];
  lastUpdated: string;
}

interface DeltaEntry {
  instagram: number;
  facebook: number;
  whatsapp: number;
  linkedin: number;
}

function computeDeltasFromBaseline(schools: SchoolData[], baseline: Record<string, DeltaEntry>): Map<string, DeltaEntry> {
  const map = new Map<string, DeltaEntry>();
  for (const school of schools) {
    const base = baseline[school.id];
    if (base) {
      const entry: DeltaEntry = {
        instagram: (school.instagram || 0) - (base.instagram || 0),
        facebook:  (school.facebook  || 0) - (base.facebook  || 0),
        whatsapp:  (school.whatsapp  || 0) - (base.whatsapp  || 0),
        linkedin:  (school.linkedin  || 0) - (base.linkedin  || 0),
      };
      // Only include if any platform actually changed
      if (entry.instagram !== 0 || entry.facebook !== 0 || entry.whatsapp !== 0 || entry.linkedin !== 0) {
        map.set(school.id, entry);
      }
    }
  }
  return map;
}

// ── SocialStat with animated number ──────────────────────────────────────
function SocialStat({ icon, value, label, color }: {
  icon: React.ReactNode;
  value: number;
  label: string;
  color: string;
}) {
  const animated = useAnimatedNumber(value || 0);
  return (
    <div className="flex flex-col items-center min-w-[48px]">
      <div className={`flex items-center gap-1 ${color} mb-0.5`}>
        {icon}
        <span className="font-bold text-sm">{animated.toLocaleString()}</span>
      </div>
      <span className="text-[9px] uppercase tracking-wider text-text-muted">{label}</span>
    </div>
  );
}

// ── Feature #8: SchoolCard component (hooks can't be inside .map()) ───────
interface SchoolCardProps {
  item: SchoolData & { globalRank: number };
  index: number;
  mySchoolId: string;
  setMySchoolId: (id: string) => void;
  showDelta: boolean;
  deltas: Map<string, DeltaEntry>;
  sortBy: string;
  topScore: number;
  weights: { instagram: number; facebook: number; whatsapp: number; linkedin: number };
  getScore: (item: SchoolData, sortType: string, w?: any) => number;
  setSelectedSchool: (school: any) => void;
  isTopMover: boolean;
}

function SchoolCard({
  item,
  index,
  mySchoolId,
  setMySchoolId,
  showDelta,
  deltas,
  sortBy,
  topScore,
  weights,
  getScore,
  setSelectedSchool,
  isTopMover,
}: SchoolCardProps) {
  const score = getScore(item, sortBy);
  const animatedScore = useAnimatedNumber(score);
  const percent = Math.max(5, (score / topScore) * 100);
  const rank = item.globalRank;
  const isFirst = rank === 1;
  const isMySchool = item.id === mySchoolId;
  const hasColors = item.themeColors && item.themeColors.length > 0;
  const bgGradient = hasColors
    ? `linear-gradient(135deg, ${item.themeColors![0]}20, transparent 60%)`
    : '';
  const barGradient = hasColors
    ? `linear-gradient(to right, ${item.themeColors![0]}, ${item.themeColors![1] || item.themeColors![0]}80)`
    : '';

  const delta = deltas.get(item.id);
  let scoreDelta = 0;
  if (delta) {
    if (sortBy === 'instagram') scoreDelta = delta.instagram;
    else if (sortBy === 'facebook') scoreDelta = delta.facebook;
    else if (sortBy === 'whatsapp') scoreDelta = delta.whatsapp;
    else if (sortBy === 'linkedin') scoreDelta = delta.linkedin;
    else {
      scoreDelta = (delta.instagram * weights.instagram) +
                   (delta.facebook * weights.facebook) +
                   (delta.whatsapp * weights.whatsapp) +
                   (delta.linkedin * weights.linkedin);
    }
  }

  const handleHeartClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const newId = isMySchool ? '' : item.id;
    setMySchoolId(newId);
    if (newId) localStorage.setItem('aissa_mySchool', newId);
    else localStorage.removeItem('aissa_mySchool');
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.05 }}
      className={`relative bg-black-surface/80 backdrop-blur-sm rounded-sm p-4 border transition-all duration-300 hover:shadow-[0_0_15px_rgba(212,175,55,0.15)] hover:bg-black-surface cursor-pointer group ${
        isMySchool
          ? 'ring-2 ring-gold-primary/50 border-gold-primary/60'
          : isFirst
          ? 'border-gold-primary/50 bg-gradient-to-r from-gold-primary/5 to-transparent'
          : 'border-border-gold'
      }`}
      onClick={() => setSelectedSchool(item)}
      style={bgGradient ? { backgroundImage: bgGradient } : {}}
    >
      {/* Progress bar */}
      <div className="absolute top-0 left-0 h-[2px] bg-white/5 w-full" />
      <div
        className={`absolute top-0 left-0 h-[2px] transition-all duration-1000 ease-out ${!hasColors ? 'bg-gold-primary' : ''}`}
        style={{ width: `${percent}%`, backgroundImage: barGradient }}
      />

      {/* Feature #8: Heart button */}
      <button
        onClick={handleHeartClick}
        title={isMySchool ? 'Your School' : 'Mark as my school'}
        className={`absolute top-2 right-2 z-20 p-1.5 rounded-full transition-all duration-200 ${
          isMySchool
            ? 'opacity-100 bg-gold-primary/10'
            : 'opacity-100 md:opacity-0 md:group-hover:opacity-100 bg-black/30'
        }`}
      >
        <Heart
          className={`h-3.5 w-3.5 transition-colors ${
            isMySchool ? 'text-gold-primary fill-gold-primary' : 'text-white/60'
          }`}
        />
      </button>

      <div className="flex flex-col xl:flex-row xl:items-center gap-4 relative z-10">
        {/* Left: rank + school info */}
        <div className="flex items-center gap-3 flex-grow min-w-0">
          {/* Rank Badge */}
          <div className="flex-shrink-0 w-12 h-12 rounded-full bg-black-primary/80 border border-gold-primary/30 flex items-center justify-center text-center">
            {rank === 1 ? <span className="text-xl font-serif font-black text-gold-primary">#1</span>
              : rank === 2 ? <span className="text-lg font-serif font-bold text-gray-300">#2</span>
              : rank === 3 ? <span className="text-lg font-serif font-bold text-amber-600">#3</span>
              : <span className="text-base font-serif text-white/40">#{rank}</span>}
          </div>

          {/* Logos + Info */}
          <div className="flex items-center gap-3 flex-grow min-w-0">
            <div className="flex-shrink-0 flex -space-x-2">
              <img
                src={item.schoolLogo || `https://ui-avatars.com/api/?name=${encodeURIComponent(item.schoolName)}&background=1a1a1a&color=D4AF37&size=40`}
                alt="School"
                className="w-9 h-9 rounded-full object-cover border-2 border-black-primary bg-black-surface"
              />
              {item.societyLogo && (
                <img
                  src={item.societyLogo}
                  alt="Society"
                  className="w-9 h-9 rounded-full object-cover border-2 border-black-primary bg-white"
                />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-white tracking-tight leading-tight truncate">{item.schoolName}</h3>
                {rank === 1 && (
                  <span className="text-[9px] uppercase tracking-widest bg-gold-primary text-black-primary font-bold px-2 py-0.5 rounded-sm hidden sm:inline-block flex-shrink-0">Leading</span>
                )}
                {/* Feature #25: Top Mover badge */}
                {isTopMover && (
                  <span className="text-[9px] uppercase tracking-widest bg-orange-500/20 border border-orange-500/40 text-orange-400 font-bold px-2 py-0.5 rounded-sm hidden sm:inline-block flex-shrink-0">
                    🔥 Top Mover
                  </span>
                )}
                {/* Feature #8: My school badge */}
                {isMySchool && (
                  <span className="text-[9px] uppercase tracking-widest bg-gold-primary/10 border border-gold-primary/30 text-gold-primary font-bold px-2 py-0.5 rounded-sm hidden sm:inline-block flex-shrink-0">
                    ❤️ My School
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-text-secondary">
                <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {item.district}</span>
                {item.societyTheme && (
                  <span className="px-1.5 py-0.5 bg-black-primary/50 rounded-sm border border-white/10 text-white/70 truncate max-w-[160px]">{item.societyTheme}</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: stats + score + CTA */}
        <div className="flex flex-wrap items-center gap-3 xl:flex-nowrap xl:ml-auto">
          {/* Social Stats */}
          <div className="flex items-center gap-3 bg-black-primary/60 backdrop-blur-md p-2.5 rounded-md border border-white/5">
            <SocialStat icon={<Instagram className="h-3.5 w-3.5" />} value={item.instagram} label="IG" color="text-pink-500" />
            <SocialStat icon={<Facebook className="h-3.5 w-3.5" />} value={item.facebook} label="FB" color="text-blue-400" />
            <SocialStat icon={<MessageCircle className="h-3.5 w-3.5" />} value={item.whatsapp} label="WA" color="text-green-400" />
            <SocialStat icon={<Linkedin className="h-3.5 w-3.5" />} value={item.linkedin} label="LI" color="text-blue-300" />
          </div>

          {/* Combined score — animated */}
          <div className="text-center px-3 border-l border-white/10 md:ml-0 ml-auto">
            <div className={`text-xl font-black ${rank === 1 ? 'text-gold-primary' : 'text-white'}`}>
              {animatedScore.toLocaleString()}
            </div>
            <div className="text-[9px] text-text-muted uppercase tracking-[0.15em]">Score</div>
            {/* Feature #7: total delta */}
            {showDelta && scoreDelta !== 0 && (
              <div className={`text-[10px] font-bold mt-0.5 ${
                scoreDelta > 0 ? 'text-green-400' : 'text-red-400'
              }`}>
                {scoreDelta > 0 ? '▲' : '▼'} {Math.abs(Math.round(scoreDelta)).toLocaleString()}
              </div>
            )}
          </div>

          {/* Vote CTA */}
          {item.postLink && (
            <a
              href={item.postLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="flex items-center justify-center gap-2 px-4 py-2.5 border border-gold-primary/40 hover:border-gold-primary text-gold-primary bg-black-primary hover:bg-gold-primary hover:text-black-primary transition-all duration-200 rounded-sm group font-bold text-sm uppercase tracking-wider whitespace-nowrap"
            >
              <ExternalLink className="h-4 w-4" />
              <span>Vote Now</span>
            </a>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function Podium({ topSchools, weights }: { topSchools: (SchoolData & { globalRank: number })[], weights: any }) {
  if (topSchools.length === 0) return null;

  const podiumOrder = [
    topSchools[1], // 2nd
    topSchools[0], // 1st
    topSchools[2], // 3rd
  ].filter(Boolean);

  const medalColors: Record<number, { border: string; badge: string; text: string; glow: string }> = {
    1: { border: 'border-gold-primary', badge: 'bg-gold-primary text-black-primary', text: 'text-gold-primary', glow: 'shadow-[0_0_60px_rgba(212,175,55,0.2)]' },
    2: { border: 'border-gray-400/60', badge: 'bg-gray-400 text-black-primary', text: 'text-gray-300', glow: '' },
    3: { border: 'border-amber-700/60', badge: 'bg-amber-700 text-white', text: 'text-amber-600', glow: '' },
  };

  return (
    <div className="flex flex-col md:flex-row items-end justify-center gap-4 mb-20 px-4">
      {podiumOrder.map((school, i) => {
        const isFirst = school.globalRank === 1;
        const colors = medalColors[school.globalRank] || medalColors[3];
        const score = ((school.instagram || 0) * (weights.instagram || 1)) +
                      ((school.facebook || 0) * (weights.facebook || 1)) +
                      ((school.whatsapp || 0) * (weights.whatsapp || 1)) +
                      ((school.linkedin || 0) * (weights.linkedin || 1));

        return (
          <ScrollReveal
            key={school.id}
            className={`flex flex-col items-center w-full md:w-64 group relative ${isFirst ? 'order-1 md:order-2 z-20' : school.globalRank === 2 ? 'order-2 md:order-1 z-10' : 'order-3 z-10'}`}
            delay={i * 0.15}
          >
            {isFirst && (
              <motion.div
                initial={{ scale: 0, rotate: -20 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 200, delay: 0.4 }}
                className="mb-2"
              >
                <Crown className="h-8 w-8 text-gold-primary fill-gold-primary drop-shadow-[0_0_12px_rgba(212,175,55,0.8)]" />
              </motion.div>
            )}

            <div className={`w-full bg-black-card border rounded-sm p-5 flex flex-col items-center transition-all duration-500 hover:-translate-y-2 ${
              isFirst ? 'min-h-[22rem] ' + colors.border + ' ' + colors.glow + ' podium-glow'
              : school.globalRank === 2 ? 'min-h-[18rem] ' + colors.border
              : 'min-h-[16rem] ' + colors.border
            }`}>
              <div className="relative mb-3">
                <div className={`w-20 h-20 rounded-full overflow-hidden border-2 p-0.5 ${colors.border} bg-black-surface`}>
                  <img
                    src={school.schoolLogo || `https://ui-avatars.com/api/?name=${encodeURIComponent(school.schoolName)}&background=1a1a1a&color=D4AF37`}
                    alt="School Logo"
                    className="w-full h-full object-cover rounded-full"
                  />
                </div>
                {school.societyLogo && (
                  <div className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full border-2 border-black-primary overflow-hidden bg-white">
                    <img src={school.societyLogo} alt="Society Logo" className="w-full h-full object-cover" />
                  </div>
                )}
                {!school.societyLogo && (
                  <div className={`absolute -bottom-2 -right-2 w-8 h-8 rounded-full flex items-center justify-center font-black text-sm border-2 border-black-primary ${colors.badge}`}>
                    {school.globalRank}
                  </div>
                )}
              </div>

              {/* Name / district / theme — flex-1 so score always sits at bottom */}
              <div className="flex-1 flex flex-col items-center w-full">
                <h3 className="text-base font-bold text-white text-center line-clamp-2 mb-1 leading-tight">{school.schoolName}</h3>
                <p className="text-[10px] text-text-muted uppercase tracking-widest mb-1">{school.district}</p>
                <p className="text-[9px] text-text-muted/60 italic text-center truncate w-full">{school.societyTheme}</p>
              </div>

              <div className="mt-3 w-full text-center">
                <div className={`text-2xl font-black ${colors.text}`}>
                  {score.toLocaleString()}
                </div>
                <div className="text-[8px] text-text-muted uppercase tracking-[0.2em]">Score</div>
              </div>
            </div>

            {/* Podium Base */}
            <div className={`w-full mt-2 rounded-full opacity-30 blur-md ${
              isFirst ? 'h-4 bg-gold-primary' : school.globalRank === 2 ? 'h-2 bg-gray-400' : 'h-1 bg-amber-700'
            }`} />
          </ScrollReveal>
        );
      })}
    </div>
  );
}

export default function Leaderboard() {
  const [data, setData] = useState<SchoolData[]>([]);
  const [weights, setWeights] = useState({ instagram: 1, facebook: 1, whatsapp: 1, linkedin: 1 });
  const [sortBy, setSortBy] = useState<'instagram' | 'facebook' | 'whatsapp' | 'linkedin' | 'combined'>('combined');
  const [districtFilter, setDistrictFilter] = useState<string | null>(null);
  const [showMapModal, setShowMapModal] = useState(false);
  const [hoveredAissaDistrict, setHoveredAissaDistrict] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [lastUpdated, setLastUpdated] = useState('');
  const [loading, setLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [selectedSchool, setSelectedSchool] = useState<any>(null);

  // Feature #7: Vote delta state — now read from _summary.deltaBaseline (persistent)
  const [deltas, setDeltas] = useState<Map<string, DeltaEntry>>(new Map());
  const [showDelta, setShowDelta] = useState(false);

  // Feature #8: My school state
  const [mySchoolId, setMySchoolId] = useState(() => localStorage.getItem('aissa_mySchool') || '');
  const mySchoolRef = useRef<HTMLDivElement | null>(null);

  // Feature #2: timeAgo state
  const [timeAgoText, setTimeAgoText] = useState('');

  // Manual refresh state
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshCooldown, setRefreshCooldown] = useState(0); // seconds remaining
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Feature #2: update timeAgo every 30s ────────────────────────────────
  useEffect(() => {
    if (!lastUpdated) return;
    setTimeAgoText(timeAgo(lastUpdated));
    const id = setInterval(() => setTimeAgoText(timeAgo(lastUpdated)), 30000);
    return () => clearInterval(id);
  }, [lastUpdated]);

  // ── Helper: extract timestamp ───────────────────────────────────────────────
  const updateTimestamp = useCallback((schools: SchoolData[]) => {
    if (schools.length > 0) {
      const dates = schools.map(s => new Date(s.lastUpdated).getTime()).filter(t => !isNaN(t));
      if (dates.length > 0) setLastUpdated(new Date(Math.max(...dates)).toISOString());
    }
  }, []);

  // ── Main setup: settings + onSnapshot on _summary doc (1 read instead of N) ─
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let currentWeights = { instagram: 1, facebook: 1, whatsapp: 1, linkedin: 1 };

    const setup = async () => {
      try {
        // Load settings (uses 30-min shared cache — usually 0 reads)
        const settings = await getSettings();
        if (settings.scoringWeights) {
          currentWeights = settings.scoringWeights as typeof currentWeights;
          setWeights(currentWeights);
        }
        if (settings.leaderboardVisible !== undefined) setIsVisible(!!settings.leaderboardVisible);
        // Feature #7: read showDelta from settings
        if (settings.showDelta !== undefined) setShowDelta(!!settings.showDelta);

        // Step 1: Serve from IndexedDB cache immediately (free, instant)
        try {
          const cachedSnap = await getDocsFromCache(collection(db, 'leaderboard'));
          const cached = cachedSnap.docs
            .filter(d => d.id !== '_summary')
            .map(d => ({ id: d.id, ...d.data() } as SchoolData));
          if (cached.length > 0) {
            setData(cached);
            updateTimestamp(cached);
            setLoading(false);
          }
        } catch {
          // Cache miss on first ever visit — that's fine, server fetch below
        }

        // Step 2: Listen to _summary doc (1 doc read per visitor instead of 50)
        // Falls back to full collection if _summary hasn't been created yet by admin
        const summaryRef = doc(db, 'leaderboard', '_summary');

        // Hard timeout: if Firestore never responds (App Check block, network error, etc.)
        // stop the infinite spinner after 10 seconds.
        const timeoutId = setTimeout(() => {
          setLoading(false);
          setIsConnected(false);
        }, 10000);

        unsubscribe = onSnapshot(
          summaryRef,
          (snap) => {
            clearTimeout(timeoutId);
            if (snap.exists()) {
              const schools: SchoolData[] = snap.data().schools || [];
              // Feature #7: compute deltas from persisted baseline (survives multiple publishes + page refreshes)
              const baseline: Record<string, DeltaEntry> = snap.data().deltaBaseline || {};
              setDeltas(computeDeltasFromBaseline(schools, baseline));
              setData(schools);
              updateTimestamp(schools);
              setLoading(false);
              setIsConnected(true);
            } else {
              // First-ever deploy (no saves yet): fall back to full collection
              const collectionUnsub = onSnapshot(
                collection(db, 'leaderboard'),
                (collSnap) => {
                  const schools = collSnap.docs
                    .filter(d => d.id !== '_summary')
                    .map(d => ({ id: d.id, ...d.data() } as SchoolData));
                  // No deltaBaseline in collection mode — show no delta
                  setDeltas(new Map());
                  setData(schools);
                  updateTimestamp(schools);
                  setLoading(false);
                  setIsConnected(true);
                },
                (err) => {
                  console.error('Leaderboard collection listener error:', err);
                  setLoading(false);
                }
              );
              return collectionUnsub;
            }
          },
          (err) => {
            // Firestore denied the read or network failed — stop the spinner
            clearTimeout(timeoutId);
            console.error('Leaderboard summary listener error:', err);
            setLoading(false);
            setLoadError(true);
          }
        );
      } catch (err) {
        console.error('Failed to load leaderboard:', err);
        setLoading(false);
        setLoadError(true);
      }
    };

    setup();
    return () => {
      unsubscribe?.();
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, [updateTimestamp]);

  // ── Feature #8: Auto-scroll to my school after data loads ─────────────
  useEffect(() => {
    if (!mySchoolId || loading || data.length === 0) return;
    const timer = setTimeout(() => {
      if (mySchoolRef.current) {
        mySchoolRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [mySchoolId, loading, data.length]);

  // ── Manual refresh ────────────────────────────────────────────────────────────
  const handleManualRefresh = useCallback(async () => {
    if (refreshCooldown > 0 || isRefreshing) return;
    setIsRefreshing(true);
    try {
      // Force a fresh fetch from server (bypasses IndexedDB cache)
      const snap = await getDoc(doc(db, 'leaderboard', '_summary'));
      if (snap.exists()) {
        const schools = snap.data().schools || [];
        const baseline: Record<string, DeltaEntry> = snap.data().deltaBaseline || {};
        setDeltas(computeDeltasFromBaseline(schools, baseline));
        setData(schools);
        updateTimestamp(schools);
      } else {
        const fullSnap = await getDocs(collection(db, 'leaderboard'));
        const schools = fullSnap.docs
          .filter(d => d.id !== '_summary')
          .map(d => ({ id: d.id, ...d.data() } as SchoolData));
        // No baseline in collection mode
        setDeltas(new Map());
        setData(schools);
        updateTimestamp(schools);
      }
    } catch (err) {
      console.error('Manual refresh failed:', err);
    } finally {
      setIsRefreshing(false);
      // Start 15-second cooldown
      setRefreshCooldown(15);
      cooldownRef.current = setInterval(() => {
        setRefreshCooldown(prev => {
          if (prev <= 1) {
            clearInterval(cooldownRef.current!);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
  }, [refreshCooldown, isRefreshing, updateTimestamp]);


  const getScore = (item: SchoolData, sortType: string, w: any = weights) => {
    if (sortType === 'instagram') return item.instagram || 0;
    if (sortType === 'facebook') return item.facebook || 0;
    if (sortType === 'whatsapp') return item.whatsapp || 0;
    if (sortType === 'linkedin') return item.linkedin || 0;
    return ((item.instagram || 0) * (w.instagram || 1)) +
           ((item.facebook || 0) * (w.facebook || 1)) +
           ((item.whatsapp || 0) * (w.whatsapp || 1)) +
           ((item.linkedin || 0) * (w.linkedin || 1));
  };

  // Memoize ranked data to prevent double-renders on sort
  const rankedData = useMemo(() => {
    const sorted = [...data].sort((a, b) => getScore(b, sortBy, weights) - getScore(a, sortBy, weights));
    return sorted.map((item, index) => ({ ...item, globalRank: index + 1 }));
  }, [data, sortBy, weights]);

  // Memoize filtered data based on ranked data
  const filteredData = useMemo(() => {
    return rankedData.filter(item => {
      // Map the school's SL district name to its AISSA district id
      const schoolAissaId = item.district ? SL_DISTRICT_TO_AISSA[item.district] : undefined;
      const matchesDistrict = !districtFilter || schoolAissaId === districtFilter;
      const searchLower = searchQuery.toLowerCase();
      const matchesSearch = !searchQuery ||
        (item.schoolName && item.schoolName.toLowerCase().includes(searchLower)) ||
        (item.district && item.district.toLowerCase().includes(searchLower)) ||
        (item.societyTheme && item.societyTheme.toLowerCase().includes(searchLower));
      
      return matchesDistrict && matchesSearch;
    });
  }, [rankedData, districtFilter, searchQuery]);

  const topScore = rankedData.length > 0 ? getScore(rankedData[0], sortBy) || 1 : 1;

  // Feature #25: Compute top mover
  const topMoverId = useMemo(() => {
    let bestId = '';
    let bestDelta = 0;
    deltas.forEach((d, id) => {
      const total = d.instagram + d.facebook + d.whatsapp + d.linkedin;
      if (total > bestDelta) {
        bestDelta = total;
        bestId = id;
      }
    });
    return bestDelta > 0 ? bestId : '';
  }, [deltas]);

  if (!isVisible && !loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center text-center px-4">
        <div className="relative mb-6">
          <Crown className="h-24 w-24 text-gold-primary opacity-30 mx-auto" />
        </div>
        <h2 className="text-3xl font-serif text-white mb-4">Leaderboard Hidden</h2>
        <p className="text-text-muted max-w-md">The live leaderboard is currently hidden by the administrators. Please check back later or wait for the official announcements.</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-20">
      {/* Header */}
      <div className="text-center mb-12">
        <div className="inline-flex items-center justify-center mb-6 gap-4">
          <img src="/Award.png" alt="Award" className="h-10 w-10 object-contain" onError={e => e.currentTarget.style.display = 'none'} />
          <h1 className="text-3xl md:text-5xl font-bold font-serif text-gold-primary drop-shadow-md">
            Most Popular School Science Society
          </h1>
        </div>
        <p className="text-xl text-white max-w-2xl mx-auto mb-4 font-light">
          Vote for the most engaging School Science Society by checking out AISSA social platforms!
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-text-muted">
          {isConnected && (
            <span className="flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
              </span>
              <span className="text-green-400 font-medium">Synced</span>
            </span>
          )}
          {/* Feature #2: timeAgo display */}
          {timeAgoText && (
            <span title={`Last updated: ${formatSriLankaTime(lastUpdated)} (Sri Lanka Time)`}>
              Updated {timeAgoText} <span className="text-text-muted">(Sri Lanka Time)</span>
            </span>
          )}
          {/* Manual refresh button with 15-second cooldown */}
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing || refreshCooldown > 0}
            title={refreshCooldown > 0 ? `Available in ${refreshCooldown}s` : 'Refresh leaderboard'}
            className={`relative overflow-hidden inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border text-xs font-bold transition-all duration-300 ${
              isRefreshing
                ? 'border-gold-primary/50 text-gold-primary bg-gold-primary/10'
                : refreshCooldown > 0
                ? 'border-border-gold/30 text-gold-primary cursor-not-allowed'
                : 'border-border-gold text-gold-primary hover:bg-gold-primary/20 hover:border-gold-primary cursor-pointer shadow-[0_0_10px_rgba(212,175,55,0.2)]'
            }`}
            style={{
              opacity: refreshCooldown > 0 ? 0.3 + (0.7 * (15 - refreshCooldown) / 15) : 1,
            }}
          >
            {/* Progress bar background filling up as it comes back to life */}
            {refreshCooldown > 0 && (
              <div
                className="absolute left-0 top-0 bottom-0 bg-gold-primary/10 transition-all duration-1000 ease-linear"
                style={{ width: `${((15 - refreshCooldown) / 15) * 100}%` }}
              />
            )}
            <RefreshCw className={`h-3 w-3 relative z-10 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="relative z-10">
              {isRefreshing ? 'Refreshing…' : refreshCooldown > 0 ? `${refreshCooldown}s` : 'Refresh'}
            </span>
          </button>
        </div>
      </div>

      {/* How to vote banner */}
      <div className="bg-black-elevated border border-border-gold rounded-sm p-4 text-sm text-text-secondary text-center max-w-3xl mx-auto mb-12">
        <p>
          <strong className="text-gold-primary">How to vote:</strong> Find AISSA's posts on our linked social platforms. Engage, like, and share your favorite school's Science Society post. Counts are updated by the AISSA crew.
        </p>
      </div>

      {/* Podium */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-20">
          <SkeletonCard height="h-64" />
          <SkeletonCard height="h-80" />
          <SkeletonCard height="h-56" />
        </div>
      ) : data.length === 0 ? (
        <div className="text-center py-24 mb-12">
          <div className="text-6xl mb-4">{loadError ? '⚠️' : '🏆'}</div>
          <h3 className="text-xl font-serif text-white mb-2">
            {loadError ? 'Could not load leaderboard' : 'No Schools Registered Yet'}
          </h3>
          <p className="text-text-muted text-sm">
            {loadError
              ? 'There was a problem connecting to our database. Please refresh the page or try again in a moment.'
              : 'Check back soon — schools are being registered for the competition!'}
          </p>
          {loadError && (
            <button
              onClick={() => window.location.reload()}
              className="mt-4 px-5 py-2 border border-gold-primary text-gold-primary text-sm font-bold rounded-sm hover:bg-gold-primary/10 transition-colors"
            >
              Retry
            </button>
          )}
        </div>
      ) : (
        <Podium topSchools={rankedData.slice(0, 3)} weights={weights} />
      )}

      {/* Filters */}
      <div className="flex flex-col gap-4 mb-8 bg-black-surface p-4 border border-border-gold rounded-sm">
        {/* Search */}
        <div className="flex items-center w-full bg-black-primary border border-border-gold rounded-sm px-3 py-2 focus-within:border-gold-primary transition-colors">
          <Search className="h-4 w-4 text-text-muted mr-2 flex-shrink-0" />
          <input
            type="text"
            placeholder="Search by school, district or theme..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="bg-transparent text-white outline-none text-sm w-full"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="text-text-muted hover:text-white ml-2 text-lg leading-none">×</button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* Sort */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-text-muted text-xs uppercase tracking-wider whitespace-nowrap">Sort by:</span>
            <div className="flex bg-black-primary rounded-sm overflow-hidden border border-border-gold flex-wrap">
              {[
                { id: 'combined', label: 'Total' },
                { id: 'instagram', label: 'IG' },
                { id: 'facebook', label: 'FB' },
                { id: 'whatsapp', label: 'WA' },
                { id: 'linkedin', label: 'LI' },
              ].map(s => (
                <button
                  key={s.id}
                  onClick={() => setSortBy(s.id as any)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors ${sortBy === s.id ? 'bg-gold-primary text-black-primary' : 'text-text-primary hover:bg-black-elevated'}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* AISSA District filter — Feature #13: Clear chip + map button */}
          <div className="flex items-center gap-2">
            <span className="text-text-muted text-xs uppercase tracking-wider whitespace-nowrap">District:</span>
            {/* Feature #13: Quick clear chip */}
            {districtFilter && (
              <button
                onClick={() => setDistrictFilter(null)}
                className="flex items-center gap-1 px-2 py-1 bg-gold-primary/10 border border-gold-primary/40 text-gold-primary text-xs rounded-full hover:bg-gold-primary/20 transition-colors"
              >
                <X className="h-3 w-3" /> Clear: {AISSA_DISTRICT_MAP[districtFilter]?.name}
              </button>
            )}
            <button
              onClick={() => setShowMapModal(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-sm border transition-all ${
                districtFilter
                  ? 'bg-gold-primary text-black-primary border-gold-primary'
                  : 'bg-black-primary border-border-gold text-text-secondary hover:border-gold-primary hover:text-white'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              {districtFilter ? AISSA_DISTRICT_MAP[districtFilter]?.name : 'All Districts'}
            </button>
          </div>

          {filteredData.length !== data.length && (
            <span className="text-xs text-text-muted ml-auto">
              Showing {filteredData.length} of {data.length} schools
            </span>
          )}
        </div>
      </div>

      {/* AISSA District Map Modal */}
      {showMapModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={e => { if (e.target === e.currentTarget) setShowMapModal(false); }}
        >
          <div className="bg-black-card border border-border-gold rounded-sm w-full max-w-3xl shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border-gold">
              <div>
                <h3 className="text-lg font-serif text-gold-primary">Filter by AISSA District</h3>
                <p className="text-text-muted text-xs mt-0.5">Tap a region on the map or choose from the list</p>
              </div>
              <button onClick={() => setShowMapModal(false)} className="text-text-muted hover:text-white transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body: map + legend side by side on desktop, stacked on mobile */}
            <div className="flex flex-col md:flex-row" style={{ maxHeight: '70vh' }}>
              {/* Map */}
              <div className="flex-shrink-0 flex items-center justify-center bg-black-primary/60 p-4" style={{ width: '100%', maxWidth: '340px' }}>
                <div style={{ width: '100%', maxWidth: '280px', aspectRatio: '0.6 / 1' }}>
                  <SriLankaMap
                    selectedDistrict={districtFilter}
                    hoveredDistrict={hoveredAissaDistrict}
                    setHoveredDistrict={setHoveredAissaDistrict}
                    onSelectDistrict={(id) => {
                      setDistrictFilter(id);
                      if (id) setShowMapModal(false);
                    }}
                  />
                </div>
              </div>

              {/* District legend list */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2">
                {/* All option */}
                <button
                  className={`w-full text-left px-3 py-2.5 rounded-sm border text-sm font-medium transition-all ${
                    !districtFilter
                      ? 'bg-gold-primary/20 border-gold-primary text-gold-primary'
                      : 'border-border-gold text-text-secondary hover:bg-black-elevated hover:text-white hover:border-gold-primary/50'
                  }`}
                  onClick={() => { setDistrictFilter(null); setShowMapModal(false); }}
                >
                  <span className="font-bold">All Districts</span>
                  <span className="ml-2 text-xs opacity-60">Show all {data.length} schools</span>
                </button>

                {Object.entries(AISSA_DISTRICT_MAP).map(([id, info]) => {
                  const count = data.filter(s => SL_DISTRICT_TO_AISSA[s.district] === id).length;
                  const isSelected = districtFilter === id;
                  const isHovered = hoveredAissaDistrict === id;
                  return (
                    <button
                      key={id}
                      className={`w-full text-left px-3 py-2.5 rounded-sm border text-sm transition-all ${
                        isSelected
                          ? 'bg-gold-primary/20 border-gold-primary text-gold-primary'
                          : isHovered
                          ? 'bg-black-elevated border-gold-primary/40 text-white'
                          : 'border-border-gold text-text-secondary hover:bg-black-elevated hover:text-white hover:border-gold-primary/50'
                      }`}
                      onMouseEnter={() => setHoveredAissaDistrict(id)}
                      onMouseLeave={() => setHoveredAissaDistrict(null)}
                      onClick={() => { setDistrictFilter(id); setShowMapModal(false); }}
                    >
                      <div className="flex items-center justify-between">
                        <span>
                          <span className="font-bold text-white">{info.name}</span>
                          <span className="ml-2 text-xs opacity-70">{info.full}</span>
                        </span>
                        <span className="text-xs font-mono opacity-60">{count} school{count !== 1 ? 's' : ''}</span>
                      </div>
                      <p className="text-xs opacity-50 mt-0.5 truncate">{info.districts.join(', ')}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* School List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3, 4, 5].map(i => <SkeletonCard key={i} lines={2} />)}
        </div>
      ) : filteredData.length === 0 ? (
        <div className="text-center py-20 bg-black-card border border-border-gold border-dashed rounded-sm">
          <Search className="h-8 w-8 text-text-muted mx-auto mb-3" />
          <p className="text-text-muted">No schools found matching your filters.</p>
          <button onClick={() => { setSearchQuery(''); setDistrictFilter(null); }} className="mt-4 text-gold-primary text-sm hover:underline">Clear filters</button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredData.map((item, index) => (
            <div
              key={item.id}
              ref={item.id === mySchoolId ? mySchoolRef : null}
            >
              <SchoolCard
                item={item}
                index={index}
                mySchoolId={mySchoolId}
                setMySchoolId={setMySchoolId}
                showDelta={showDelta}
                deltas={deltas}
                sortBy={sortBy}
                topScore={topScore}
                weights={weights}
                getScore={getScore}
                setSelectedSchool={setSelectedSchool}
                isTopMover={item.id === topMoverId}
              />
            </div>
          ))}
        </div>
      )}

      {selectedSchool && (
        <SchoolProfileModal
          school={selectedSchool}
          onClose={() => setSelectedSchool(null)}
          score={getScore(selectedSchool, sortBy)}
          isMySchool={selectedSchool.id === mySchoolId}
          onSetMySchool={(id) => {
            setMySchoolId(id);
            if (id) localStorage.setItem('aissa_mySchool', id);
            else localStorage.removeItem('aissa_mySchool');
          }}
        />
      )}
    </div>
  );
}

function SchoolProfileModal({ school, onClose, score, isMySchool, onSetMySchool }: { school: any, onClose: () => void, score: number, isMySchool: boolean, onSetMySchool: (id: string) => void }) {
  const [copyDone, setCopyDone] = useState(false);

  const shareText = `Support ${school.schoolName} at AISSA 2026! They're ranked #${school.globalRank}! Vote here: https://awards.aissa.lk/leaderboard`;
  const shareUrl = 'https://awards.aissa.lk/leaderboard';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopyDone(true);
      setTimeout(() => setCopyDone(false), 2000);
    } catch {
      // fallback for older browsers
      const el = document.createElement('textarea');
      el.value = shareText;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopyDone(true);
      setTimeout(() => setCopyDone(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({ text: shareText, url: shareUrl });
    } catch {
      // User cancelled or not supported
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-black-card border border-gold-primary/30 max-w-lg w-full rounded-sm shadow-2xl relative overflow-hidden"
      >
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-gold-primary/20 via-gold-primary to-gold-primary/20"></div>
        <button onClick={onClose} className="absolute top-4 right-4 text-text-muted hover:text-white transition-colors z-10 bg-black/50 rounded-full p-1">
          <X className="w-5 h-5" />
        </button>

        <div className="p-8">
          <div className="flex flex-col items-center text-center mb-8">
             <div className="flex justify-center -space-x-4 mb-4 relative">
                <img
                   src={school.schoolLogo || `https://ui-avatars.com/api/?name=${encodeURIComponent(school.schoolName)}&background=1a1a1a&color=D4AF37&size=80`}
                   alt="School Logo"
                   className="w-20 h-20 rounded-full object-cover border-4 border-black-primary bg-black-surface z-10 shadow-lg"
                />
                {school.societyLogo && (
                   <img
                     src={school.societyLogo}
                     alt="Society Logo"
                     className="w-20 h-20 rounded-full object-cover border-4 border-black-primary bg-white z-20 shadow-lg"
                   />
                )}
             </div>
             <div className="inline-block px-3 py-1 bg-gold-primary/10 border border-gold-primary/30 text-gold-primary font-bold tracking-widest uppercase text-[10px] rounded-sm mb-3">
                Global Rank: #{school.globalRank}
             </div>
             <h2 className="text-2xl font-serif font-bold text-white mb-1 leading-tight">{school.schoolName}</h2>
             <p className="text-gold-light text-sm font-medium">{school.societyTheme}</p>
             <p className="text-text-muted text-xs mt-1 flex items-center justify-center gap-1"><MapPin className="w-3 h-3"/> {school.district}</p>
          </div>

          <div className="bg-black-surface border border-border-gold rounded-sm p-4 mb-4">
             <div className="text-center mb-4">
                <p className="text-[10px] text-text-muted uppercase tracking-[0.2em] mb-1">Total Score</p>
                <p className="text-4xl font-black text-gold-primary drop-shadow-[0_0_10px_rgba(212,175,55,0.3)]">{score.toLocaleString()}</p>
             </div>
             <div className="grid grid-cols-4 gap-2 pt-4 border-t border-white/5">
                <div className="text-center">
                   <Instagram className="w-4 h-4 text-pink-500 mx-auto mb-1" />
                   <p className="text-white font-bold text-sm">{school.instagram?.toLocaleString() || 0}</p>
                </div>
                <div className="text-center">
                   <Facebook className="w-4 h-4 text-blue-400 mx-auto mb-1" />
                   <p className="text-white font-bold text-sm">{school.facebook?.toLocaleString() || 0}</p>
                </div>
                <div className="text-center">
                   <Linkedin className="w-4 h-4 text-blue-300 mx-auto mb-1" />
                   <p className="text-white font-bold text-sm">{school.linkedin?.toLocaleString() || 0}</p>
                </div>
                <div className="text-center">
                   <MessageCircle className="w-4 h-4 text-green-400 mx-auto mb-1" />
                   <p className="text-white font-bold text-sm">{school.whatsapp?.toLocaleString() || 0}</p>
                </div>
             </div>
          </div>

          {/* Feature #3: Share section */}
          <div className="mt-4 mb-4">
            <p className="text-xs text-text-muted uppercase tracking-wider text-center mb-3">Share This School</p>
            <div className="flex gap-2 justify-center flex-wrap">
              {/* WhatsApp */}
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                title="Share on WhatsApp"
                className="flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-bold text-white transition-all duration-200 hover:opacity-90 hover:-translate-y-0.5"
                style={{ backgroundColor: '#25D366' }}
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
              {/* Facebook */}
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent('https://awards.aissa.lk/leaderboard')}&quote=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                title="Share on Facebook"
                className="flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-bold text-white transition-all duration-200 hover:opacity-90 hover:-translate-y-0.5"
                style={{ backgroundColor: '#1877F2' }}
              >
                <Facebook className="h-3.5 w-3.5" />
                Facebook
              </a>
              {/* Copy link */}
              <button
                onClick={handleCopy}
                title="Copy share link"
                className={`flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-bold transition-all duration-200 hover:-translate-y-0.5 ${
                  copyDone
                    ? 'bg-green-600/20 border border-green-500/50 text-green-400'
                    : 'bg-gold-primary/10 border border-gold-primary/40 text-gold-primary hover:bg-gold-primary/20'
                }`}
              >
                {copyDone ? (
                  <>✓ Copied!</>
                ) : (
                  <><Share2 className="h-3.5 w-3.5" /> Copy Link</>
                )}
              </button>
              {/* Native share — only if available */}
              {typeof navigator !== 'undefined' && 'share' in navigator && (
                <button
                  onClick={handleNativeShare}
                  title="Share via device"
                  className="flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-bold bg-indigo-500/20 border border-indigo-500/40 text-indigo-400 hover:bg-indigo-500/30 transition-all duration-200 hover:-translate-y-0.5"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {school.postLink && (
               <a
                 href={school.postLink}
                 target="_blank"
                 rel="noopener noreferrer"
                 className="w-full flex items-center justify-center gap-2 py-4 bg-gold-primary text-black-primary font-bold text-sm uppercase tracking-widest rounded-sm hover:bg-gold-light transition-colors"
               >
                 <ExternalLink className="w-4 h-4" />
                 Vote on Official Post
               </a>
            )}
            
            <button
              onClick={() => onSetMySchool(isMySchool ? '' : school.id)}
              className={`w-full flex items-center justify-center gap-2 py-3 border font-bold text-sm uppercase tracking-widest rounded-sm transition-colors ${
                isMySchool
                  ? 'border-red-500/50 text-red-400 hover:bg-red-500/10'
                  : 'border-border-gold text-gold-primary hover:bg-gold-primary/10'
              }`}
            >
              <Heart className={`w-4 h-4 ${isMySchool ? 'fill-red-400' : ''}`} />
              {isMySchool ? 'Remove from My School' : 'Set as My School'}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
