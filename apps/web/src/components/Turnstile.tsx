import { useEffect, useRef } from 'react';

declare global {
  interface Window { turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id: string) => void; remove: (id: string) => void } }
}
let scriptP: Promise<void> | null = null;
function loadScript() {
  scriptP ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true; s.onload = () => resolve(); s.onerror = () => { scriptP = null; reject(new Error('CAPTCHA failed to load')); };
    document.head.appendChild(s);
  });
  return scriptP;
}

/** Cloudflare Turnstile bot check. Rendered only when the server reports a site key. */
export function Turnstile({ siteKey, onToken }: { siteKey: string; onToken: (t: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id: string | undefined;
    let alive = true;
    loadScript().then(() => {
      if (!alive || !ref.current || !window.turnstile) return;
      id = window.turnstile.render(ref.current, { sitekey: siteKey, callback: onToken, 'expired-callback': () => onToken(''), theme: 'auto' });
    }).catch(() => onToken(''));
    return () => { alive = false; if (id) window.turnstile?.remove(id); };
  }, [siteKey, onToken]);
  return <div ref={ref} className="min-h-[65px]" />;
}
