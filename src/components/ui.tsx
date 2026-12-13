import React, { useEffect, useRef, useState, ReactNode, HTMLAttributes } from 'react';

/** Animated number counter that counts up when visible */
export function AnimatedCounter({ end, duration = 2000, suffix = '', prefix = '' }: { end: number; duration?: number; suffix?: string; prefix?: string }) {
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !started.current) {
        started.current = true;
        const startTime = performance.now();
        const animate = (now: number) => {
          const elapsed = now - startTime;
          const progress = Math.min(elapsed / duration, 1);
          // Ease-out cubic
          const eased = 1 - Math.pow(1 - progress, 3);
          setCount(Math.floor(eased * end));
          if (progress < 1) requestAnimationFrame(animate);
        };
        requestAnimationFrame(animate);
      }
    }, { threshold: 0.3 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [end, duration]);

  return <span ref={ref}>{prefix}{count}{suffix}</span>;
}

/** Scroll-triggered reveal wrapper */
export function ScrollReveal({ children, className = '', delay = 0, ...props }: { children: ReactNode; className?: string; delay?: number } & HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.1 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(30px)',
        transition: `opacity 0.7s ease-out ${delay}s, transform 0.7s ease-out ${delay}s`,
      }}
      {...props}
    >
      {children}
    </div>
  );
}

/** Step progress bar for multi-step forms */
export function StepProgress({ currentStep, totalSteps, labels }: { currentStep: number; totalSteps: number; labels: string[] }) {
  return (
    <div className="flex items-center w-full mb-8">
      {Array.from({ length: totalSteps }, (_, i) => {
        const stepNum = i + 1;
        const isActive = stepNum === currentStep;
        const isCompleted = stepNum < currentStep;
        return (
          <div key={i} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold border-2 transition-all duration-300 ${
                isCompleted ? 'bg-gold-primary text-black-primary border-gold-primary' :
                isActive ? 'bg-gold-primary/20 text-gold-primary border-gold-primary shadow-[0_0_15px_rgba(212,175,55,0.3)]' :
                'bg-black-surface text-text-muted border-border-subtle'
              }`}>
                {isCompleted ? '✓' : stepNum}
              </div>
              <span className={`text-[10px] mt-2 uppercase tracking-wider font-medium ${
                isActive ? 'text-gold-primary' : isCompleted ? 'text-text-secondary' : 'text-text-muted'
              }`}>
                {labels[i]}
              </span>
            </div>
            {i < totalSteps - 1 && (
              <div className={`flex-1 h-[2px] mx-2 mt-[-18px] transition-colors duration-300 ${
                isCompleted ? 'bg-gold-primary' : 'bg-border-subtle'
              }`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Skeleton loading card */
export function SkeletonCard({ lines = 3, height }: { lines?: number; height?: string; key?: any }) {
  return (
    <div className={`glass-card rounded-sm p-6 ${height || ''}`}>
      <div className="skeleton h-4 w-1/3 mb-4" />
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className={`skeleton h-3 mb-3 ${i === lines - 1 ? 'w-2/3' : 'w-full'}`} />
      ))}
    </div>
  );
}

/** CSV export utility */
export function exportToCSV(data: any[], filename: string) {
  if (!data.length) return;
  const headers = Object.keys(data[0]);
  const csv = [
    headers.join(','),
    ...data.map(row => headers.map(h => {
      const val = row[h] ?? '';
      // Escape commas and quotes
      const str = String(val).replace(/"/g, '""');
      return str.includes(',') || str.includes('"') || str.includes('\n') ? `"${str}"` : str;
    }).join(','))
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${filename}_${new Date().toISOString().split('T')[0]}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

/** Parse CSV text into array of objects */
export function parseCSV(text: string): any[] {
  const lines = text.trim().split('\n');
  if (lines.length < 2) return [];
  
  const parseLine = (line: string) => {
    const row = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '"') {
        inQuotes = !inQuotes;
      } else if (line[i] === ',' && !inQuotes) {
        row.push(cur.trim());
        cur = '';
      } else {
        cur += line[i];
      }
    }
    row.push(cur.trim());
    return row.map(v => v.replace(/^"|"$/g, '').trim());
  };

  const headers = parseLine(lines[0]);
  return lines.slice(1).map(line => {
    const values = parseLine(line);
    const obj: any = {};
    headers.forEach((h, i) => {
      const num = Number(values[i]);
      obj[h] = !isNaN(num) && values[i] !== '' ? num : values[i] || '';
    });
    return obj;
  });
}
