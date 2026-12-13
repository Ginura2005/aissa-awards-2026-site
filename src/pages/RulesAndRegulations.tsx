import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Scale, AlertTriangle, ShieldAlert, Instagram, Facebook, Linkedin, MessageCircle, Trophy, Clock } from 'lucide-react';
import { motion } from 'framer-motion';

export default function RulesAndRegulations() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-20">
      {/* Header */}
      <div className="text-center mb-16 relative">
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <ShieldCheck className="h-16 w-16 text-gold-primary mx-auto mb-6" />
        </motion.div>
        <h1 className="text-4xl md:text-5xl font-bold font-serif text-white mb-4">Official Voting Rules & Regulations</h1>
        <div className="h-1 w-24 bg-gold-primary mx-auto mb-6" />
        <p className="text-gold-light/60 uppercase tracking-[0.2em] text-sm font-bold">"Most Popular School" Category</p>
      </div>

      <div className="prose prose-invert prose-gold max-w-none space-y-12">
        {/* Intro */}
        <p className="text-text-secondary text-lg leading-relaxed text-center max-w-3xl mx-auto">
          The "Most Popular School" category is designed to measure the true, organic reach and support of participating schools across the nation. To ensure absolute fairness, integrity, and a level playing field for all Sri Lankan students, the AISSA Executive Committee has established the following official voting guidelines and security protocols.
        </p>

        {/* Section 1 */}
        <div className="bg-black-surface border border-white/5 p-8 rounded-lg shadow-lg relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-1 h-full bg-gold-primary" />
          <h2 className="text-2xl font-serif text-gold-primary mb-6 flex items-center gap-3">
            <Scale className="w-6 h-6" /> 1. The Official Point System
          </h2>
          <p className="text-text-secondary mb-6">
            Votes are collected across four major social media platforms. Because different platforms require different levels of organic engagement, the point weightage is distributed as follows:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-black-primary p-4 rounded-md border border-white/5 flex items-center gap-4">
              <Instagram className="w-8 h-8 text-pink-500" />
              <div>
                <div className="font-bold text-white">Instagram</div>
                <div className="text-xs text-text-muted">Follow Page & React = <span className="text-gold-primary font-bold">1.5 Points</span></div>
              </div>
            </div>
            <div className="bg-black-primary p-4 rounded-md border border-white/5 flex items-center gap-4">
              <Linkedin className="w-8 h-8 text-blue-500" />
              <div>
                <div className="font-bold text-white">LinkedIn</div>
                <div className="text-xs text-text-muted">Follow Page & React = <span className="text-gold-primary font-bold">1.5 Points</span></div>
              </div>
            </div>
            <div className="bg-black-primary p-4 rounded-md border border-white/5 flex items-center gap-4">
              <Facebook className="w-8 h-8 text-blue-600" />
              <div>
                <div className="font-bold text-white">Facebook</div>
                <div className="text-xs text-text-muted">Follow Page & React = <span className="text-gold-primary font-bold">1.0 Point</span></div>
              </div>
            </div>
            <div className="bg-black-primary p-4 rounded-md border border-white/5 flex items-center gap-4">
              <MessageCircle className="w-8 h-8 text-green-500" />
              <div>
                <div className="font-bold text-white">WhatsApp</div>
                <div className="text-xs text-text-muted">Follow Channel & React = <span className="text-gold-primary font-bold">0.8 Points</span></div>
              </div>
            </div>
          </div>
        </div>

        {/* Section 2 */}
        <div className="bg-black-surface border border-white/5 p-8 rounded-lg shadow-lg relative">
          <h2 className="text-2xl font-serif text-white mb-6">2. General Voting Requirements</h2>
          <p className="text-text-secondary mb-6">To ensure votes are legitimate and come from real supporters, every single vote is subject to the following baseline rules:</p>
          <ul className="space-y-4 text-text-secondary">
            <li className="flex items-start gap-3">
              <div className="mt-1 w-2 h-2 rounded-full bg-gold-primary flex-shrink-0" />
              <div><strong className="text-white">The Mandatory Follow Rule:</strong> A reaction (Like/Love, etc.) will only be considered valid if the user reacting is also a follower of the official AISSA account on that respective platform.</div>
            </li>
            <li className="flex items-start gap-3">
              <div className="mt-1 w-2 h-2 rounded-full bg-gold-primary flex-shrink-0" />
              <div><strong className="text-white">Valid Engagement:</strong> Only standard reactions on the official posts published by the AISSA media team will be counted.</div>
            </li>
          </ul>
        </div>

        {/* Section 3 */}
        <div className="bg-black-surface border border-white/5 p-8 rounded-lg shadow-lg relative">
          <h2 className="text-2xl font-serif text-white mb-6 flex items-center gap-3">
            <ShieldAlert className="w-6 h-6 text-blue-400" /> 3. Anti-Bot & Vote Verification Protocol
          </h2>
          <p className="text-text-secondary mb-8">
            The AISSA technical team actively monitors all platforms for coordinated bot attacks, auto-clicker scripts, and purchased engagement. We employ a strict Multi-Tiered Vote Auditing Process before any points are finalized and added to the leaderboard. All raw reaction counts are subjected to the following verification matrix:
          </p>
          
          <div className="space-y-6">
            <div className="border-l-2 border-blue-500/50 pl-4">
              <h3 className="text-lg font-bold text-white mb-2">Phase 1: Quantitative Baseline Analysis</h3>
              <p className="text-sm text-text-muted">Initial reaction counts are tallied across all platforms. Our systems monitor for anomalous engagement spikes (e.g., an unnatural influx of hundreds of reactions within seconds). Posts exhibiting this behavior are immediately flagged for deep-level auditing.</p>
            </div>
            <div className="border-l-2 border-purple-500/50 pl-4">
              <h3 className="text-lg font-bold text-white mb-2">Phase 2: Targeted Profile Auditing (Authenticity Checks)</h3>
              <p className="text-sm text-text-muted mb-3">Flagged accounts and randomly sampled voter batches undergo strict authenticity verification. Votes are immediately disqualified if they trigger our inauthentic behavior parameters, which include, but are not limited to:</p>
              <ul className="text-sm text-text-muted space-y-2 list-disc list-inside ml-2">
                <li><strong className="text-gray-300">Network Analysis:</strong> Evaluating the ratio of followers to following to identify "shell" or "farm" accounts.</li>
                <li><strong className="text-gray-300">Account Vintage:</strong> Verifying the creation date of the profiles to filter out "burner" accounts mass-created specifically to manipulate this competition.</li>
                <li><strong className="text-gray-300">Geographic Relevance:</strong> AISSA is an exclusive Sri Lankan national competition. Accounts must demonstrate localized relevance or legitimate connections to the Sri Lankan student and educational community. Votes originating from international bot farms or suspicious geographic locations are instantly voided.</li>
              </ul>
            </div>
            <div className="border-l-2 border-green-500/50 pl-4">
              <h3 className="text-lg font-bold text-white mb-2">Phase 3: Final Score Calibration</h3>
              <p className="text-sm text-text-muted">Once the audit is complete, all inauthentic, bot-generated, or non-follower reactions are purged from the raw data. Only verified, organic votes are translated into points.</p>
            </div>
          </div>
        </div>

        {/* Section 4 */}
        <div className="bg-black-surface border border-white/5 p-8 rounded-lg shadow-lg relative">
          <h2 className="text-2xl font-serif text-white mb-6 flex items-center gap-3">
            <Clock className="w-6 h-6 text-gold-primary" /> 4. Leaderboard Update Schedule & Delays
          </h2>
          <p className="text-text-secondary mb-4">
            To ensure the highest level of accuracy, the official counting teams process votes in approximately <strong className="text-white">4-hour cycles</strong>. The leaderboard is updated as rapidly as we receive these verified counts.
          </p>
          <div className="bg-gold-primary/10 border-l-4 border-gold-primary p-4 rounded-r-md">
            <p className="text-sm text-gold-light">
              <strong className="block text-white mb-1">Why might updates be delayed?</strong>
              The proliferation of automated bots and unnatural engagement spikes significantly complicates our verification process. When we detect suspicious activity, our systems require additional time to meticulously filter out inauthentic votes. In short: <strong className="text-gold-primary">more bot activity and artificial spikes directly result in a harder verification process and a delayed leaderboard.</strong> We appreciate your patience as we ensure every point awarded is 100% legitimate.
            </p>
          </div>
        </div>

        {/* Section 5 */}
        <div className="bg-red-950/20 border border-red-500/20 p-8 rounded-lg shadow-lg relative">
          <h2 className="text-2xl font-serif text-red-400 mb-6 flex items-center gap-3">
            <AlertTriangle className="w-6 h-6" /> 5. Penalties & Disqualifications
          </h2>
          <p className="text-text-secondary font-bold mb-6">AISSA holds a zero-tolerance policy for digital manipulation.</p>
          <ul className="space-y-4 text-text-secondary">
            <li className="flex items-start gap-3">
              <div className="mt-1 w-2 h-2 rounded-full bg-red-500 flex-shrink-0" />
              <div><strong className="text-red-200">Vote Wiping:</strong> Any school found to be the beneficiary of coordinated bot attacks will have those specific inauthentic reactions completely wiped from their final tally.</div>
            </li>
            <li className="flex items-start gap-3">
              <div className="mt-1 w-2 h-2 rounded-full bg-red-500 flex-shrink-0" />
              <div><strong className="text-red-200">Point Deductions:</strong> If a school's supporters are found to be repeatedly and maliciously utilizing automation scripts (such as WhatsApp auto-reactors) to artificially inflate numbers, the AISSA committee reserves the right to apply point penalties to that school's overall score.</div>
            </li>
            <li className="flex items-start gap-3">
              <div className="mt-1 w-2 h-2 rounded-full bg-red-500 flex-shrink-0" />
              <div><strong className="text-red-200">Final Authority:</strong> The AISSA Executive Committee reserves the right to make the final, non-negotiable determination on the authenticity of any vote to protect the hard work and genuine school spirit of legitimate students.</div>
            </li>
          </ul>
        </div>
        
        {/* Footer Note */}
        <div className="text-center text-sm text-text-muted pt-8 pb-4">
          <p>By participating in the AISSA Awards, all schools and their supporters agree to abide by these digital integrity guidelines.</p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-4 justify-center pt-8 border-t border-white/10">
          <Link to="/leaderboard" className="inline-flex justify-center items-center gap-2 px-8 py-4 bg-gold-primary text-black-primary font-bold uppercase tracking-wider text-sm rounded-sm hover:bg-gold-light transition-colors shadow-[0_0_30px_rgba(212,175,55,0.2)]">
            <Trophy className="w-4 h-4" /> View Leaderboard
          </Link>
          <div className="flex gap-2 justify-center">
            <a href="https://whatsapp.com/channel/0029Va7g0oWKGGG8Ugu6a21d" target="_blank" rel="noreferrer" className="flex items-center justify-center px-4 py-4 border border-white/20 text-white hover:bg-white/5 rounded-sm transition-colors" title="Official WhatsApp">
              <MessageCircle className="w-5 h-5 text-green-500" />
            </a>
            <a href="https://instagram.com/aissa_sl" target="_blank" rel="noreferrer" className="flex items-center justify-center px-4 py-4 border border-white/20 text-white hover:bg-white/5 rounded-sm transition-colors" title="Official Instagram">
              <Instagram className="w-5 h-5 text-pink-500" />
            </a>
            <a href="https://www.facebook.com/aissasrilanka/" target="_blank" rel="noreferrer" className="flex items-center justify-center px-4 py-4 border border-white/20 text-white hover:bg-white/5 rounded-sm transition-colors" title="Official Facebook">
              <Facebook className="w-5 h-5 text-blue-600" />
            </a>
            <a href="https://www.linkedin.com/company/aissa-sl" target="_blank" rel="noreferrer" className="flex items-center justify-center px-4 py-4 border border-white/20 text-white hover:bg-white/5 rounded-sm transition-colors" title="Official LinkedIn">
              <Linkedin className="w-5 h-5 text-blue-500" />
            </a>
          </div>
        </div>

      </div>
    </div>
  );
}
