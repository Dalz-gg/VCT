'use client';
// Scroll reveal with Motion (whileInView). Used on the home page in place of the CSS .rv class.
// Under prefers-reduced-motion it only fades (MotionConfig in app/template.tsx); <noscript> in layout keeps it visible without JS.
import { motion } from 'motion/react';

export function Reveal({ className, delay = 0, children }: { className?: string; delay?: number; children: React.ReactNode }) {
  return (
    <motion.div
      className={className ? `mv ${className}` : 'mv'}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }}
      transition={{ duration: 0.45, ease: [0.2, 0.75, 0.2, 1], delay: delay * 0.06 }}
    >
      {children}
    </motion.div>
  );
}
