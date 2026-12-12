// First-visit intro (VALORANT-style wipe with the VCT FAN logo). Static, decorative markup in the root layout:
// hidden by CSS unless the inline <head> script (INTRO_SCRIPT) put `has-intro` on <html> before the first paint, which
// it does once per browser tab session — never on client-side navigation, never without JS, never for
// prefers-reduced-motion or crawlers. The page renders underneath the whole time; the overlay ignores clicks
// and leaves as soon as the document is ready (max ~1.3 s + a 0.4 s exit). Styles: styles/spike.css (D).
/* eslint-disable @next/next/no-img-element */
import { assetPath, SITE } from '@/lib/site';

/** sessionStorage key: the intro was shown in this tab */
const KEY = 'vctfan:intro';

/**
 * Runs in <head>. Adds html.has-intro, then html.intro-leave once the DOM (and fonts, briefly) are ready but not before
 * the logo animation (0.85 s), at the latest after 1.3 s; removes both after the exit.
 */
export const INTRO_SCRIPT =
  `try{var d=document.documentElement,s=sessionStorage;` +
  `if(!s.getItem('${KEY}')&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!navigator.webdriver&&!/bot|crawl|spider|slurp|lighthouse|headless|preview/i.test(navigator.userAgent)){` +
  `s.setItem('${KEY}','1');d.classList.add('has-intro');var t=Date.now(),z=0,` +
  `e=function(){if(z)return;z=1;d.classList.add('intro-leave');setTimeout(function(){d.classList.remove('has-intro','intro-leave')},420)},` +
  `r=function(){var f=document.fonts&&document.fonts.ready;var g=function(){setTimeout(e,Math.max(0,850-(Date.now()-t)))};f?Promise.race([f,new Promise(function(o){setTimeout(o,300)})]).then(g,g):g()};` +
  `document.readyState==='loading'?document.addEventListener('DOMContentLoaded',r):r();setTimeout(e,1300)}}catch(x){}`;

export function Intro() {
  const logo = assetPath('assets/img/site/logo.svg') ? '/assets/img/site/logo.svg' : null;
  return (
    <div className="intro" aria-hidden="true">
      <span className="intro-bg" />
      <span className="intro-slash" />
      <span className="intro-corner intro-corner--tl" />
      <span className="intro-corner intro-corner--br" />
      <span className="intro-core">
        {logo ? (
          <img className="intro-logo" src={logo} width={216} height={64} alt="" decoding="async" />
        ) : (
          <span className="intro-logo intro-logo--text">VCT <b>FAN</b></span>
        )}
        <span className="intro-bar"><i /></span>
        <span className="intro-t en">{SITE} · Unofficial Fan Guide</span>
      </span>
    </div>
  );
}
