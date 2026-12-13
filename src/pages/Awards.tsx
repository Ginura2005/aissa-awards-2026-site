import { useState, useEffect, useCallback } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { Trophy, School, MapPin, Star, X } from 'lucide-react';
import { collection, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { SkeletonCard, ScrollReveal } from '../components/ui';
import React from 'react';

const getFormattedImageUrl = (url: string) => {
  if (!url) return '';
  if (url.includes('drive.google.com/file/d/')) {
    const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (match && match[1]) return `https://drive.google.com/uc?export=view&id=${match[1]}`;
  }
  return url;
};

const categoryConfig: Record<string, { label: string; color: string; border: string; icon: React.ReactNode }> = {
  'individual-aissa':  { label: 'Individual (AISSA)',  color: 'text-gold-primary',  border: 'border-l-gold-primary',  icon: <Trophy className="h-8 w-8" /> },
  'individual-school': { label: 'Individual (School)', color: 'text-gold-primary',  border: 'border-l-gold-primary',  icon: <Trophy className="h-8 w-8" /> },
  'individual':        { label: 'Individual',          color: 'text-gold-primary',  border: 'border-l-gold-primary',  icon: <Trophy className="h-8 w-8" /> },
  'school':            { label: 'School',              color: 'text-cyan-400',       border: 'border-l-cyan-500',      icon: <School className="h-8 w-8" /> },
  'district':          { label: 'District',            color: 'text-amber-400',      border: 'border-l-amber-500',     icon: <MapPin className="h-8 w-8" /> },
  'special':           { label: 'Special',             color: 'text-purple-400',     border: 'border-l-purple-500',    icon: <Star className="h-8 w-8" /> },
};

export default function Awards() {
  const [awardsData, setAwardsData] = useState<any[]>([]);
  const [filter, setFilter] = useState('all');
  const [selectedAward, setSelectedAward] = useState<any>(null);
  const [nominationsOpen, setNominationsOpen] = useState(true);
  const [loading, setLoading] = useState(true);
  const location = useLocation();

  useEffect(() => {
    const loadAwardsData = async () => {
      try {
        const cachedSettings = sessionStorage.getItem('aissa_settings');
        if (cachedSettings) {
          const data = JSON.parse(cachedSettings);
          if (data.nominationsOpen !== undefined) {
            setNominationsOpen(data.nominationsOpen && data.nominationDeadline > Date.now());
          }
        } else {
          const snap = await getDoc(doc(db, 'settings', 'global'));
          if (snap.exists()) {
            const data = snap.data();
            sessionStorage.setItem('aissa_settings', JSON.stringify(data));
            setNominationsOpen(data.nominationsOpen && data.nominationDeadline > Date.now());
          }
        }

        const cachedAwards = sessionStorage.getItem('aissa_awards');
        if (cachedAwards) {
          setAwardsData(JSON.parse(cachedAwards));
        } else {
          const snap = await getDocs(collection(db, 'awards'));
          const d = snap.docs.map(doc => ({ id: doc.id, ...doc.data() })).filter((a: any) => a.active !== false);
          sessionStorage.setItem('aissa_awards', JSON.stringify(d));
          setAwardsData(d);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadAwardsData();
  }, []);

  useEffect(() => {
    if (location.hash) setFilter(location.hash.replace('#', ''));
  }, [location]);

  // Close modal on ESC
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') setSelectedAward(null);
  }, []);
  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const filteredAwards = filter === 'all'
    ? awardsData
    : filter === 'individual'
      ? awardsData.filter(a => a.category?.startsWith('individual'))
      : awardsData.filter(a => a.category === filter);

  const filters = [
    { id: 'all', label: 'All Awards' },
    { id: 'individual', label: 'Individual' },
    { id: 'school', label: 'School' },
    { id: 'district', label: 'District' },
    { id: 'special', label: 'Special' },
  ];

  const getCategoryConfig = (cat: string) => categoryConfig[cat] || categoryConfig['individual'];

  return (
    <div className="max-w-7xl mx-auto px-4 py-20 relative">
      <div className="text-center mb-16">
        <h1 className="text-4xl md:text-5xl font-bold font-serif mb-6">Award Categories</h1>
        <div className="h-1 w-24 bg-gold-primary mx-auto mb-8" />
        <p className="text-text-secondary max-w-2xl mx-auto text-lg pt-4">
          Explore the accolades that celebrate the outstanding achievements across the AISSA community.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap justify-center gap-3 mb-16">
        {filters.map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`px-6 py-2 rounded-sm border font-medium transition-all duration-200 ${
              filter === f.id
                ? 'bg-gold-primary text-black-primary border-gold-primary scale-105'
                : 'bg-transparent text-text-primary border-border-gold hover:border-gold-primary hover:text-gold-primary'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Awards Grid */}
      {loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map(i => <SkeletonCard key={i} height="h-64" />)}
        </div>
      ) : filteredAwards.length === 0 ? (
        <div className="text-center py-24 border border-border-gold border-dashed rounded-sm">
          <Trophy className="h-12 w-12 text-text-muted mx-auto mb-4 opacity-40" />
          <p className="text-text-muted">No awards in this category yet.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredAwards.map((award, idx) => {
            const config = getCategoryConfig(award.category);
            return (
              <ScrollReveal
                key={award.id || idx}
                onClick={() => setSelectedAward(award)}
                className={`group bg-black-card border border-border-gold border-l-4 ${config.border} p-6 flex flex-col rounded-sm transition-all duration-300 cursor-pointer hover:-translate-y-1 hover:border-gold-primary/60 hover:shadow-[0_8px_30px_rgba(0,0,0,0.4)]`}
                delay={idx * 0.05}
              >
                <div className="flex items-start justify-between mb-4">
                  <span className={`px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider border ${config.color} border-current bg-current/5`}>
                    {config.label}
                  </span>
                  <div className={`opacity-10 group-hover:opacity-25 transition-opacity duration-300 ${config.color}`}>
                    {config.icon}
                  </div>
                </div>

                <h3 className="text-xl font-serif text-white mb-3 leading-tight flex-grow">{award.title}</h3>
                <p className="text-sm text-text-muted leading-relaxed">{award.desc}</p>

                <div className="mt-6 flex items-center justify-between border-t border-white/5 pt-4">
                  <span className={`text-xs font-bold uppercase tracking-wider opacity-0 group-hover:opacity-100 transition-all duration-300 ${config.color}`}>
                    View Details →
                  </span>
                </div>
              </ScrollReveal>
            );
          })}
        </div>
      )}

      {/* Award Detail Modal */}
      {selectedAward && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
          onClick={() => setSelectedAward(null)}
        >
          <div
            className="bg-black-elevated border border-border-gold rounded-md max-w-2xl w-full overflow-hidden max-h-[90vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className={`px-8 py-5 border-b border-border-gold flex items-center justify-between bg-gradient-to-r from-black-primary to-transparent`}>
              <div className="flex items-center gap-3">
                <div className={`${getCategoryConfig(selectedAward.category).color} opacity-60`}>
                  {getCategoryConfig(selectedAward.category).icon}
                </div>
                <span className={`text-xs font-bold uppercase tracking-widest ${getCategoryConfig(selectedAward.category).color}`}>
                  {getCategoryConfig(selectedAward.category).label}
                </span>
              </div>
              <button
                onClick={() => setSelectedAward(null)}
                className="w-8 h-8 rounded-full border border-border-gold text-text-muted hover:text-white hover:border-white transition-colors flex items-center justify-center"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex flex-col md:flex-row overflow-hidden flex-1 min-h-0">
              {selectedAward.postUrl && (
                <div className="md:w-2/5 bg-black-primary flex-shrink-0">
                  <img
                    src={getFormattedImageUrl(selectedAward.postUrl)}
                    alt={selectedAward.title}
                    className="w-full h-full object-cover max-h-64 md:max-h-full"
                  />
                </div>
              )}
              <div className={`p-8 flex flex-col overflow-y-auto ${selectedAward.postUrl ? 'md:w-3/5' : 'w-full'}`}>
                <h2 className="text-2xl font-serif text-white mb-4 leading-tight">{selectedAward.title}</h2>
                <p className="text-text-secondary leading-relaxed mb-6 flex-grow">
                  {selectedAward.details || selectedAward.desc}
                </p>

                {nominationsOpen ? (
                  <Link
                    to={`/nominations?preselect=${encodeURIComponent(selectedAward.title)}`}
                    className="w-full text-center py-3 bg-gold-primary text-black-primary font-bold uppercase tracking-wider text-sm rounded-sm hover:bg-gold-light transition-colors mt-auto"
                  >
                    Submit Nomination for This Award
                  </Link>
                ) : (
                  <div className="w-full text-center py-3 border border-border-gold text-text-muted font-bold uppercase tracking-wider text-sm rounded-sm mt-auto cursor-not-allowed">
                    Nominations Closed
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
