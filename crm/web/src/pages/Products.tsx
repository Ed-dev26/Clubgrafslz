/** Cadastro de produtos: tabela de preços, custo e margem, prazo de produção e descrição que sai no orçamento. */
import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Calculator, Copy, Package, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useAuth } from '../lib/auth';
import { brl, dateTime } from '../lib/format';
import { parseMoney } from '../lib/finance';
import { Badge, ErrorBox, Loading, Modal, PageHead } from '../components/ui';
import { PRODUCT_CATEGORIES } from '../lib/realProducts';
import { AreaCalculator } from './AreaCalculator';

interface Product {
  id: string; name: string; category: string; unit: string; description: string | null;
  priceCents: number | null; costCents?: number | null; leadDays: number; active: boolean; usedIn: number; updatedAt: string;
  priceHistory: { at: string; by: string; fromCents: number | null; toCents: number | null }[];
}
const UNITS: [string, string][] = [['UN', 'Unidade'], ['M²', 'Metro quadrado'], ['ML', 'Metro linear'], ['MIL', 'Milheiro'], ['CX', 'Caixa'], ['PCT', 'Pacote'], ['KIT', 'Kit'], ['HR', 'Hora']];
const CATEGORIES = PRODUCT_CATEGORIES;
const brlN = (c: number | null) => (c === null ? '—' : brl(c));
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const margin = (p: number, c: number) => (p > 0 ? Math.round(((p - c) / p) * 100) : 0);
const money = (c: number) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });

function MarginBadge({ price, cost }: { price: number; cost: number }) {
  const m = margin(price, cost);
  if (cost > price) return <Badge tone="bad">Prejuízo {m}%</Badge>;
  if (m < 30) return <Badge tone="warn">{m}%</Badge>;
  return <Badge tone="good">{m}%</Badge>;
}

