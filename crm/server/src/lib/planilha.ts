/**
 * Planilha do mês no modelo da ClubGraf (aprovado pelo Edvan em 01/12/2026):
 * logo, título, faixa CMYK, quadros de resumo com fórmulas, tabela com filtro, total e aba por categoria.
 */
import ExcelJS from 'exceljs';
import { readFile } from 'node:fs/promises';

export interface SheetEntry {
  dueDate: string; paidAt: string | null; kind: 'RECEITA' | 'DESPESA'; description: string; category: string;
  customer: string | null; order: number | null; method: string | null; situation: string; amountCents: number;
}

const NAVY = 'FF0B1433', BLUE = 'FF1F4BFF', CYAN = 'FF00B8F0', MAG = 'FFEC1C8C', YEL = 'FFFFE100', SOFT = 'FFEAEFFF', ZEBRA = 'FFF7F8FC', LINE = 'FFE6E9F2', MUTED = 'FF6B7390';
const MONEY = '"R$" #,##0.00;[Red]-"R$" #,##0.00';
const METHOD: Record<string, string> = { PIX: 'Pix', DINHEIRO: 'Dinheiro', CARTAO_CREDITO: 'Crédito', CARTAO_DEBITO: 'Débito', BOLETO: 'Boleto', TRANSFERENCIA: 'Transferência' };
const SIT: Record<string, string> = { Vencido: 'FFF04438', Recebido: 'FF0A8A50', Pago: 'FF0A8A50', Pendente: BLUE, Cancelado: MUTED, Estornado: 'FFF79009', Estorno: 'FFF79009' };
const fill = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } });
/** Data AAAA-MM-DD como data do Excel (sem fuso horário). */
const xlDate = (ymd: string | null) => (ymd ? new Date(`${ymd}T00:00:00Z`) : null);

let logo: Buffer | null | undefined;
async function loadLogo() {
  if (logo === undefined) logo = await readFile(new URL('../../assets/logo-clubgraf.png', import.meta.url)).catch(() => null);
  return logo;
}

