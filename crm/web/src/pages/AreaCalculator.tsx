/** Calculadora por m² (Pacote Preço certo): o balcão calcula lona e adesivo sem criar pedido. */
import { useState } from 'react';
import { Modal } from '../components/ui';
import { brl } from '../lib/format';
import { parseMoney } from '../lib/finance';
import { areaLabel, calcArea, isM2, MIN_M2_CENTS, parseMeters } from '../lib/area';

interface P { id: string; name: string; unit: string; priceCents: number | null; costCents?: number | null; active: boolean }
const money = (c: number | null | undefined) => (c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '');

export function AreaCalculator({ products, showCost, onClose }: { products: P[]; showCost: boolean; onClose: () => void }) {
  const list = products.filter((p) => p.active && isM2(p.unit));
  const [id, setId] = useState(list[0]?.id ?? '');
  const p = list.find((x) => x.id === id);
  const [price, setPrice] = useState(money(p?.priceCents));
  const [w, setW] = useState('');
  const [h, setH] = useState('');
  const [qty, setQty] = useState('1');
  const pick = (nid: string) => { setId(nid); setPrice(money(list.find((x) => x.id === nid)?.priceCents)); };

  const priceCents = parseMoney(price);
  const wc = parseMeters(w), hc = parseMeters(h), q = Math.max(0, Number(qty) || 0);
  const calc = wc && hc && q && priceCents > 0 ? calcArea(wc, hc, q, priceCents, showCost ? p?.costCents ?? null : null) : null;
  const simulated = p && priceCents > 0 && priceCents !== p.priceCents;

  return (
    <Modal title="Calcular por m²" onClose={onClose}>
      <div className="form">
        {!list.length ? <div className="alert warn">Nenhum produto ativo vendido por m². Mude a unidade para "Metro quadrado" em Produtos.</div> : (
          <>
            <div className="field">
              <label htmlFor="calc-prod">Produto</label>
              <select id="calc-prod" className="input" value={id} onChange={(e) => pick(e.target.value)}>
                {list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="calc-preco">Preço do m² (R$)</label>
              <input id="calc-preco" className="input num" inputMode="decimal" placeholder="45,00" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d,.]/g, ''))} />
              {p && p.priceCents === null && <small className="cell-sub">Este produto ainda não tem preço. Digite um valor para simular; para usar em pedidos, cadastre em Produtos.</small>}
              {simulated && p.priceCents !== null && <small className="cell-sub">Simulação: o preço cadastrado é {brl(p.priceCents)} o m².</small>}
            </div>
            <div className="size-row">
              <div className="field"><label htmlFor="calc-larg">Largura (m)</label><input id="calc-larg" className="input num" inputMode="decimal" placeholder="1,20" value={w} onChange={(e) => setW(e.target.value.replace(/[^\d,.]/g, '').slice(0, 5))} /></div>
              <span aria-hidden className="size-x">×</span>
              <div className="field"><label htmlFor="calc-alt">Altura (m)</label><input id="calc-alt" className="input num" inputMode="decimal" placeholder="0,80" value={h} onChange={(e) => setH(e.target.value.replace(/[^\d,.]/g, '').slice(0, 5))} /></div>
              <div className="field" style={{ maxWidth: 90 }}><label htmlFor="calc-qtd">Peças</label><input id="calc-qtd" className="input num" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, '').slice(0, 4))} /></div>
            </div>
            {(w && !wc) || (h && !hc) ? <div className="field-error">Use metros com vírgula, até 50 m (ex.: 1,20).</div> : null}
            {calc ? (
              <div className="calc-result" data-testid="calc-resultado">
                <div><span className="cell-sub">Área</span><b className="num">{areaLabel(calc.areaEach)} m²{q > 1 ? ` × ${q} = ${areaLabel(calc.areaTotal)} m²` : ''}</b></div>
                <div><span className="cell-sub">Valor pela área</span><b className="num">{brl(calc.rawCents)}</b></div>
                <div className="big"><span className="cell-sub">Cobrar</span><b className="num">{brl(calc.lineCents)}</b>{q > 1 && <small className="cell-sub">{brl(calc.unitPriceCents)} por peça</small>}</div>
                {calc.minApplied && <div className="alert warn" style={{ gridColumn: '1 / -1' }}>Ficou abaixo do mínimo: a gráfica cobra pelo menos {brl(MIN_M2_CENTS)} por item de lona ou adesivo.</div>}
                {calc.costCents !== null && <div style={{ gridColumn: '1 / -1' }} className="cell-sub">Custo {brl(calc.costCents)} · margem {calc.marginPct}%</div>}
              </div>
            ) : <div className="cell-sub">Digite o preço do m², a largura e a altura.</div>}
          </>
        )}
        <div className="actions"><button className="btn" onClick={onClose}>Fechar</button></div>
      </div>
    </Modal>
  );
}
