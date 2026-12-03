/** Resposta ao cliente (LGPD): todos os dados que a gráfica tem dele, em PDF para entregar em mãos. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Printer, ShieldCheck } from 'lucide-react';
import { api, openPdf } from '../lib/api';
import { IS_MOCK } from '../mock/config';
import { Loading, Modal } from '../components/ui';
import { ScaledSheet } from '../lib/quote/ScaledSheet';
import { lgpdFileName, lgpdHtml, type LgpdData } from '../lib/orderdocs/html';

interface Report { data: LgpdData; request: { protocolo: string; abertoEm: string; canal: string } | null }
const CANAIS: [string, string][] = [['BALCAO', 'Balcão'], ['WHATSAPP', 'WhatsApp'], ['EMAIL', 'E-mail'], ['TELEFONE', 'Telefone']];
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Fortaleza' });

export function LgpdReport({ customerId, onClose }: { customerId: string; onClose: () => void }) {
  const [r, setR] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requestedAt, setRequestedAt] = useState<string | null>(null);
  const [channel, setChannel] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  const load = useCallback(async (body: Record<string, string | null>) => {
    setError(null);
    try { setR(await api<Report>(`/api/customers/${customerId}/lgpd-report`, { method: 'POST', body })); } catch (e) { setError((e as Error).message); }
  }, [customerId]);
  useEffect(() => { void load({}); }, [load]);
  const html = useMemo(() => (r ? lgpdHtml(r.data) : ''), [r]);

  function change(date: string | null, ch: string | null) {
    setRequestedAt(date); setChannel(ch);
    void load({ requestedAt: date, channel: ch });
  }
  async function print() {
    if (!IS_MOCK) {
      try { await openPdf(`/api/customers/${customerId}/lgpd-report/pdf`, { requestedAt, channel }); } catch (e) { setMsg((e as Error).message); }
      return;
    }
    const w = frame.current?.contentWindow;
    try { if (!w) throw new Error(); w.focus(); w.print(); } catch { setMsg('Este navegador bloqueou a impressão aqui. No CRM instalado, o botão baixa o PDF pronto.'); }
  }

  const dateVal = requestedAt ?? (r ? new Date(r.data.requestedAt).toLocaleDateString('sv-SE', { timeZone: 'America/Fortaleza' }) : today());
  const chVal = channel ?? r?.request?.canal ?? 'BALCAO';

  return (
    <Modal title={r ? `Dados do cliente (LGPD): ${r.data.customer.name}` : 'Dados do cliente (LGPD)'} onClose={onClose} wide>
      {error && <div className="alert error" role="alert">{error}</div>}
      {!r && !error ? <Loading /> : r && (
        <div className="quote-grid">
          <div className="form quote-side">
            <p className="cell-sub" style={{ margin: 0 }}><FileText size={13} /> Quando o cliente pede "quero ver os meus dados", a lei dá <b>15 dias</b> para responder. Este documento junta tudo: cadastro, pedidos, pagamentos, links enviados e com quem compartilhamos.</p>
            {r.request
              ? <div className="alert ok" role="status">Pedido registrado: <b>{r.request.protocolo}</b>. O protocolo sai no documento.</div>
              : <div className="alert warn" role="status">Nenhum pedido "ver meus dados" aberto para este cliente. Registre em Configurações &gt; LGPD para contar o prazo.</div>}
            <div className="row2">
              <div className="field"><label htmlFor="lg-data">Pedido feito em</label><input id="lg-data" className="input" type="date" max={today()} value={dateVal} onChange={(e) => change(e.target.value, chVal)} /></div>
              <div className="field"><label htmlFor="lg-canal">Por onde pediu</label>
                <select id="lg-canal" className="input" value={chVal} onChange={(e) => change(dateVal, e.target.value)}>{CANAIS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </div>
            </div>
            <div className="quote-actions"><button className="btn primary" onClick={print}><Printer size={16} /> Imprimir / PDF</button></div>
            <p className="cell-sub" style={{ margin: 0 }}><ShieldCheck size={13} /> Tem CPF e telefone completos: <b>entregue em mãos</b> ou por canal seguro. Este documento nunca vai para a nuvem nem por link.</p>
            {msg && <div className="alert warn" role="status">{msg}</div>}
          </div>
          <ScaledSheet html={html} title={`Prévia: ${lgpdFileName(r.data)}`} frameRef={frame} />
        </div>
      )}
    </Modal>
  );
}