export async function buildMonthSheet(o: { monthName: string; generatedBy: string; generatedAt: string; rows: SheetEntry[] }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'CRM ClubGraf';
  wb.created = new Date();
  const ws = wb.addWorksheet('Lançamentos', {
    views: [{ state: 'frozen', ySplit: 9, showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '9:9', margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 } },
    headerFooter: { oddFooter: '&LClubGraf · Relatório financeiro&RPágina &P de &N' },
  });
  [12, 12, 10, 34, 26, 24, 9, 13, 12, 15].forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  const img = await loadLogo();
  if (img) ws.addImage(wb.addImage({ buffer: img as unknown as ExcelJS.Buffer, extension: 'png' }), { tl: { col: 0, row: 0 }, ext: { width: 64, height: 64 } });
  ws.getRow(1).height = 26; ws.getRow(2).height = 20; ws.getRow(3).height = 18; ws.getRow(4).height = 5; ws.getRow(7).height = 24;
  Object.assign(ws.getCell('C1'), { value: 'Relatório financeiro', font: { size: 20, bold: true, color: { argb: NAVY } } });
  Object.assign(ws.getCell('C2'), { value: o.monthName, font: { size: 13, bold: true, color: { argb: BLUE } } });
  Object.assign(ws.getCell('C3'), { value: `ClubGraf · gerado pelo CRM em ${o.generatedAt} por ${o.generatedBy}`, font: { size: 9, color: { argb: MUTED } } });
  [CYAN, CYAN, MAG, MAG, MAG, YEL, YEL, NAVY, NAVY, NAVY].forEach((c, i) => { ws.getCell(4, i + 1).fill = fill(c); });

  const H = 9, first = H + 1, last = Math.max(first, H + o.rows.length);
  const r = (col: string) => `${col}${first}:${col}${last}`;
  const sumIfs = (tipo: string, sit: string) => `SUMIFS(${r('J')},${r('C')},"${tipo}",${r('I')},"${sit}")`;
  const cards: [string, string, string, string, string][] = [
    ['A', 'B', 'Recebido destas contas', sumIfs('Receita', 'Recebido'), CYAN],
    ['C', 'D', 'Pago destas contas', `-${sumIfs('Despesa', 'Pago')}`, MAG],
    ['E', 'E', 'Saldo do mês', 'A7-C7', BLUE],
    ['F', 'G', 'A receber', `${sumIfs('Receita', 'Pendente')}+${sumIfs('Receita', 'Vencido')}`, CYAN],
    ['H', 'J', 'A pagar', `-${sumIfs('Despesa', 'Pendente')}-${sumIfs('Despesa', 'Vencido')}`, MAG],
  ];
  for (const [a, b, label, f, color] of cards) {
    if (a !== b) { ws.mergeCells(`${a}6:${b}6`); ws.mergeCells(`${a}7:${b}7`); }
    Object.assign(ws.getCell(`${a}6`), { value: label, font: { size: 9, bold: true, color: { argb: MUTED } }, alignment: { horizontal: 'left', indent: 1 } });
    Object.assign(ws.getCell(`${a}7`), { value: { formula: f }, numFmt: MONEY, font: { size: 14, bold: true, color: { argb: NAVY } }, alignment: { horizontal: 'left', indent: 1 } });
    for (let c = a.charCodeAt(0) - 64; c <= b.charCodeAt(0) - 64; c++) {
      ws.getCell(6, c).fill = fill(SOFT); ws.getCell(7, c).fill = fill(SOFT);
      ws.getCell(6, c).border = { top: { style: 'thick', color: { argb: color } } };
    }
  }

  const cols = ['Vencimento', 'Pago em', 'Tipo', 'Descrição', 'Categoria', 'Cliente', 'Pedido', 'Forma', 'Situação', 'Valor'];
  const head = ws.getRow(H);
  head.height = 22;
  cols.forEach((c, i) => {
    Object.assign(head.getCell(i + 1), { value: c, font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: fill(NAVY), alignment: { vertical: 'middle', horizontal: c === 'Valor' ? 'right' : 'left', indent: c === 'Valor' ? 0 : 1 } });
  });
  o.rows.forEach((e, k) => {
    const value = ((e.kind === 'DESPESA' ? -1 : 1) * e.amountCents) / 100;
    const row = ws.getRow(first + k);
    row.values = [xlDate(e.dueDate), xlDate(e.paidAt), e.kind === 'RECEITA' ? 'Receita' : 'Despesa', e.description, e.category, e.customer, e.order ? `#${e.order}` : null, e.method ? METHOD[e.method] ?? e.method : null, e.situation, value];
    row.eachCell({ includeEmpty: true }, (c, i) => {
      if (i > 10) return;
      if (k % 2) c.fill = fill(ZEBRA);
      c.border = { bottom: { style: 'thin', color: { argb: LINE } } };
      if (i <= 2) c.numFmt = 'dd/mm/yyyy';
    });
    row.getCell(3).font = { color: { argb: e.kind === 'RECEITA' ? 'FF0089B5' : 'FFC3126F' } };
    row.getCell(9).font = { bold: true, color: { argb: SIT[e.situation] ?? NAVY } };
    Object.assign(row.getCell(10), { numFmt: MONEY, font: { bold: true, color: { argb: value < 0 ? MAG : NAVY } } });
  });
  const tot = ws.getRow(last + 1);
  for (let i = 1; i <= 10; i++) tot.getCell(i).fill = fill(BLUE);
  Object.assign(tot.getCell(9), { value: 'Total', font: { bold: true, color: { argb: 'FFFFFFFF' } } });
  Object.assign(tot.getCell(10), { value: { formula: `SUM(${r('J')})` }, numFmt: MONEY, font: { bold: true, color: { argb: 'FFFFFFFF' } } });
  ws.autoFilter = { from: { row: H, column: 1 }, to: { row: last, column: 10 } };

  // Aba 2: total por categoria (fórmulas, conferem com a primeira aba).
  const c2 = wb.addWorksheet('Por categoria', { views: [{ showGridLines: false }] });
  [10, 32, 16, 12].forEach((w, i) => { c2.getColumn(i + 1).width = w; });
  Object.assign(c2.getCell('A1'), { value: `Por categoria · ${o.monthName}`, font: { size: 16, bold: true, color: { argb: NAVY } } });
  ['Tipo', 'Categoria', 'Total', 'Lançamentos'].forEach((h, i) => {
    Object.assign(c2.getCell(3, i + 1), { value: h, font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: fill(NAVY) });
  });
  const cats = [...new Set(o.rows.map((e) => `${e.kind === 'RECEITA' ? 'Receita' : 'Despesa'}|${e.category}`))].sort();
  cats.forEach((key, k) => {
    const [tipo, cat] = key.split('|') as [string, string];
    const row = 4 + k;
    Object.assign(c2.getCell(row, 1), { value: tipo, font: { color: { argb: tipo === 'Receita' ? 'FF0089B5' : 'FFC3126F' } } });
    c2.getCell(row, 2).value = cat;
    Object.assign(c2.getCell(row, 3), { value: { formula: `SUMIFS(Lançamentos!J:J,Lançamentos!C:C,A${row},Lançamentos!E:E,B${row})` }, numFmt: MONEY, font: { bold: true } });
    c2.getCell(row, 4).value = { formula: `COUNTIFS(Lançamentos!C:C,A${row},Lançamentos!E:E,B${row})` };
    if (k % 2) for (let i = 1; i <= 4; i++) c2.getCell(row, i).fill = fill(ZEBRA);
  });

  return Buffer.from(await wb.xlsx.writeBuffer());
}
