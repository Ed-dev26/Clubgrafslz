import type { Role } from '@prisma/client';

export const PERMISSIONS = [
  'dashboard:ver',
  'dashboard:financeiro',
  'clientes:ver',
  'clientes:editar',
  'clientes:dados_completos',
  'clientes:lgpd',
  'pedidos:ver',
  'pedidos:editar',
  'produtos:ver',
  'produtos:editar',
  'recibos:emitir',
  'financeiro:ver',
  'financeiro:editar',
  'financeiro:estornar',
  'usuarios:gerenciar',
  'auditoria:ver',
  'sistema:backup',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ADMIN: PERMISSIONS,
  FINANCEIRO: [
    'dashboard:ver', 'dashboard:financeiro', 'clientes:ver', 'clientes:editar', 'clientes:dados_completos',
    'pedidos:ver', 'produtos:ver', 'recibos:emitir', 'financeiro:ver', 'financeiro:editar', 'financeiro:estornar',
  ],
  ATENDIMENTO: ['dashboard:ver', 'clientes:ver', 'clientes:editar', 'clientes:dados_completos', 'pedidos:ver', 'pedidos:editar', 'produtos:ver', 'recibos:emitir'],
  PRODUCAO: ['dashboard:ver', 'pedidos:ver'],
};

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'Administrador',
  FINANCEIRO: 'Financeiro',
  ATENDIMENTO: 'Atendimento',
  PRODUCAO: 'Produção',
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function permissionsOf(role: Role): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}
