'use client';
// Scroll reveal with Motion (whileInView). Used on the home page in place of the CSS .rv class.
// stagger: each child is wrapped (.mv-i) and comes in one after another (60 ms apart) — for card grids.
// Under prefers-reduced-motion it only fades (MotionConfig in app/template.tsx); <noscript> in layout keeps it visible without JS.
import { motion } from 'motion/react';
import { Children } from 'react';

const EASE = [0.2, 0.75, 0.2, 1] as const;
const item = { hidden: { opacity: 0, y: 20 }, shown: { opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE } } };

export function Reveal({ className, delay = 0, stagger = false, children }: { className?: string; delay?: number; stagger?: boolean; children: React.ReactNode }) {
  const cls = className ? `mv ${className}` : 'mv';
  const viewport = { once: true, margin: '0px 0px -8% 0px' };
  if (stagger) {
    return (
      <motion.div className={className} initial="hidden" whileInView="shown" viewport={viewport} transition={{ staggerChildren: 0.06, delayChildren: delay * 0.06 }}>
        {Children.map(children, (c) => <motion.div className="mv-i" variants={item}>{c}</motion.div>)}
      </motion.div>
    );
  }
  return (
    <motion.div
      className={cls}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={viewport}
      transition={{ duration: 0.45, ease: EASE, delay: delay * 0.06 }}
    >
      {children}
    </motion.div>
  );
}
