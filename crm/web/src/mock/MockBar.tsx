import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { CURRENT_PHASE, SCENARIOS, getScenario, setScenario, type Scenario } from './config';

/** Faixa do protótipo: avisa que os dados são falsos e deixa testar situações diferentes. */
export function MockBar() {
  const [open, setOpen] = useState(false);
  const current = getScenario();
  const pick = (s: Scenario) => { setScenario(s); window.location.reload(); };
  return (
    <div className="mockbar">
      <button className="mockbar-pill" onClick={() => setOpen((o) => !o)}>
        <FlaskConical size={15} /> <span className="mockbar-long">Protótipo · fase {CURRENT_PHASE} · dados falsos ·</span><span className="mockbar-short">Teste ·</span> <b>{SCENARIOS.find((s) => s.id === current)?.label}</b>
      </button>
      {open && (
        <div className="mockbar-panel">
          <b>Testar situações</b>
          <p className="cell-sub" style={{ margin: '2px 0 10px' }}>Escolha uma situação e veja como o sistema reage.</p>
          {SCENARIOS.map((s) => (
            <button key={s.id} className={`mockbar-opt${s.id === current ? ' on' : ''}`} onClick={() => pick(s.id)}>
              <span>{s.label}</span><small>{s.help}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
