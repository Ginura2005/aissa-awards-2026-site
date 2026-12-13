import React from 'react';

export default function Privacy() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-20">
      <div className="text-center mb-16">
        <h1 className="text-4xl md:text-5xl font-bold font-serif mb-6">Privacy Statement</h1>
        <div className="h-1 w-24 bg-gold-primary mx-auto mb-8"></div>
      </div>

      <div className="prose prose-invert max-w-none text-text-secondary leading-relaxed space-y-8">
        
        <section className="bg-black-card border border-border-gold p-8 rounded-sm">
          <h2 className="text-2xl font-serif text-white mb-4">Data Access & Confidentiality</h2>
          <p>
            None of the data you submit will be shared with any 3rd party. Access to nomination data is strictly limited to the judging panel. This panel consists exclusively of current board members and previous AISSA board members, including the founder, as well as an anonymous judging panel consisting of AISSA education consultants. Your data will not be shared with any other party for any other purposes.
          </p>
        </section>

        <section className="bg-black-card border border-border-gold p-8 rounded-sm">
          <h2 className="text-2xl font-serif text-white mb-4">Social Media Usage</h2>
          <p>
            Logos, names, colors, and profile pictures submitted during nominations or profile creation will be used in the AISSA social media handles for the purpose of the Most Popular round and for subsequent winner announcements.
          </p>
          <div className="mt-4 p-4 bg-red-900/20 border border-red-500/50 rounded-sm text-red-200">
            <strong>Important Notice:</strong> Anyone who does not consent to having their names and images showcased in AISSA social media and the AISSA installation should <strong>not</strong> apply to AISSA awards. By submitting a nomination, you consent to these terms.
          </div>
        </section>
        
      </div>
    </div>
  );
}
