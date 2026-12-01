/** Mostra a folha A4 do orçamento inteira, encolhida para caber na largura (computador ou celular). */
import { useEffect, useRef, useState, type RefObject } from 'react';

export function ScaledSheet({ html, title, frameRef, className, id }: { html: string; title: string; frameRef?: RefObject<HTMLIFrameElement | null>; className?: string; id?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  const [h, setH] = useState(1200);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / 860)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className={className ?? 'quote-preview'} ref={box} style={{ height: h * scale }}>
      <iframe
        id={id} ref={frameRef} title={title} srcDoc={html} sandbox="allow-same-origin allow-modals"
        style={{ width: 860, height: h, transform: `scale(${scale})` }}
        onLoad={(e) => { const d = e.currentTarget.contentDocument; if (d) setH(Math.max(1000, d.documentElement.scrollHeight)); }}
      />
    </div>
  );
}
