import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, School, MapPin, Star, ChevronRight } from 'lucide-react';
import { doc, getDoc, collection, getDocs } from 'firebase/firestore';
import { db, getSettings } from '../lib/firebase';
import { AnimatedCounter, ScrollReveal } from '../components/ui';

function CountdownTimer({ deadline }: { deadline: number | undefined }) {
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    if (!deadline) return;

    const countTimer = () => {
      const diff = deadline - new Date().getTime();
      if (diff > 0) {
        setTimeLeft({
          days: Math.floor(diff / 86400000),
          hours: Math.floor((diff % 86400000) / 3600000),
          minutes: Math.floor((diff % 3600000) / 60000),
          seconds: Math.floor((diff % 60000) / 1000)
        });
      } else {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 });
      }
    };

    countTimer();
    const timer = setInterval(countTimer, 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  if (!deadline || deadline < Date.now()) return null;

  const items = [
    { label: 'Days', val: timeLeft.days },
    { label: 'Hours', val: timeLeft.hours },
    { label: 'Mins', val: timeLeft.minutes },
    { label: 'Secs', val: timeLeft.seconds },
  ];

  return (
    <div className="mb-10">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-8 h-[2px] bg-gold-primary"></div>
        <p className="text-xs font-bold uppercase tracking-widest text-gold-primary">Voting Closes In</p>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
        {items.map(({ label, val }) => (
          <div key={label} className="flex items-baseline gap-2">
            <span className="text-4xl md:text-5xl font-black text-white font-sans tabular-nums tracking-tight">
              {String(val).padStart(2, '0')}
            </span>
            <span className="text-sm font-bold uppercase tracking-widest text-text-muted">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface SchoolRank {
  id: string;
  schoolName?: string;
  rawScores?: { instagram: number; facebook: number; whatsapp: number; linkedin: number };
  calculatedScore?: number;
  globalRank?: number;
}

export default function Home() {

  const [leaderboardVisible, setLeaderboardVisible] = useState(false);
  const [leaderboardData, setLeaderboardData] = useState<any[]>([]);
  const [deadline, setDeadline] = useState<number | undefined>(undefined);
  const [schedule, setSchedule] = useState({
    nominationsOpenDate: new Date('2025-06-01').getTime(),
    nominationDeadline: new Date('2025-07-15').getTime(),
    judgingStartDate: new Date('2025-07-20').getTime(),
    installationDate: new Date('2025-08-01').getTime(),
  });
  const [topSchools, setTopSchools] = useState<any[]>([]);

  const fetchLeaderboard = useCallback(async (weights: any) => {
    try {
      const cachedLeaderboard = sessionStorage.getItem('aissa_leaderboard');
      const cacheTime = sessionStorage.getItem('aissa_leaderboard_time');
      const isCacheValid = cacheTime && (Date.now() - parseInt(cacheTime) < 5 * 60 * 1000);

      let fetchedData: any[] = [];
      if (cachedLeaderboard && isCacheValid) {
         fetchedData = JSON.parse(cachedLeaderboard).filter((d: any) => d.id !== '_summary');
      } else {
         const snap = await getDoc(doc(db, 'leaderboard', '_summary'));
         if (snap.exists()) {
           const summaryData = snap.data();
           if (summaryData.schools && Array.isArray(summaryData.schools)) {
             fetchedData = summaryData.schools;
           }
         }
         sessionStorage.setItem('aissa_leaderboard', JSON.stringify(fetchedData));
         sessionStorage.setItem('aissa_leaderboard_time', Date.now().toString());
      }

      const getScore = (item: any) => {
        return ((item.instagram || 0) * (weights.instagram || 1)) + 
               ((item.facebook || 0) * (weights.facebook || 1)) + 
               ((item.whatsapp || 0) * (weights.whatsapp || 1)) + 
               ((item.linkedin || 0) * (weights.linkedin || 1));
      };

      const sorted = fetchedData.sort((a, b) => getScore(b) - getScore(a)).slice(0, 3);
      const topScore = sorted.length > 0 ? getScore(sorted[0]) : 1;

      setTopSchools(sorted.map((s, i) => ({
         ...s,
         rank: (i + 1).toString().padStart(2, '0'),
         score: getScore(s).toLocaleString(),
         percent: Math.max(5, (getScore(s) / topScore) * 100) + '%'
      })));
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      const data = await getSettings();
      const weights = (data.scoringWeights as any) || { instagram: 1, facebook: 1, whatsapp: 1, linkedin: 1 };
      if (data.leaderboardVisible) {
        setLeaderboardVisible(true);
        fetchLeaderboard(weights);
      }
      if (data.nominationDeadline) setDeadline(data.nominationDeadline as number);
      setSchedule(prev => ({
        nominationsOpenDate: (data.nominationsOpenDate as number) || prev.nominationsOpenDate,
        nominationDeadline:  (data.nominationDeadline  as number) || prev.nominationDeadline,
        judgingStartDate:    (data.judgingStartDate    as number) || prev.judgingStartDate,
        installationDate:    (data.installationDate    as number) || prev.installationDate,
      }));
    };
    load();
  }, [fetchLeaderboard]);

  return (
    <div>
      {/* Hero Section */}
      <section className="relative min-h-[90vh] flex px-4 md:px-10 py-8 mt-10 md:mt-20">
        <div className="z-10 w-full max-w-7xl mx-auto flex-grow grid grid-cols-1 md:grid-cols-12 gap-8 items-stretch">
          
          {/* Left Column: Hero & Countdown */}
          <div className="md:col-span-7 flex flex-col justify-center">
            <div className="mb-4 inline-flex items-center gap-2 text-gold-primary text-sm uppercase tracking-widest font-semibold">
              <div className="w-10 h-[1px] bg-gold-primary"></div>
              <span>Awards by All Island Schools Science Association</span>
            </div>
            
            <h1 className="text-6xl md:text-8xl font-black mb-6 leading-[1] tracking-tight font-sans">
              <span className="text-gold-primary block">AISSA AWARDS</span>
              <span className="text-white font-light text-5xl md:text-7xl pr-1">2025</span>
            </h1>
            
            <p className="text-text-secondary text-lg max-w-lg mb-10 leading-relaxed font-light">
              Celebrating excellence in scientific exploration and innovation across every school in the island.
            </p>

            {/* Countdown Timer */}
            <CountdownTimer deadline={deadline} />

            <div className="flex flex-col sm:flex-row gap-6">
              <Link to="/nominations" className="inline-flex justify-center px-8 py-4 bg-gold-primary text-black-primary font-bold uppercase tracking-wider text-sm rounded-sm shadow-[0_0_30px_rgba(212,175,55,0.2)] hover:shadow-[0_0_40px_rgba(212,175,55,0.4)] hover:bg-gold-light hover:scale-105 transition-all duration-300">
                Submit Nomination
              </Link>
              <Link to="/awards" className="inline-flex justify-center px-8 py-4 border border-gold-primary/50 text-gold-primary font-bold uppercase tracking-wider text-sm rounded-sm hover:bg-gold-primary/10 hover:border-gold-primary transition-all duration-300 backdrop-blur-sm">
                View Categories
              </Link>
            </div>
          </div>

          {/* Right Column: Sidebar Data */}
          <div className="md:col-span-5 flex flex-col gap-6 mt-12 md:mt-0">
            {/* Top Schools Sidebar */}
            {leaderboardVisible ? (
              <div className="bg-black-card/60 backdrop-blur-md border border-gold-primary/30 rounded-xl p-6 flex flex-col flex-grow shadow-[0_0_50px_rgba(212,175,55,0.05)] relative group hover:border-gold-primary/50 transition-colors">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-gold-primary font-bold uppercase tracking-widest text-xs">Most Popular School Science Society</h3>
                  <span className="text-[10px] text-text-muted">Preview</span>
                </div>
                
                <div className="space-y-4">
                  {topSchools.length > 0 ? topSchools.map((school, i) => {
                    const colors = [
                      { color: 'text-gold-primary', bg: school.themeColors && school.themeColors[0] ? `bg-[${school.themeColors[0]}]` : 'bg-gradient-to-r from-[#BF953F] to-[#FCF6BA]' },
                      { color: 'text-white/40', bg: 'bg-white/40' },
                      { color: 'text-white/20', bg: 'bg-white/20' }
                    ];
                    return (
                      <div key={i} className={`flex items-center gap-3 p-3 bg-black-surface border ${i === 0 ? 'border-gold-primary/40 shadow-[0_0_15px_rgba(212,175,55,0.1)]' : 'border-white/5'} rounded-lg`}>
                        <div className={`text-2xl font-black ${colors[i]?.color || 'text-white/10'} w-7 flex-shrink-0`}>{school.rank}</div>
                        
                        <div className="flex-shrink-0 flex -space-x-2">
                          <img
                            src={school.schoolLogo || `https://ui-avatars.com/api/?name=${encodeURIComponent(school.schoolName)}&background=1a1a1a&color=D4AF37&size=40`}
                            alt="School"
                            className="w-8 h-8 rounded-full object-cover border-2 border-black-surface bg-black-primary"
                          />
                          {school.societyLogo && (
                            <img
                              src={school.societyLogo}
                              alt="Society"
                              className="w-8 h-8 rounded-full object-cover border-2 border-black-surface bg-white"
                            />
                          )}
                        </div>

                        <div className="flex-grow min-w-0">
                          <div className="text-sm font-bold truncate text-white">{school.schoolName}</div>
                          <div className="text-[10px] text-text-secondary uppercase truncate">{school.district} • {school.societyTheme}</div>
                          <div className="w-full bg-black-primary h-1.5 mt-2 rounded-full overflow-hidden">
                            <div className={`${colors[i]?.bg || 'bg-white/10'} h-full`} style={school.themeColors && school.themeColors[0] && i === 0 ? { width: school.percent, backgroundColor: school.themeColors[0] } : { width: school.percent }}></div>
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <div className="text-xs font-bold text-white">{school.score}</div>
                          <div className="text-[8px] text-text-muted uppercase mt-0.5">Points</div>
                        </div>
                      </div>
                    );
                  }) : (
                     <div className="text-center py-6 text-sm text-text-muted">No rankings available yet.</div>
                  )}
                </div>

                <div className="mt-auto pt-6">
                  <Link to="/leaderboard" className="text-center block py-3 border-t border-gold-primary/10 text-[10px] font-bold text-text-secondary uppercase tracking-[0.2em] hover:text-gold-primary transition-colors">
                    View Full Leaderboard →
                  </Link>
                </div>
              </div>
            ) : (
               <div className="bg-black-card/60 backdrop-blur-md border border-white/5 rounded-xl p-8 flex flex-col justify-center items-center flex-grow shadow-lg text-center hover:bg-black-card/80 transition-colors">
                  <img src="/Award.png" alt="Award" className="h-20 w-20 object-contain mb-6 opacity-20 grayscale" />
                  <h3 className="text-lg font-serif text-white mb-2">Rankings Hidden</h3>
                  <p className="text-sm text-text-muted">The Most Popular School Science Society leaderboard will be revealed when the competition officially begins.</p>
               </div>
            )}

            {/* Quick Stats Row */}
            <div className="grid grid-cols-2 gap-4 h-32">
              <ScrollReveal className="bg-black-card/60 backdrop-blur-md border border-white/10 rounded-xl p-4 flex flex-col justify-center items-center text-center hover:border-gold-primary/30 transition-colors" delay={0.2}>
                <span className="text-3xl font-black text-gold-primary leading-none font-serif">
                  <AnimatedCounter end={30} suffix="+" />
                </span>
                <span className="text-[10px] text-text-muted uppercase mt-2 tracking-widest">Awards</span>
              </ScrollReveal>
              <ScrollReveal className="bg-black-card/60 backdrop-blur-md border border-white/10 rounded-xl p-4 flex flex-col justify-center items-center text-center hover:border-gold-primary/30 transition-colors" delay={0.4}>
                <span className="text-3xl font-black text-gold-primary leading-none font-serif">
                  <AnimatedCounter end={8} />
                </span>
                <span className="text-[10px] text-text-muted uppercase mt-2 tracking-widest">Districts</span>
              </ScrollReveal>
            </div>
          </div>
        </div>
      </section>

      {/* About Section */}
      <section className="py-32 px-4 bg-black-primary border-b border-border-gold/30">
         <ScrollReveal className="max-w-7xl mx-auto">
            <div className="grid lg:grid-cols-12 gap-16 lg:gap-12 items-center">
               <div className="lg:col-span-5 relative">
                  <div className="w-20 h-[2px] bg-gold-primary mb-8" />
                  <h2 className="text-4xl md:text-5xl font-serif text-white leading-tight mb-8">
                     Uniting the brightest minds across the island.
                  </h2>
                  <p className="text-text-secondary text-lg leading-relaxed font-light mb-12">
                     The All-Island Schools Science Association represents a collaborative milestone, bringing together passionate students from various schools to endlessly foster scientific education, research, and national advancement.
                  </p>
                  
                  <div className="flex gap-10 lg:gap-12 border-t border-border-gold/30 pt-8">
                     <div className="flex flex-col">
                        <span className="text-4xl font-serif text-gold-primary mb-2">
                          <AnimatedCounter end={30} suffix="+" />
                        </span>
                        <span className="text-[10px] text-text-muted uppercase tracking-widest font-bold">Awards</span>
                     </div>
                     <div className="flex flex-col">
                        <span className="text-4xl font-serif text-gold-primary mb-2">
                          <AnimatedCounter end={200} suffix="+" />
                        </span>
                        <span className="text-[10px] text-text-muted uppercase tracking-widest font-bold">Schools</span>
                     </div>
                     <div className="flex flex-col">
                        <span className="text-4xl font-serif text-gold-primary mb-2">
                          <AnimatedCounter end={8} />
                        </span>
                        <span className="text-[10px] text-text-muted uppercase tracking-widest font-bold">Districts</span>
                     </div>
                  </div>
               </div>
               
               <div className="hidden lg:block lg:col-span-1" />
               
               <div className="lg:col-span-6 space-y-4">
                  <div className="group p-8 border-l border-border-gold/30 pl-10 hover:border-gold-primary transition-colors hover:bg-white/[0.02]">
                     <h3 className="text-2xl font-serif text-white mb-4 flex items-center gap-4">
                        <span className="text-gold-primary font-sans text-sm tracking-widest uppercase">Mission</span>
                     </h3>
                     <p className="text-text-secondary leading-relaxed font-light">
                        Igniting passion for scientific exploration and fostering innovative thinking among school students across the island, creating dynamic and equally accessible learning environments for all.
                     </p>
                  </div>
                  
                  <div className="group p-8 border-l border-border-gold/30 pl-10 hover:border-gold-primary transition-colors hover:bg-white/[0.02]">
                     <h3 className="text-2xl font-serif text-white mb-4 flex items-center gap-4">
                        <span className="text-gold-primary font-sans text-sm tracking-widest uppercase">Vision</span>
                     </h3>
                     <p className="text-text-secondary leading-relaxed font-light">
                        Empowering upcoming generations with the essential skills and mindset to pursue leading roles in the fields of science and technology for the advancement of our nation and beyond.
                     </p>
                  </div>
               </div>
            </div>
         </ScrollReveal>
      </section>

      {/* Award Categories */}
      <section className="py-20 px-4 border-b border-border-gold bg-black-surface/30">
        <ScrollReveal className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold font-serif mb-4">Award Categories</h2>
            <p className="text-text-muted max-w-2xl mx-auto">Discover the prestigious accolades designed to honor excellence at every level of our association.</p>
          </div>
          
          <div className="grid sm:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {[
              { title: 'Individual Awards', icon: Trophy, desc: 'Recognizing outstanding personal achievements and contributions.', link: '/awards#individual' },
              { title: 'School Awards', icon: School, desc: 'Honoring the best science unions and team collaborations.', link: '/awards#school' },
              { title: 'District Awards', icon: MapPin, desc: 'Celebrating district-level excellence and growth.', link: '/awards#district' },
              { title: 'Special Awards', icon: Star, desc: 'Extraordinary recognition for island-first achievements.', link: '/awards#special' }
            ].map(cat => (
              <Link to={cat.link} key={cat.title} className="group glass-card p-8 flex flex-col items-center text-center rounded-sm hover:-translate-y-2 hover:shadow-[0_10px_40px_rgba(212,175,55,0.1)] transition-all duration-300 gold-hover">
                <cat.icon className="h-12 w-12 text-gold-primary mb-6 group-hover:scale-110 transition-transform" strokeWidth={1.5} />
                <h3 className="text-xl font-serif text-white mb-3">{cat.title}</h3>
                <p className="text-sm text-text-muted">{cat.desc}</p>
              </Link>
            ))}
          </div>
        </ScrollReveal>
      </section>

      {/* Timeline */}
      <section className="py-20 px-4">
        <ScrollReveal className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold font-serif mb-4">Journey to the Awards</h2>
          </div>
          
          <div className="relative">
            {/* Horizontal Line for Desktop */}
            <div className="hidden md:block absolute top-1/2 left-0 w-full h-[1px] bg-border-gold -translate-y-1/2"></div>
            {/* Vertical Line for Mobile */}
            <div className="md:hidden absolute left-6 top-0 w-[1px] h-full bg-border-gold"></div>
            
            <div className="grid grid-cols-1 md:grid-cols-4 gap-8 relative z-10">
              {[
                { step: 1, title: 'Nominations Open', date: new Date(schedule.nominationsOpenDate).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) },
                { step: 2, title: 'Submissions Close', date: new Date(schedule.nominationDeadline).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) },
                { step: 3, title: 'Judging Period', date: new Date(schedule.judgingStartDate).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) },
                { step: 4, title: 'AISSA Installation', date: new Date(schedule.installationDate).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) }
              ].map((phase, i) => (
                <ScrollReveal key={phase.step} className="flex md:flex-col items-center md:text-center group" delay={i * 0.1}>
                  <div className="w-12 h-12 rounded-full bg-black-elevated border-2 border-gold-primary flex items-center justify-center text-gold-primary font-serif font-bold mb-0 md:mb-6 mr-6 md:mr-0 z-10 group-hover:bg-gold-primary group-hover:text-black-primary transition-colors">
                    {phase.step}
                  </div>
                  <div>
                    <h4 className="text-lg text-white font-medium mb-1">{phase.title}</h4>
                    <span className="text-sm text-text-muted">{phase.date}</span>
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </ScrollReveal>
      </section>
    </div>
  );
}
