'use client';
// Page transition: a short fade + a red line sweeping across the top when the top-level section changes (e.g. /news → /teams).
// Opacity only on the wrapper — a transform here would break the position:fixed header inside.
// The first load is not animated (no hidden content before hydration); reducedMotion="user" covers OS settings
// (the sweep then skips to full width and only fades out).
import { MotionConfig, motion } from 'motion/react';
import { useEffect } from 'react';

let navigated = false;

export default function Template({ children }: { children: React.ReactNode }) {
  const animate = navigated;
  useEffect(() => { navigated = true; }, []);
  return (
    <MotionConfig reducedMotion="user">
      {animate ? (
        <motion.div
          className="pt-wipe"
          aria-hidden="true"
          initial={{ scaleX: 0, opacity: 1 }}
          animate={{ scaleX: 1, opacity: [1, 1, 0] }}
          transition={{ duration: 0.5, ease: [0.2, 0.9, 0.25, 1], opacity: { duration: 0.5, times: [0, 0.6, 1] } }}
        />
      ) : null}
      <motion.div initial={animate ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: 0.22, ease: 'easeOut' }}>
        {children}
      </motion.div>
    </MotionConfig>
  );
}
