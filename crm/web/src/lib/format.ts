export const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const brlShort = (cents: number) => {
  const v = cents / 100;
  if (Math.abs(v) >= 1000) return 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
  return brl(cents);
};
export const date = (d: string | Date | null | undefined) => (d ? new Date(d).toLocaleDateString('pt-BR') : '-');
export const dateTime = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
export const monthLabel = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y!, m! - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
};
export function doc(v: string | null) {
  if (!v || v.includes('*')) return v ?? '-';
  if (v.length === 11) return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (v.length === 14) return v.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return v;
}
export function phone(v: string | null) {
  if (!v || v.includes('*')) return v ?? '-';
  return v.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
}
export const toCents = (v: string) => Math.round(Number(v.replace(/\./g, '').replace(',', '.')) * 100);

export const STATUS_LABEL: Record<string, string> = {
  ORCAMENTO: 'Orçamento', ARTE: 'Arte', APROVACAO: 'Aprovação', PRODUCAO: 'Produção', PRONTO: 'Pronto', ENTREGUE: 'Entregue', CANCELADO: 'Cancelado',
};
export const METHOD_LABEL: Record<string, string> = {
  PIX: 'Pix', DINHEIRO: 'Dinheiro', CARTAO_CREDITO: 'Crédito', CARTAO_DEBITO: 'Débito', BOLETO: 'Boleto', TRANSFERENCIA: 'Transferência', OUTRO: 'Outro',
};
export const ACTION_LABEL: Record<string, string> = {
  login: 'Entrou no sistema', logout: 'Saiu do sistema', login_falhou: 'Tentativa de login falhou', usuario_bloqueado: 'Usuário bloqueado por tentativas',
  senha_alterada: 'Trocou a senha', senha_redefinida: 'Senha redefinida', usuario_criado: 'Usuário criado', usuario_alterado: 'Usuário alterado', usuario_desbloqueado: 'Usuário desbloqueado', sessoes_encerradas: 'Desconectado de todos os computadores',
  cliente_criado: 'Cliente cadastrado', cliente_alterado: 'Cliente alterado', cliente_visualizado: 'Dados do cliente consultados',
  lgpd_exportacao: 'LGPD: dados exportados', lgpd_anonimizacao: 'LGPD: cliente anonimizado', pedido_criado: 'Pedido criado', pedido_etapa: 'Pedido mudou de etapa',
  lancamento_criado: 'Lançamento criado', lancamento_pago: 'Baixa de pagamento', lancamento_cancelado: 'Lançamento cancelado', lancamento_estornado: 'Lançamento estornado', planilha_exportada: 'Planilha do financeiro baixada',
  dados_exemplo_criados: 'Dados de exemplo criados', backup_ok: 'Backup concluído', backup_falhou: 'Backup falhou',
  backup_testado: 'Teste de restauração ok', backup_teste_falhou: 'Teste de restauração falhou',
  lgpd_pedido_registrado: 'LGPD: pedido do cliente registrado', lgpd_pedido_concluido: 'LGPD: pedido do cliente concluído', lgpd_encarregado_alterado: 'LGPD: responsável pelos dados alterado',
};
