import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import './ui.css';

function loadStyles(href: string) {
  return new Promise<void>((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = () => resolve();
    link.onerror = reject;
    document.head.append(link);
  });
}

// One CSS request and one module import per page on the first visit. If the
// session expired or a deploy retired a chunk, start a fresh authenticated load.
function page(load: () => Promise<{ default: ComponentType }>, css?: string) {
  return lazy(async () => {
    try {
      const [module] = await Promise.all([load(), css && loadStyles(css)]);
      return module;
    } catch {
      return { default: () => (
        <main className="wrap">
          <p role="alert">โหลดหน้านี้ไม่ได้ โปรดเปิดอีกครั้งเพื่อตรวจสอบการเข้าสู่ระบบ</p>
          <button onClick={() => location.reload()}>โหลดใหม่</button>
        </main>
      ) };
    }
  });
}

const Fusion = page(() => import('./v3/FusionPreview'), '/fusion.css');
const Triad = page(() => import('./TriadPreview'), '/triad.css');
const Classic = page(() => import('./Classic'));

function route(hash: string) {
  if (hash === '#v2') return Triad;
  if (
    hash === '#triad' ||
    hash === '#fusion' ||
    (!hash && location.hostname.startsWith('pulse-arcade-math-preview.'))
  )
    return Fusion;
  return Classic;
}

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => {
      setHash(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const Page = route(hash);
  return (
    <Suspense fallback={<p className="wrap" role="status">กำลังโหลด…</p>}>
      <Page />
    </Suspense>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