export function Products() {
  const { can } = useAuth();
  const { data, error, loading, reload } = useApi<Product[]>('/api/products?todos=1');
  const [busca, setBusca] = useState('');
  const [cat, setCat] = useState('');
  const [inativos, setInativos] = useState(false);
  const [semPreco, setSemPreco] = useState(false);
  const [editing, setEditing] = useState<Product | 'new' | { copy: Product } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [calc, setCalc] = useState(false);
  const edit = can('produtos:editar');
  const showCost = can('financeiro:ver');

  const rows = useMemo(() => (data ?? []).filter((p) => (inativos || p.active) && (!cat || p.category === cat) && (!semPreco || p.priceCents === null)
    && (!busca.trim() || norm(`${p.name} ${p.category} ${p.description ?? ''}`).includes(norm(busca.trim())))), [data, busca, cat, inativos, semPreco]);
  const cats = useMemo(() => [...new Set((data ?? []).filter((p) => inativos || p.active).map((p) => p.category))].sort(), [data, inativos]);
  const off = (data ?? []).filter((p) => !p.active).length;
  const loss = (data ?? []).filter((p) => p.active && p.priceCents !== null && p.costCents != null && p.costCents > p.priceCents);
  const noPrice = (data ?? []).filter((p) => p.active && p.priceCents === null).length;

  function saved(msg: string) { setEditing(null); setNotice(msg); reload(); }

  return (
    <>
      <PageHead title="Produtos" subtitle={edit ? 'Tabela de preços da gráfica. O preço daqui entra nos pedidos e orçamentos novos.' : 'Tabela de preços da gráfica.'}>
        <div className="search">
          <Search size={16} />
          <input className="input" type="search" aria-label="Buscar produto" placeholder="Nome, categoria ou descrição" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <button className="btn" onClick={() => setCalc(true)} disabled={!data}><Calculator size={16} /> Calcular m²</button>
        {edit && <button className="btn primary" onClick={() => setEditing('new')}><Plus size={16} /> Novo produto</button>}
      </PageHead>
      {calc && data && <AreaCalculator products={data} showCost={showCost} onClose={() => setCalc(false)} />}
      {notice && <div className="alert ok" role="status" style={{ marginBottom: 14 }}>{notice}</div>}
      {showCost && loss.length > 0 && (
        <div className="alert error" role="alert" style={{ marginBottom: 14, display: 'flex', gap: 8, alignItems: 'center' }}>
          <AlertTriangle size={16} /> {loss.length === 1 ? `${loss[0]!.name} está com preço abaixo do custo.` : `${loss.length} produtos estão com preço abaixo do custo.`}
        </div>
      )}
      {noPrice > 0 && (
        <div className="alert warn" role="status" style={{ marginBottom: 14 }}>
          <span><b>{noPrice} {noPrice === 1 ? 'produto está' : 'produtos estão'} sem preço.</b> {edit ? 'Toque em Editar para preencher.' : 'Peça ao administrador para preencher.'} Sem preço, o produto não entra em pedido novo.</span>
          <button className="btn sm" style={{ marginLeft: 'auto' }} aria-pressed={semPreco} onClick={() => setSemPreco((v) => !v)}>{semPreco ? 'Ver todos' : 'Ver só os sem preço'}</button>
        </div>
      )}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!error && (
        <div className="card" style={{ padding: 8 }}>
          <div className="prod-filters">
            <div className="chips-row" role="group" aria-label="Filtrar por categoria">
              <button className={!cat ? 'on' : ''} aria-pressed={!cat} onClick={() => setCat('')}>Todas</button>
              {cats.map((c) => <button key={c} className={cat === c ? 'on' : ''} aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
            </div>
            {off > 0 && <label className="check"><input type="checkbox" checked={inativos} onChange={(e) => setInativos(e.target.checked)} /> Mostrar desativados ({off})</label>}
          </div>
          {loading && !data ? <Loading /> : !rows.length ? (
            data && !data.length ? (
              <div className="empty"><Package size={28} /><div style={{ margin: '8px 0 12px' }}>Nenhum produto cadastrado ainda.</div>
                {edit && <button className="btn primary" onClick={() => setEditing('new')}><Plus size={16} /> Cadastrar o primeiro produto</button>}</div>
            ) : <div className="empty">Nenhum produto encontrado{busca.trim() ? ` para "${busca.trim()}"` : ''}.</div>
          ) : (
            <div className="table-wrap">
              <table className="table products-table">
                <thead><tr><th>Produto</th><th>Categoria</th><th className="right">Preço</th>{showCost && <th className="right">Custo</th>}{showCost && <th>Margem</th>}<th className="right">Prazo</th>{edit && <th aria-label="Ações" />}</tr></thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.id} className={`${p.active ? '' : 'off'}${edit ? ' clickable' : ''}`} onClick={edit ? (e) => { if (!(e.target as HTMLElement).closest('button')) setEditing(p); } : undefined}>
                      <td>
                        <div className="cell-main">{p.name} {!p.active && <Badge>Desativado</Badge>}</div>
                        {p.description && <div className="cell-sub">{p.description}</div>}
                      </td>
                      <td className="col-cat">{p.category}</td>
                      <td className="right num">{p.priceCents === null ? <Badge tone="warn">Sem preço</Badge> : <><b>{brl(p.priceCents)}</b><span className="cell-sub"> /{p.unit}</span></>}</td>
                      {showCost && <td className="right num col-cost">{brlN(p.costCents ?? null)}</td>}
                      {showCost && <td className="col-margin">{p.priceCents !== null && p.costCents != null ? <MarginBadge price={p.priceCents} cost={p.costCents} /> : <span className="cell-sub">—</span>}</td>}
                      <td className="right num col-lead">{p.leadDays} {p.leadDays === 1 ? 'dia' : 'dias'}</td>
                      {edit && (
                        <td className="right col-act"><div className="act-btns">
                          <button className="btn sm" aria-label={`Editar ${p.name}`} onClick={() => setEditing(p)}><Pencil size={14} /> Editar</button>
                          <button className="icon-btn" title="Duplicar" aria-label={`Duplicar ${p.name}`} onClick={() => setEditing({ copy: p })}><Copy size={16} /></button>
                        </div></td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data && <p className="cell-sub" style={{ margin: '8px 10px' }}>{rows.length} de {data.length} produtos{off ? ` (${off} desativado${off > 1 ? 's' : ''})` : ''}.</p>}
        </div>
      )}
      {editing && (
        <ProductForm
          product={editing === 'new' ? null : 'copy' in editing ? { ...editing.copy, id: '', name: `${editing.copy.name} (cópia)`, usedIn: 0, priceHistory: [], active: true } : editing}
          showCost={showCost}
          onClose={() => setEditing(null)}
          onSaved={saved}
        />
      )}
    </>
  );
}

function ProductForm({ product, showCost, onClose, onSaved }: { product: Product | null; showCost: boolean; onClose: () => void; onSaved: (msg: string) => void }) {
  const isNew = !product?.id;
  const [f, setF] = useState({
    name: product?.name ?? '', category: product?.category ?? '', unit: product?.unit ?? 'UN', description: product?.description ?? '',
    price: product?.priceCents != null ? money(product.priceCents) : '', cost: product?.costCents != null ? money(product.costCents) : '', lead: String(product?.leadDays ?? 3),
  });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'off' | 'on' | 'delete' | null>(null);
  const price = f.price.trim() ? parseMoney(f.price) : null, cost = f.cost.trim() ? parseMoney(f.cost) : null;
  const problems: Record<string, string | null> = {
    name: f.name.trim().length < 3 ? 'Informe o nome (pelo menos 3 letras).' : null,
    category: !f.category ? 'Escolha a categoria.' : null,
    price: price !== null && !(price > 0) ? 'Preço inválido, ex.: 59,90' : null,
    cost: cost !== null && Number.isNaN(cost) ? 'Custo inválido, ex.: 24,00' : null,
    lead: !/^\d{1,2}$/.test(f.lead) || Number(f.lead) > 60 ? 'De 0 a 60 dias.' : null,
  };
  const show = (k: string) => (touched ? problems[k] : null);
  const priceChanged = product && !isNew && product.priceCents !== null && price !== null && price > 0 && price !== product.priceCents;

  async function send(body: Record<string, unknown>, method: 'POST' | 'PUT') {
    setBusy(true); setErr(null);
    try {
      await api(isNew ? '/api/products' : `/api/products/${product!.id}`, { method, body });
      return true;
    } catch (e) { setErr((e as Error).message); return false; } finally { setBusy(false); }
  }
  const payload = () => ({ name: f.name, category: f.category, unit: f.unit, description: f.description, priceCents: price, ...(showCost || isNew ? { costCents: cost } : { costCents: product?.costCents ?? null }), leadDays: Number(f.lead) });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (Object.values(problems).some(Boolean)) return;
    if (await send(payload(), isNew ? 'POST' : 'PUT')) onSaved(isNew ? `Produto ${f.name.trim()} cadastrado.` : `Produto ${f.name.trim()} atualizado.`);
  }
  async function toggle(active: boolean) {
    if (await send({ ...payload(), name: product!.name, priceCents: product!.priceCents, active }, 'PUT')) onSaved(active ? `${product!.name} voltou para os pedidos novos.` : `${product!.name} foi desativado. Pedidos antigos continuam iguais.`);
  }
  async function remove() {
    setBusy(true); setErr(null);
    try { await api(`/api/products/${product!.id}`, { method: 'DELETE' }); onSaved(`${product!.name} foi apagado.`); } catch (e) { setErr((e as Error).message); setConfirm(null); } finally { setBusy(false); }
  }

  return (
    <Modal title={isNew ? (product ? 'Duplicar produto' : 'Novo produto') : 'Editar produto'} onClose={onClose}>
      <form className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="prod-nome">Nome</label>
          <input id="prod-nome" className="input" maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ex.: Banner em Lona" aria-invalid={!!show('name')} autoFocus />
          {show('name') && <small className="field-error">{show('name')}</small>}
        </div>
        <div className="row2">
          <div className="field">
            <label htmlFor="prod-cat">Categoria</label>
            <select id="prod-cat" className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} aria-invalid={!!show('category')}>
              <option value="">Escolha...</option>
              {[...new Set([...CATEGORIES, ...(product?.category ? [product.category] : [])])].map((c) => <option key={c}>{c}</option>)}
            </select>
            {show('category') && <small className="field-error">{show('category')}</small>}
          </div>
          <div className="field">
            <label htmlFor="prod-un">Unidade</label>
            <select id="prod-un" className="input" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>
              {UNITS.map(([u, l]) => <option key={u} value={u}>{u} · {l}</option>)}
            </select>
          </div>
        </div>
        <div className="row2">
          <div className="field">
            <label htmlFor="prod-preco">Preço de venda (R$)</label>
            <input id="prod-preco" className="input num" inputMode="decimal" placeholder="0,00" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value.replace(/[^\d,.]/g, '') })} aria-invalid={!!show('price')} />
            {show('price') && <small className="field-error">{show('price')}</small>}
          </div>
          {showCost && (
            <div className="field">
              <label htmlFor="prod-custo">Custo (R$)</label>
              <input id="prod-custo" className="input num" inputMode="decimal" placeholder="0,00" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value.replace(/[^\d,.]/g, '') })} aria-invalid={!!show('cost')} />
              {show('cost') && <small className="field-error">{show('cost')}</small>}
            </div>
          )}
        </div>
        {price === null && <small className="cell-sub">Sem preço o produto fica cadastrado, mas não entra em pedido novo.</small>}
        {showCost && price !== null && price > 0 && cost !== null && !Number.isNaN(cost) && (
          <div className={`prod-margin${cost > price ? ' bad' : ''}`} role="status">
            {cost > price ? <><AlertTriangle size={15} /> Preço abaixo do custo: cada venda dá {brl(cost - price)} de prejuízo.</>
              : <>Margem de <b>{margin(price, cost)}%</b> · lucro de {brl(price - cost)} por {f.unit}.</>}
          </div>
        )}
        <div className="row2">
          <div className="field">
            <label htmlFor="prod-prazo">Prazo de produção (dias)</label>
            <input id="prod-prazo" className="input num" inputMode="numeric" value={f.lead} onChange={(e) => setF({ ...f, lead: e.target.value.replace(/\D/g, '').slice(0, 2) })} aria-invalid={!!show('lead')} />
            {show('lead') ? <small className="field-error">{show('lead')}</small> : <small className="cell-sub">Sugere o prazo de entrega no pedido.</small>}
          </div>
        </div>
        <div className="field">
          <label htmlFor="prod-desc">Descrição padrão (sai no orçamento)</label>
          <input id="prod-desc" className="input" maxLength={120} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Ex.: Lona fosca 440g com ilhós" />
        </div>
        {priceChanged && <div className="alert info">O preço novo vale para pedidos e orçamentos novos. Os {product!.usedIn} pedidos que já têm este produto continuam com o preço antigo.</div>}
        {!isNew && product!.priceHistory.length > 0 && (
          <details className="prod-history">
            <summary>Histórico de preço ({product!.priceHistory.length})</summary>
            <ul>{[...product!.priceHistory].reverse().map((h, i) => <li key={i}>{brlN(h.fromCents)} → <b>{brlN(h.toCents)}</b> <span className="cell-sub">· {dateTime(h.at)} · {h.by}</span></li>)}</ul>
          </details>
        )}
        {err && <div className="alert error" role="alert">{err}</div>}

        {!isNew && !confirm && (
          <div className="prod-more">
            {product!.active
              ? <button type="button" className="btn sm" onClick={() => setConfirm('off')}>Desativar produto</button>
              : <button type="button" className="btn sm" onClick={() => toggle(true)} disabled={busy}>Reativar produto</button>}
            {product!.usedIn === 0 && <button type="button" className="btn sm danger" onClick={() => setConfirm('delete')}><Trash2 size={14} /> Apagar</button>}
            <span className="cell-sub">{product!.usedIn ? `Está em ${product!.usedIn} ${product!.usedIn === 1 ? 'pedido' : 'pedidos'}.` : 'Ainda não foi usado em pedidos.'}</span>
          </div>
        )}
        {confirm === 'off' && (
          <div className="confirm-box">
            <b>Desativar {product!.name}?</b>
            <p className="cell-sub" style={{ margin: '6px 0 10px' }}>Ele some da lista de pedidos novos. Os pedidos antigos continuam iguais, e dá para reativar depois.</p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn sm" onClick={() => setConfirm(null)}>Voltar</button>
              <button type="button" className="btn sm primary" disabled={busy} onClick={() => toggle(false)}>Desativar</button>
            </div>
          </div>
        )}
        {confirm === 'delete' && (
          <div className="confirm-box">
            <b>Apagar {product!.name}?</b>
            <p className="cell-sub" style={{ margin: '6px 0 10px' }}>Não dá para desfazer. Só aparece para produtos que nunca entraram em pedido.</p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn sm" onClick={() => setConfirm(null)}>Voltar</button>
              <button type="button" className="btn sm primary danger" disabled={busy} onClick={remove}>Apagar produto</button>
            </div>
          </div>
        )}
        <div className="actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy}>{busy ? 'Salvando...' : isNew ? 'Cadastrar produto' : 'Salvar'}</button></div>
      </form>
    </Modal>
  );
}
