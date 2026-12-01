import { expect, test as base, type Page } from '@playwright/test';

// Fase 5: usuários e auditoria.
const test = base.extend<{ semErrosJs: void }>({
  semErrosJs: [async ({ page }, use) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await use();
    expect(erros, 'erros de JavaScript na tela').toEqual([]);
  }, { auto: true }],
});

async function abrir(page: Page, rota: string, quem = 'Administrador', cenario = 'normal') {
  await page.addInitScript((c) => { try { localStorage.setItem('crm-mock-cenario', c); } catch { /* */ } }, cenario);
  await page.goto('./');
  await page.getByRole('button', { name: quem, exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await page.goto(`./#/${rota}`);
}
const linha = (page: Page, nome: string) => page.locator('.users-table tbody tr').filter({ hasText: nome });

test('cria usuário, mostra a senha provisória uma vez e registra na auditoria', async ({ page }) => {
  await abrir(page, 'usuarios');
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  await page.getByRole('button', { name: 'Criar e gerar senha' }).click();
  await expect(page.getByLabel('Nome')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Nome').fill('Marcos Caixa');
  await page.getByLabel('E-mail (usado para entrar)').fill('marcos@');
  await page.getByRole('button', { name: 'Criar e gerar senha' }).click();
  await expect(page.getByText('E-mail inválido')).toBeVisible();
  await page.getByLabel('E-mail (usado para entrar)').fill('marcos@clubgraf.local');
  await page.getByRole('button', { name: 'Criar e gerar senha' }).click();
  await expect(page.locator('.temp-pw')).toHaveText(/^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{5}$/);
  await page.getByRole('button', { name: 'Já entreguei' }).click();
  await expect(linha(page, 'Marcos Caixa')).toContainText('Aguardando 1º acesso');
  await page.goto('./#/auditoria');
  await expect(page.locator('.audit-table tbody tr').first()).toContainText('Usuário criado');
  await expect(page.locator('.audit-table tbody tr').first()).toContainText('Marcos Caixa');
});

test('e-mail repetido é recusado com mensagem clara', async ({ page }) => {
  await abrir(page, 'usuarios');
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  await page.getByLabel('Nome').fill('Outro Pedro');
  await page.getByLabel('E-mail (usado para entrar)').fill('atendimento@clubgraf.local');
  await page.getByRole('button', { name: 'Criar e gerar senha' }).click();
  await expect(page.getByRole('alert')).toContainText('Já existe um usuário com esse e-mail.');
});

test('mudar perfil avisa que a pessoa será desconectada', async ({ page }) => {
  await abrir(page, 'usuarios');
  await linha(page, 'Pedro Atendimento').getByRole('button', { name: 'Editar' }).click();
  await page.getByLabel('Perfil').selectOption('FINANCEIRO');
  await expect(page.getByRole('note')).toContainText('sai de todos os computadores');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('status')).toContainText('agora é Financeiro');
  await expect(linha(page, 'Pedro Atendimento')).toContainText('Financeiro');
});

test('administrador não muda o próprio perfil nem se desativa', async ({ page }) => {
  await abrir(page, 'usuarios');
  const eu = linha(page, '(você)');
  await expect(eu.getByRole('button', { name: 'Desativar' })).toHaveCount(0);
  await expect(eu.getByRole('button', { name: 'Nova senha' })).toHaveCount(0);
  await eu.getByRole('button', { name: 'Editar' }).click();
  await expect(page.getByLabel('Perfil')).toBeDisabled();
});

test('desbloquear e desativar pedem confirmação', async ({ page }) => {
  await abrir(page, 'usuarios');
  await linha(page, 'Carlos Balcão').getByRole('button', { name: 'Desbloquear' }).click();
  await expect(page.getByRole('dialog')).toContainText('errou a senha 5 vezes');
  await page.getByRole('dialog').getByRole('button', { name: 'Desbloquear' }).click();
  await expect(page.getByRole('status')).toContainText('Carlos Balcão pode entrar de novo.');
  await expect(linha(page, 'Carlos Balcão')).toContainText('Ativo');
  await linha(page, 'Rita Produção').getByRole('button', { name: 'Desativar' }).click();
  await expect(page.getByRole('dialog')).toContainText('o histórico continua na auditoria');
  await page.getByRole('dialog').getByRole('button', { name: 'Desativar' }).click();
  await expect(linha(page, 'Rita Produção')).toContainText('Desativado');
});

test('tabela do que cada perfil pode fazer', async ({ page }) => {
  await abrir(page, 'usuarios');
  await page.getByRole('button', { name: 'O que cada perfil pode fazer' }).click();
  const t = page.locator('.perm-table');
  await expect(t).toContainText('Lançar, dar baixa e estornar no financeiro');
  await expect(t.getByLabel('Produção: não').first()).toBeVisible();
});

test('auditoria: filtros, nome legível e detalhe do que mudou', async ({ page }) => {
  await abrir(page, 'auditoria');
  await expect(page.locator('.audit-alerts')).toContainText('bloqueio');
  await page.getByRole('button', { name: 'Pedidos', exact: true }).click();
  await expect(page.locator('.audit-table tbody tr').first()).toContainText(/Pedido #\d+/);
  await page.getByLabel('Quem').selectOption('Rita Produção');
  const primeira = page.locator('.audit-table tbody tr').first();
  await expect(primeira).toContainText('Rita Produção');
  await primeira.click();
  const d = page.getByRole('dialog');
  await expect(d.getByRole('columnheader', { name: 'Antes' })).toBeVisible();
  await expect(d).toContainText('Etapa');
  await d.locator('.actions').getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await page.getByLabel('Buscar').fill('192.168.0.11');
  await expect(page.locator('.audit-table tbody tr').first()).toContainText('Joana Financeiro');
});

test('senhas erradas e bloqueio aparecem em Segurança', async ({ page }) => {
  await abrir(page, 'auditoria', 'Administrador', 'mes-fraco');
  await expect(page.locator('.audit-alert.bad').first()).toBeVisible();
  await page.getByRole('button', { name: 'Segurança' }).click();
  await expect(page.locator('.audit-table tbody tr').first()).toContainText(/Tentativa de login falhou|Usuário bloqueado/);
});

test('auditoria tem páginas', async ({ page }) => {
  await abrir(page, 'auditoria');
  await expect(page.getByText(/Página 1 de \d+/)).toBeVisible();
  await page.getByRole('button', { name: /Próxima/ }).click();
  await expect(page.getByText(/Página 2 de \d+/)).toBeVisible();
});

test('só o administrador entra em usuários e auditoria', async ({ page }) => {
  await abrir(page, '', 'Financeiro');
  await expect(page.getByRole('link', { name: 'Usuários' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Auditoria' })).toHaveCount(0);
});

test('Esc fecha só a janela de cima e o foco volta para onde estava', async ({ page }) => {
  await abrir(page, 'auditoria');
  const primeira = page.locator('.audit-table tbody tr').first().getByRole('button');
  await primeira.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Registro da auditoria' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(primeira).toBeFocused();
});

test('busca acha o pedido por "pedido 1012" ou "#1012"', async ({ page }) => {
  await abrir(page, 'auditoria');
  await page.getByRole('button', { name: 'Pedidos', exact: true }).click();
  const num = (await page.locator('.audit-table tbody tr').first().innerText()).match(/#(\d+)/)![1];
  for (const q of [`pedido ${num}`, `#${num}`]) {
    await page.getByLabel('Buscar').fill(q);
    await expect(page.locator('.audit-table tbody tr').first()).toContainText(`#${num}`);
  }
});
