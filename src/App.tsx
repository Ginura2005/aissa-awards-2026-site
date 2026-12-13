import { Routes, Route, Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, Menu, X, MapPin, LogIn, LogOut, MessageCircle, Instagram, Facebook, Linkedin, Home as HomeIcon, FilePlus, User } from 'lucide-react';
import { db, signInWithGoogle, logout, getSettings } from './lib/firebase';
import { useAuth } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Toaster } from 'react-hot-toast';
import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { logFootprint } from './lib/footprints';

// Lazy load all pages
const Home = lazy(() => import('./pages/Home'));
const Awards = lazy(() => import('./pages/Awards'));
const Nominations = lazy(() => import('./pages/Nominations'));
const Leaderboard = lazy(() => import('./pages/Leaderboard'));
const About = lazy(() => import('./pages/About'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Winners = lazy(() => import('./pages/Winners'));
const Admin = lazy(() => import('./pages/Admin'));
const Profile = lazy(() => import('./pages/Profile'));
const RulesAndRegulations = lazy(() => import('./pages/RulesAndRegulations'));
const LiveVoting = lazy(() => import('./pages/LiveVoting'));
const GuestEdit = lazy(() => import('./pages/GuestEdit'));
const Vote = lazy(() => import('./pages/Vote'));
const EventRegistration = lazy(() => import('./pages/EventRegistration'));

function Layout({ children }: { children: React.ReactNode }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [winnersVisible, setWinnersVisible] = useState(false);
  const location = useLocation();
  const { user, profile } = useAuth();
  const prevUser = React.useRef(user);

  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const load = async () => {
      const data = await getSettings();
      setWinnersVisible(!!data.winnersVisible);
    };
    load();
  }, []);

  // Footprint Tracking — rate-limited to max 1 write per route per 10 seconds
  const lastFootprintRef = useRef<{ path: string; time: number } | null>(null);
  useEffect(() => {
    if (user) {
      const now = Date.now();
      const last = lastFootprintRef.current;
      const isNewPath = !last || last.path !== location.pathname;
      const isCooldownDone = !last || now - last.time > 10_000;

      if (isNewPath || isCooldownDone) {
        logFootprint(user, 'Page Visit', location.pathname, 'page_view');
        lastFootprintRef.current = { path: location.pathname, time: now };
      }

      if (!prevUser.current) {
        logFootprint(user, 'Login', 'User signed in', 'action');
      }
    }
    prevUser.current = user;
  }, [location.pathname, user]);

  const navLinks = [
    { name: 'Home', path: '/' },
    { name: 'Awards', path: '/awards' },
    { name: 'Nominations', path: '/nominations' },
    { name: 'Leaderboard', path: '/leaderboard' },
  ];

  if (winnersVisible) {
    navLinks.push({ name: 'Winners', path: '/winners' });
  }
  
  navLinks.push({ name: 'Live Voting', path: '/live-voting' });

  navLinks.push({ name: 'About', path: '/about' });

  if (profile?.role === 'admin' || profile?.role === 'superadmin' || profile?.role === 'counter') {
    navLinks.push({ name: 'Admin', path: '/admin' });
  }

  return (
    <div 
      className="min-h-screen flex flex-col bg-black-primary text-text-primary relative overflow-hidden"
      style={{ '--color-gold-primary': profile?.themeColor || '#D4AF37' } as React.CSSProperties}
    >
      <Toaster position="bottom-center" toastOptions={{
        style: { background: '#1A1A1A', color: '#fff', border: '1px solid rgba(212, 175, 55, 0.3)' },
        success: { iconTheme: { primary: '#D4AF37', secondary: '#1A1A1A' } }
      }} />
      {/* Background Atmosphere */}
      <div className="fixed inset-0 z-0 pointer-events-none opacity-40 starfield"></div>
      <div className="fixed inset-0 z-0 pointer-events-none bg-gradient-to-b from-black-primary via-transparent to-black-primary"></div>
      <div className="fixed top-[-20%] left-[-10%] w-[50%] h-[50%] bg-gold-primary blur-[150px] opacity-10 rounded-full z-0 pointer-events-none"></div>

      {/* Navbar */}
      <header className="sticky top-0 z-50 bg-black-primary/90 backdrop-blur-md border-b border-gold-primary/30 flex-shrink-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-20">
            <Link to="/" className="flex items-center gap-3 relative overflow-hidden group">
              <img src="/Award.png" alt="AISSA Logo" className="w-10 h-10 object-contain drop-shadow-[0_0_8px_rgba(212,175,55,0.5)]" />
              <div className="flex flex-col leading-tight">
                <span className="text-xl font-bold tracking-widest text-gold-primary font-serif">AISSA</span>
                <span className="text-[10px] uppercase tracking-[0.2em] text-text-secondary">Sri Lanka</span>
              </div>
            </Link>

            {/* Desktop Nav */}
            <nav className="hidden md:flex items-center space-x-8 text-sm font-medium tracking-wide uppercase">
              {navLinks.map((link) => {
                const isActive = location.pathname === link.path;
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    className={`pb-1 px-1 transition-colors ${
                      isActive ? 'text-gold-primary border-b-2 border-gold-primary' : 'text-white/70 hover:text-gold-primary'
                    }`}
                  >
                    {link.name}
                  </Link>
                );
              })}
              
              <div className="pl-6 border-l border-white/10 flex items-center">
                {user ? (
                  <div className="flex items-center gap-4 group relative">
                    <Link to="/profile" className="flex items-center gap-4 cursor-pointer">
                      <img src={profile?.photoURL || user.photoURL || `https://ui-avatars.com/api/?name=${user.email}`} alt="Profile" className="w-8 h-8 rounded-full border border-gold-primary/50 group-hover:border-gold-primary transition-colors" />
                      <div className="text-right hidden lg:block">
                        <div className="text-xs text-white font-bold group-hover:text-gold-light transition-colors">{profile?.displayName || user.displayName || 'Participant'}</div>
                        <div className="text-[10px] text-text-muted capitalize">{profile?.role || 'User'}</div>
                      </div>
                    </Link>
                    <button onClick={logout} className="text-text-muted hover:text-red-400 ml-2" title="Logout">
                      <LogOut className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button onClick={signInWithGoogle} className="flex items-center gap-2 bg-gold-primary text-black-primary px-5 py-2 rounded-sm font-bold hover:bg-gold-light transition-colors">
                    <LogIn className="w-4 h-4" /> Sign In
                  </button>
                )}
              </div>
            </nav>

            {/* Mobile Menu Button */}
            <div className="md:hidden">
              <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="text-gold-primary p-2">
                {isMenuOpen ? <X /> : <Menu />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Nav */}
        <AnimatePresence>
          {isMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="md:hidden bg-black-surface border-b border-border-gold overflow-hidden"
            >
              <div className="px-2 pt-2 pb-3 space-y-1">
                {navLinks.map((link) => (
                  <Link
                    key={link.path}
                    to={link.path}
                    className={`block px-3 py-2 rounded-md text-base font-medium ${
                      location.pathname === link.path ? 'text-gold-primary bg-black-elevated' : 'text-text-primary hover:bg-black-elevated hover:text-gold-light'
                    }`}
                  >
                    {link.name}
                  </Link>
                ))}

                {/* Mobile Auth Section */}
                <div className="border-t border-border-gold mt-2 pt-3">
                  {user ? (
                    <div className="flex items-center justify-between px-3 py-2">
                      <Link to="/profile" className="flex items-center gap-3">
                        <img src={profile?.photoURL || user.photoURL || `https://ui-avatars.com/api/?name=${user.email}`} alt="Profile" className="w-8 h-8 rounded-full border border-gold-primary/50" />
                        <div>
                          <div className="text-sm text-white font-medium">{profile?.displayName || user.displayName || 'Participant'}</div>
                          <div className="text-[10px] text-text-muted capitalize">{profile?.role || 'User'}</div>
                        </div>
                      </Link>
                      <button onClick={logout} className="text-red-400 hover:text-red-300 p-2" title="Logout">
                        <LogOut className="w-5 h-5" />
                      </button>
                    </div>
                  ) : (
                    <button onClick={signInWithGoogle} className="w-full flex items-center justify-center gap-2 bg-gold-primary text-black-primary px-5 py-3 rounded-sm font-bold hover:bg-gold-light transition-colors">
                      <LogIn className="w-4 h-4" /> Sign In with Google
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-16 md:pb-0">
        {children}
      </main>

      {/* Footer */}
      <footer className="z-10 h-14 border-t border-gold-primary/10 px-10 flex flex-col md:flex-row items-center justify-between text-[10px] uppercase tracking-widest text-[#7A6A4A] flex-shrink-0 bg-black-primary">
        <div className="mb-2 md:mb-0">Igniting passion for scientific exploration</div>
        <div className="mb-2 md:mb-0">© {new Date().getFullYear()} All Island Schools Science Association</div>
        <div className="flex items-center gap-4 mb-2 md:mb-0">
          <a href="https://whatsapp.com/channel/0029Va7g0oWKGGG8Ugu6a21d" target="_blank" rel="noreferrer" className="hover:text-gold-primary transition-colors"><MessageCircle className="w-4 h-4" /></a>
          <a href="https://instagram.com/aissa_sl" target="_blank" rel="noreferrer" className="hover:text-gold-primary transition-colors"><Instagram className="w-4 h-4" /></a>
          <a href="https://www.facebook.com/aissasrilanka/" target="_blank" rel="noreferrer" className="hover:text-gold-primary transition-colors"><Facebook className="w-4 h-4" /></a>
          <a href="https://www.linkedin.com/company/aissa-sl" target="_blank" rel="noreferrer" className="hover:text-gold-primary transition-colors"><Linkedin className="w-4 h-4" /></a>
        </div>
        <div className="flex gap-4">
          <a href="https://aissa.lk" target="_blank" rel="noreferrer" className="hover:text-gold-primary transition-colors">Main Site</a>
          <Link to="/about" className="hover:text-gold-primary transition-colors">FAQ</Link>
          <Link to="/about" className="hover:text-gold-primary transition-colors">About</Link>
          <Link to="/rules" className="hover:text-gold-primary transition-colors">Voting Rules</Link>
          <Link to="/privacy" className="hover:text-gold-primary transition-colors">Privacy</Link>
        </div>
      </footer>

      <MobileBottomNav isMenuOpen={isMenuOpen} />
    </div>
  );
}

class ErrorBoundary extends (React.Component as any) {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, errorStr: '', retryCount: 0, retrying: false, recoil: 0 };
    this._recoilTimer = null;
  }
  static getDerivedStateFromError(error: any) { 
    return { hasError: true, errorStr: error?.message || String(error) }; 
  }
  componentDidCatch(error: any, info: any) { 
    console.error('ErrorBoundary caught:', error, info);
    this.setState({ errorStr: error?.stack || error?.message || String(error) });
  }
  
  handleRetry() {
    if (this.state.recoil > 0 || this.state.retrying) return;
    this.setState({ retrying: true });
    setTimeout(() => {
      this.setState((prev: any) => ({ 
        hasError: false, retrying: false,
        retryCount: prev.retryCount + 1,
        recoil: 0
      }));
    }, 1500);
  }
  
  startRecoil() {
    this.setState({ recoil: 5 });
    this._recoilTimer = setInterval(() => {
      this.setState((prev: any) => {
        if (prev.recoil <= 1) { clearInterval(this._recoilTimer); return { recoil: 0 }; }
        return { recoil: prev.recoil - 1 };
      });
    }, 1000);
  }
  
  componentDidUpdate(prevProps: any, prevState: any) {
    // If error just appeared and retryCount > 0, start recoil
    if (this.state.hasError && !prevState.hasError && this.state.retryCount > 0) {
      this.startRecoil();
    }
  }
  
  componentWillUnmount() { if (this._recoilTimer) clearInterval(this._recoilTimer); }
  
  render() {
    if (this.state.hasError) {
      const { retryCount, retrying, recoil } = this.state;
      return (
        <div className="min-h-screen flex items-center justify-center bg-black-primary p-6">
          <div className="text-center max-w-md">
            <img src="/Award.png" alt="AISSA" className="w-16 h-16 object-contain mx-auto mb-6 opacity-60" />
            <div className="w-16 h-0.5 bg-gold-primary/40 mx-auto mb-6" />
            <h2 className="text-2xl font-serif text-white mb-3">
              {retryCount >= 3 ? 'Persistent Issue Detected' : 'Something went wrong'}
            </h2>
            <p className="text-text-muted text-sm mb-8 leading-relaxed">
              {retryCount >= 3
                ? 'This page keeps running into issues. Please try refreshing your browser or clearing your cache.'
                : 'We hit an unexpected error. This is usually temporary — please try again.'}
            </p>
            {retryCount < 3 ? (
              <button
                onClick={() => this.handleRetry()}
                disabled={retrying || recoil > 0}
                className="inline-flex items-center gap-2 px-6 py-3 bg-gold-primary text-black-primary font-bold rounded-sm hover:bg-gold-light disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {retrying ? (
                  <><span className="animate-spin w-4 h-4 border-2 border-black-primary border-t-transparent rounded-full inline-block" /> Retrying...</>
                ) : recoil > 0 ? (
                  `Wait ${recoil}s...`
                ) : (
                  'Try Again'
                )}
              </button>
            ) : (
              <button
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-6 py-3 bg-gold-primary text-black-primary font-bold rounded-sm hover:bg-gold-light transition-all"
              >
                Refresh Browser
              </button>
            )}
            {retryCount > 0 && retryCount < 3 && (
              <p className="text-text-muted text-xs mt-4">Attempt {retryCount} of 3</p>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function MobileBottomNav({ isMenuOpen }: { isMenuOpen: boolean }) {
  const location = useLocation();
  const { profile } = useAuth();
  
  if (isMenuOpen) return null;
  
  const tabs = [
    { path: '/', icon: HomeIcon, label: 'Home' },
    { path: '/leaderboard', icon: Trophy, label: 'Leaders' },
    { path: '/nominations', icon: FilePlus, label: 'Nominate' },
    { path: '/profile', icon: User, label: 'Profile' },
  ];
  
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 md:hidden bg-black-primary/95 backdrop-blur-md border-t border-gold-primary/20"
         style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="flex items-stretch h-16">
        {tabs.map(({ path, icon: Icon, label }) => {
          const isActive = location.pathname === path;
          return (
            <Link
              key={path}
              to={path}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 relative transition-colors ${
                isActive ? 'text-gold-primary' : 'text-text-muted hover:text-white'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-0.5 bg-gold-primary rounded-full" />
              )}
              <Icon className={`w-5 h-5 ${isActive ? 'fill-gold-primary/20' : ''}`} />
              <span className="text-[10px] font-medium tracking-wide">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

// 404 Page
function NotFound() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center">
      <div className="text-8xl font-serif text-gold-primary/20 font-black mb-4">404</div>
      <h2 className="text-2xl font-serif text-white mb-4">Page Not Found</h2>
      <p className="text-text-muted mb-8 max-w-md">The page you're looking for doesn't exist or has been moved.</p>
      <Link to="/" className="px-8 py-3 bg-gold-primary text-black-primary font-bold uppercase tracking-wider text-sm rounded-sm hover:bg-gold-light transition-colors">
        Return Home
      </Link>
    </div>
  );
}

const LazyFallback = (
  <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4">
    <div className="w-10 h-10 rounded-full border-2 border-gold-primary/30 border-t-gold-primary animate-spin" />
    <span className="text-gold-primary/60 text-sm uppercase tracking-widest">Loading...</span>
  </div>
);

export default function App() {
  const location = useLocation();
  
  return (
    <ErrorBoundary>
      <Layout>
        <Suspense fallback={LazyFallback}>
          <AnimatePresence mode="wait">
            <Routes location={location}>
              <Route path="/" element={<PageTransition><Home /></PageTransition>} />
              <Route path="/awards" element={<PageTransition><Awards /></PageTransition>} />
              <Route path="/nominations" element={<PageTransition><Nominations /></PageTransition>} />
              <Route path="/leaderboard" element={<PageTransition><Leaderboard /></PageTransition>} />
              <Route path="/live-voting" element={<PageTransition><LiveVoting /></PageTransition>} />
              <Route path="/vote" element={<PageTransition><Vote /></PageTransition>} />
              <Route path="/guest-edit/:schoolId/:token" element={<PageTransition><GuestEdit /></PageTransition>} />
              <Route path="/event-registration" element={<PageTransition><EventRegistration /></PageTransition>} />
              <Route path="/winners" element={<PageTransition><Winners /></PageTransition>} />
              <Route path="/admin" element={
                <ProtectedRoute allowedRoles={['admin', 'superadmin', 'counter']}>
                  <PageTransition><Admin /></PageTransition>
                </ProtectedRoute>
              } />
              <Route path="/profile" element={
                <ProtectedRoute allowedRoles={['user', 'admin', 'superadmin', 'counter']}>
                  <PageTransition><Profile /></PageTransition>
                </ProtectedRoute>
              } />
              <Route path="/about" element={<PageTransition><About /></PageTransition>} />
              <Route path="/privacy" element={<PageTransition><Privacy /></PageTransition>} />
              <Route path="/rules" element={<PageTransition><RulesAndRegulations /></PageTransition>} />
              <Route path="*" element={<PageTransition><NotFound /></PageTransition>} />
            </Routes>
          </AnimatePresence>
        </Suspense>
      </Layout>
    </ErrorBoundary>
  );
}
