import { describe, expect, it } from 'vitest';
import { can, permissionsOf } from '../src/lib/permissions.js';
import { passwordProblems, hashPassword, verifyPassword } from '../src/lib/password.js';
import { isValidCNPJ, isValidCPF } from '../src/lib/documents.js';
import { decrypt, encrypt, blindIndex } from '../src/lib/crypto.js';
import { toCents } from '../src/lib/money.js';

describe('perfis de acesso', () => {
  it('produção não vê financeiro nem dados completos de clientes', () => {
    expect(can('PRODUCAO', 'financeiro:ver')).toBe(false);
    expect(can('PRODUCAO', 'clientes:ver')).toBe(false);
    expect(can('PRODUCAO', 'pedidos:ver')).toBe(true);
  });
  it('atendimento não vê caixa nem gerencia usuários', () => {
    expect(can('ATENDIMENTO', 'dashboard:financeiro')).toBe(false);
    expect(can('ATENDIMENTO', 'usuarios:gerenciar')).toBe(false);
  });
  it('só administrador gerencia usuários, auditoria e LGPD', () => {
    for (const p of ['usuarios:gerenciar', 'auditoria:ver', 'clientes:lgpd', 'sistema:backup'] as const) {
      expect(can('ADMIN', p)).toBe(true);
      expect(can('FINANCEIRO', p)).toBe(false);
    }
  });
  it('administrador tem todas as permissões', () => {
    expect(permissionsOf('ADMIN').length).toBeGreaterThan(10);
  });
});

describe('senhas', () => {
  it('recusa senhas fracas', () => {
    expect(passwordProblems('123')).not.toHaveLength(0);
    expect(passwordProblems('somenteletras')).not.toHaveLength(0);
    expect(passwordProblems('1234567890')).not.toHaveLength(0);
    expect(passwordProblems('joana2026xyz', 'joana@clubgraf.com')).not.toHaveLength(0);
  });
  it('aceita senha boa', () => {
    expect(passwordProblems('Grafica-Azul-2026')).toHaveLength(0);
  });
  it('hash Argon2id confere e não guarda a senha', async () => {
    const h = await hashPassword('Grafica-Azul-2026');
    expect(h.startsWith('$argon2id$')).toBe(true);
    expect(h).not.toContain('Grafica');
    expect(await verifyPassword(h, 'Grafica-Azul-2026')).toBe(true);
    expect(await verifyPassword(h, 'outra-senha-1')).toBe(false);
  });
});

describe('CPF e CNPJ', () => {
  it('valida dígitos', () => {
    expect(isValidCPF('529.982.247-25')).toBe(true);
    expect(isValidCPF('529.982.247-26')).toBe(false);
    expect(isValidCPF('111.111.111-11')).toBe(false);
    expect(isValidCNPJ('11.222.333/0001-81')).toBe(true);
    expect(isValidCNPJ('11.222.333/0001-82')).toBe(false);
  });
});

describe('criptografia de dados pessoais', () => {
  it('criptografa e abre de volta', () => {
    const c = encrypt('52998224725');
    expect(c).not.toContain('52998224725');
    expect(decrypt(c)).toBe('52998224725');
  });
  it('detecta adulteração', () => {
    const c = encrypt('52998224725');
    const parts = c.split('.');
    parts[3] = Buffer.from('xxxxxxxxxxx').toString('base64url');
    expect(() => decrypt(parts.join('.'))).toThrow();
  });
  it('índice cego é estável e não revela o número', () => {
    expect(blindIndex('52998224725')).toBe(blindIndex('52998224725'));
    expect(blindIndex('52998224725')).not.toContain('5299');
  });
});

describe('dinheiro em centavos', () => {
  it('converte sem erro de arredondamento', () => {
    expect(toCents('1.234,56')).toBe(123456);
    expect(toCents('0,10')).toBe(10);
    expect(toCents(0.1 + 0.2)).toBe(30);
  });
});

describe('lista dos produtos reais', () => {
  it('servidor e tela usam a mesma lista de 46 produtos, sem nome repetido', async () => {
    const { REAL_PRODUCTS: srv } = await import('../src/data/realProducts.js');
    const { REAL_PRODUCTS: web } = await import('../../web/src/lib/realProducts.js');
    expect(srv).toEqual(web);
    expect(srv).toHaveLength(46);
    expect(new Set(srv.map((p) => p.name.toLowerCase())).size).toBe(46);
  });
});

describe('lista de origens', () => {
  it('servidor e tela usam a mesma lista de "como conheceu"', async () => {
    const { ORIGINS: srv } = await import('../src/data/origins.js');
    const { ORIGINS: web } = await import('../../web/src/lib/origins.js');
    expect([...srv]).toEqual([...web]);
  });
});
