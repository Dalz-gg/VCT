'use client';
// Progressive enhancement for the server-rendered page (port of assets/js/site.js).
// Every piece of content is readable without JS; these hooks only add motion and interaction,
// and skip animation under prefers-reduced-motion. They re-run on each client-side navigation.
import { usePathname } from 'next/navigation';
import { useDisclosures } from '../enhance/useDisclosures';
import { useFilters } from '../enhance/useFilters';
import { useHeader } from '../enhance/useHeader';
import { useHistoryTimeline } from '../enhance/useHistory';
import { useMenu } from '../enhance/useMenu';
import { useParallax } from '../enhance/useParallax';
import { useReveal } from '../enhance/useReveal';
import { useSubnav } from '../enhance/useSubnav';
import { useTabs } from '../enhance/useTabs';

export function Enhancer() {
  const key = usePathname();
  useHeader(key);
  useSubnav(key);
  useMenu(key);
  useReveal(key);
  useDisclosures(key);
  useTabs(key);
  useFilters(key);
  useHistoryTimeline(key);
  useParallax(key);
  return null;
}
