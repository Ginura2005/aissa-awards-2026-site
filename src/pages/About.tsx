import { useState, useEffect } from 'react';
import { ChevronDown, ChevronUp, MessageCircle, Users, Building2, Award, MapPin } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { AnimatedCounter, ScrollReveal } from '../components/ui';

export default function About() {
  const [deadline, setDeadline] = useState<string>('July 15, 2025');

  useEffect(() => {
    const cachedSettings = sessionStorage.getItem('aissa_settings');
    if (cachedSettings) {
      const data = JSON.parse(cachedSettings);
      if (data.nominationDeadline) {
        setDeadline(new Date(data.nominationDeadline).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }));
      }
    } else {
      getDoc(doc(db, 'settings', 'global')).then(snap => {
        if (snap.exists()) {
          const data = snap.data();
          sessionStorage.setItem('aissa_settings', JSON.stringify(data));
          if (data.nominationDeadline) {
            setDeadline(new Date(data.nominationDeadline).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }));
          }
        }
      }).catch(console.error);
    }
  }, []);

  const faqs = [
    {
      q: 'Who can submit nominations?',
      a: 'Any registered member, science union, or district coordinator under AISSA can submit a nomination for relevant categories. School awards must be submitted with the certification of the Teacher-in-Charge.',
    },
    {
      q: 'What is the point system?',
      a: 'The Point System is a meticulously designed model by AISSA to facilitate objective selection. Points are awarded based on achievements in registered events, attendance, and specific impact metrics rather than subjective opinion.',
    },
    {
      q: 'How does the Most Popular round work?',
      a: "The Most Popular School Science Society award is determined by social media engagement. Schools submit their post links, and counts are monitored and updated by the AISSA crew based on engagements on the official AISSA social media handles.",
    },
    {
      q: 'What documents are required?',
      a: 'Requirements vary by award but typically include project reports (PDF), event photos, certificates of achievement, and for school awards, teacher certification.',
    },
    {
      q: 'When is the submission deadline?',
      a: `All nominations and supporting documents must be submitted before ${deadline}.`,
    },
    {
      q: 'How are winners selected?',
      a: 'Winners are selected based on the automated point system. For qualitative awards (like specific projects), a judging panel evaluates the impact, innovation, and reach.',
    },
  ];

  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const infoCards = [
    {
      icon: <Building2 className="h-8 w-8 text-gold-primary" />,
      title: 'Introduction',
      text: 'The All Island Schools Science Association (AISSA) is an association formed by members of school science societies spread across the island in a collaborative effort to bring together science enthusiasts. Our goal is to foster scientific education, research, and collaboration.',
    },
    {
      icon: <Award className="h-8 w-8 text-gold-primary" />,
      title: 'Our Vision',
      text: 'Empowering upcoming generations with skills and mindset to pursue leading roles in the fields of science and technology for the advancement of our nation and beyond.',
    },
    {
      icon: <Users className="h-8 w-8 text-gold-primary" />,
      title: 'Our Mission',
      text: 'Igniting passion for scientific exploration and fostering innovative thinking among school students across the island, creating dynamic and equally accessible learning environments.',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 py-20">
      {/* Header */}
      <div className="text-center mb-16">
        <h1 className="text-4xl md:text-5xl font-bold font-serif mb-6">About AISSA</h1>
        <div className="h-1 w-24 bg-gold-primary mx-auto mb-8" />
        <p className="text-text-secondary max-w-xl mx-auto">
          Sri Lanka's premier school science network, connecting students across the island.
        </p>
      </div>

      {/* Info Cards — Introduction, Vision, Mission */}
      <div className="grid md:grid-cols-3 gap-6 mb-20">
        {infoCards.map((card, i) => (
          <ScrollReveal key={i} delay={i * 0.1} className="bg-black-card border border-border-gold rounded-sm p-6 flex flex-col gap-4 hover:border-gold-primary/50 transition-colors duration-300">
            <div className="w-12 h-12 rounded-sm bg-gold-primary/10 border border-gold-primary/20 flex items-center justify-center flex-shrink-0">
              {card.icon}
            </div>
            <div>
              <h3 className="text-lg font-serif text-white mb-2">{card.title}</h3>
              <p className="text-sm text-text-secondary leading-relaxed">{card.text}</p>
            </div>
          </ScrollReveal>
        ))}
      </div>

      {/* Stats Banner */}
      <ScrollReveal className="bg-black-elevated border border-border-gold rounded-sm p-8 mb-20">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
          {[
            { label: 'Districts', end: 25, icon: <MapPin className="h-5 w-5 text-gold-primary" /> },
            { label: 'Member Schools', end: 100, suffix: '+', icon: <Building2 className="h-5 w-5 text-gold-primary" /> },
            { label: 'Award Categories', end: 7, icon: <Award className="h-5 w-5 text-gold-primary" /> },
            { label: 'Years Running', end: 3, suffix: '+', icon: <Users className="h-5 w-5 text-gold-primary" /> },
          ].map((stat, i) => (
            <div key={i} className="flex flex-col items-center gap-2">
              {stat.icon}
              <div className="text-3xl font-black text-gold-primary">
                <AnimatedCounter end={stat.end} suffix={stat.suffix || ''} />
              </div>
              <div className="text-xs uppercase tracking-widest text-text-muted">{stat.label}</div>
            </div>
          ))}
        </div>
      </ScrollReveal>

      {/* FAQ */}
      <div className="mb-12">
        <h2 className="text-3xl font-serif text-center mb-10">Frequently Asked Questions</h2>

        <div className="space-y-3">
          {faqs.map((faq, idx) => (
            <ScrollReveal key={idx} delay={idx * 0.05} className="bg-black-card border border-border-gold rounded-sm overflow-hidden hover:border-gold-primary/30 transition-colors duration-300">
              <button
                className="w-full text-left px-6 py-4 flex justify-between items-center gap-4 text-white hover:bg-black-elevated transition-colors"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
              >
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-black text-gold-primary/50 uppercase tracking-widest w-5 flex-shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="font-medium text-sm md:text-base">{faq.q}</span>
                </div>
                {openFaq === idx
                  ? <ChevronUp className="h-5 w-5 text-gold-primary flex-shrink-0" />
                  : <ChevronDown className="h-5 w-5 text-text-muted flex-shrink-0" />
                }
              </button>

              <div
                className={`overflow-hidden transition-all duration-300 ease-in-out ${openFaq === idx ? 'max-h-96' : 'max-h-0'}`}
              >
                <div className="px-6 pb-5 pt-2 border-t border-border-gold/50">
                  <p className="text-text-secondary text-sm leading-relaxed pl-8">{faq.a}</p>
                </div>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </div>

      {/* Contact CTA */}
      <div className="mt-16 text-center border-t border-border-gold pt-12">
        <h2 className="text-2xl font-serif text-white mb-3">Need More Help?</h2>
        <p className="text-text-secondary mb-8 text-sm">Reach out to our team directly on WhatsApp or visit our main website.</p>
        <div className="flex flex-col sm:flex-row justify-center gap-4">
          <a
            href={`https://wa.me/${import.meta.env.VITE_CONTACT_WHATSAPP || ''}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-green-600 text-white rounded-sm font-bold shadow-lg hover:bg-green-500 hover:-translate-y-1 transition-all duration-200"
          >
            <MessageCircle className="w-5 h-5" />
            Contact on WhatsApp
          </a>
          <a
            href="https://aissa.lk"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-8 py-4 border border-gold-primary text-gold-primary rounded-sm font-bold shadow-lg hover:bg-gold-primary/10 hover:-translate-y-1 transition-all duration-200"
          >
            Visit aissa.lk
          </a>
        </div>
      </div>
    </div>
  );
}
