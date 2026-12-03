import { expect, test as base, type Page } from '@playwright/test';

// Todo teste falha se a tela gerar erro de JavaScript.
const test = base.extend<{ semErrosJs: void }>({
  semErrosJs: [async ({ page }, use) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await use();
    expect(erros, 'erros de JavaScript na tela').toEqual([]);
  }, { auto: true }],
});

// Fase 1: login e painel. Cada teste começa com o navegador limpo.

const SENHA = 'Demo2026clubgraf';

async function cenario(page: Page, nome: string) {
  await page.addInitScript((c) => { try { localStorage.setItem('crm-mock-cenario', c); } catch { /* */ } }, nome);
}

async function entrar(page: Page, email: string, senha = SENHA) {
  await page.goto('./');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
}

test('tela de login mostra a logo e os campos', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await expect(page.locator('img[alt="Logo ClubGraf"]:visible').first()).toBeVisible();
  await expect(page.getByLabel('E-mail')).toBeVisible();
});

test('senha errada mostra aviso e não entra', async ({ page }) => {
  await entrar(page, 'admin@clubgraf.local', 'senha-errada-123');
  await expect(page.getByText('E-mail ou senha incorretos.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
});

test('5 senhas erradas bloqueiam o acesso por 15 minutos', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('E-mail').fill('atendimento@clubgraf.local');
  for (let i = 0; i < 5; i++) {
    await page.getByLabel('Senha', { exact: true }).fill(`errada-${i}`);
    await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
    await expect(page.locator('.alert.error')).toBeVisible();
  }
  await expect(page.locator('.alert.error')).toContainText('bloqueado por 15 min'); await expect(page.locator('.alert.error')).toBeVisible();
  // Mesmo com a senha certa, continua bloqueado.
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText(/Muitas tentativas/)).toBeVisible();
});

test('administrador vê o painel com valores e backup em dia', async ({ page }) => {
  await entrar(page, 'admin@clubgraf.local');
  await expect(page.getByRole('heading', { name: /Olá, Edvan/ })).toBeVisible();
  await expect(page.getByText('Faturamento do mês')).toBeVisible();
  await expect(page.getByText(/Backup ok/)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('backup atrasado aparece em destaque', async ({ page }) => {
  await cenario(page, 'backup-atrasado');
  await entrar(page, 'admin@clubgraf.local');
  await expect(page.getByRole('alert')).toContainText('O último backup foi há 3 dia(s).');
});

test('mês no prejuízo mostra o resultado em vermelho', async ({ page }) => {
  await cenario(page, 'mes-fraco');
  await entrar(page, 'financeiro@clubgraf.local');
  const valor = page.locator('.stat', { hasText: 'Resultado do mês' }).locator('.value span');
  await expect(valor).toContainText('-R$');
  await expect(valor).toHaveCSS('color', 'rgb(240, 68, 56)');
});

test('sistema novo explica o gráfico vazio', async ({ page }) => {
  await cenario(page, 'sem-dados');
  await entrar(page, 'admin@clubgraf.local');
  await expect(page.getByText(/O gráfico aparece assim que o primeiro pagamento/)).toBeVisible();
});

test('perfil Produção não vê valores em dinheiro', async ({ page }) => {
  await entrar(page, 'producao@clubgraf.local');
  await expect(page.getByText('Pedidos por etapa')).toBeVisible();
  await expect(page.getByText('Faturamento do mês')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('R$');
  await expect(page.getByRole('link', { name: /Financeiro/ })).toHaveCount(0);
});

test('funcionário novo precisa criar a própria senha', async ({ page }) => {
  await entrar(page, 'novo@clubgraf.local');
  await expect(page.getByRole('heading', { name: 'Crie sua senha' })).toBeVisible();
  await page.getByLabel('Senha atual').fill(SENHA);
  await page.getByLabel('Nova senha', { exact: true }).fill('curta1');
  await page.getByLabel('Repita a nova senha').fill('curta1');
  await page.getByRole('button', { name: 'Salvar senha' }).click();
  await expect(page.locator('.alert.error')).toBeVisible();
  await page.getByLabel('Nova senha', { exact: true }).fill('Grafica2026forte');
  await page.getByLabel('Repita a nova senha').fill('Grafica2026forte');
  await page.getByRole('button', { name: 'Salvar senha' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
});

test('PC servidor desligado mostra mensagem clara', async ({ page }) => {
  await cenario(page, 'servidor-fora');
  await entrar(page, 'admin@clubgraf.local');
  await expect(page.getByText(/Sem conexão com o servidor do CRM/)).toBeVisible();
});

test('sair volta para o login e protege o painel', async ({ page }) => {
  await entrar(page, 'admin@clubgraf.local');
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  const menu = page.getByRole('button', { name: 'Abrir menu' });
  if (await menu.isVisible()) await menu.click(); // no celular o menu fica escondido
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
});

test('nada fica escondido atrás da faixa do protótipo nem passa da largura da tela', async ({ page }) => {
  await entrar(page, 'admin@clubgraf.local', 'errada-123');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const nota = await page.locator('.lock-note').boundingBox();
  const pilula = await page.locator('.mockbar-pill').boundingBox();
  expect(nota!.y + nota!.height).toBeLessThanOrEqual(pilula!.y);
  const largura = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(largura).toBeLessThanOrEqual(0);
});

test('no celular, o menu abre e leva para outra tela', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'só no celular');
  await entrar(page, 'admin@clubgraf.local');
  await page.getByRole('button', { name: 'Abrir menu' }).click();
  await page.getByRole('link', { name: /Clientes/ }).click();
  await expect(page.getByRole('button', { name: 'Abrir menu' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Clientes' })).toBeVisible();
});
