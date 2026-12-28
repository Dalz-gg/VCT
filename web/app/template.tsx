'use client';
// Page transition: a short fade when the top-level section changes (e.g. /news → /teams).
// Opacity only — a transform here would break the position:fixed header inside.
// The first load is not animated (no hidden content before hydration); reducedMotion="user" covers OS settings.
import { MotionConfig, motion } from 'motion/react';
import { useEffect } from 'react';

let navigated = false;

export default function Template({ children }: { children: React.ReactNode }) {
  const animate = navigated;
  useEffect(() => { navigated = true; }, []);
  return (
    <MotionConfig reducedMotion="user">
      <motion.div initial={animate ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: 0.22, ease: 'easeOut' }}>
        {children}
      </motion.div>
    </MotionConfig>
  );
}
