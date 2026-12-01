import { expect, test as base, type Page } from '@playwright/test';

// Fase 6: backup e LGPD.
const test = base.extend<{ semErrosJs: void }>({
  semErrosJs: [async ({ page }, use) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await use();
    expect(erros, 'erros de JavaScript na tela').toEqual([]);
  }, { auto: true }],
});

async function abrir(page: Page, cenario = 'normal', quem = 'Administrador') {
  await page.addInitScript((c) => { try { localStorage.setItem('crm-mock-cenario', c); } catch { /* */ } }, cenario);
  await page.goto('./');
  await page.getByRole('button', { name: quem, exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await page.goto('./#/configuracoes');
}
const lgpd = async (page: Page) => {
  await page.getByRole('button', { name: 'LGPD', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pedidos dos clientes' })).toBeVisible();
};

test('backup em dia: onde estão as cópias, teste de restauração e histórico', async ({ page }) => {
  await abrir(page);
  await expect(page.getByRole('heading', { name: 'Backup em dia' })).toBeVisible();
  for (const onde of ['PC servidor', 'HD externo', 'Google Drive']) await expect(page.locator('.where', { hasText: onde }).locator('.yes')).toBeVisible();
  await expect(page.getByText(/Toda semana o sistema abre um backup/)).toBeVisible();
  await expect(page.locator('.backup-table tbody tr')).toHaveCount(14);
  // Um dia sem HD externo aparece marcado no histórico.
  await expect(page.locator('.backup-table .copy-mark.miss').first()).toBeVisible();
});

test('fazer backup agora mostra as etapas e entra no histórico', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Fazer backup agora' }).click();
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect(page.locator('.steps li').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fazendo backup...' })).toBeDisabled();
  await expect(page.getByRole('status')).toContainText('Backup feito', { timeout: 10000 });
  await expect(page.locator('.backup-table tbody tr').first()).toContainText('Feito à mão por Edvan');
});

test('backup atrasado: avisa a falha, o HD externo, o disco cheio e as noites sem backup', async ({ page }) => {
  await abrir(page, 'backup-atrasado');
  await expect(page.getByRole('heading', { name: 'O último backup falhou' })).toBeVisible();
  await expect(page.getByText(/Último backup bom/)).toBeVisible();
  const alerta = page.getByRole('alert');
  await expect(alerta).toContainText('O HD externo não recebeu a última cópia');
  await expect(alerta).toContainText('Pouco espaço no PC servidor');
  await expect(page.locator('.backup-table').getByText('Não aconteceu').first()).toBeVisible();
  await expect(page.locator('.meter span.bad')).toBeVisible();
});

test('sistema novo: pede o primeiro backup', async ({ page }) => {
  await abrir(page, 'sem-dados');
  await expect(page.getByRole('heading', { name: 'Nenhum backup foi feito ainda' })).toBeVisible();
  await expect(page.getByText('Nenhum backup ainda.')).toBeVisible();
  await expect(page.getByText('Ainda não feito')).toBeVisible();
});

test('como restaurar: passo a passo no PC servidor, fecha com Esc', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Como restaurar' }).click();
  const d = page.getByRole('dialog', { name: 'Como restaurar um backup' });
  await expect(d).toContainText('troca todos os dados atuais');
  await expect(d.locator('.guide li')).toHaveCount(6);
  await page.keyboard.press('Escape');
  await expect(d).toHaveCount(0);
});

test('registrar pedido do cliente: confere os campos e começa com 15 dias de prazo', async ({ page }) => {
  await abrir(page);
  await lgpd(page);
  await page.getByRole('button', { name: 'Registrar pedido' }).click();
  const d = page.getByRole('dialog', { name: 'Registrar pedido do cliente' });
  await d.getByRole('button', { name: 'Registrar' }).click();
  await expect(d.getByText('Escolha o cliente na lista')).toBeVisible();
  await expect(d.getByText('Escolha o que o cliente pediu.')).toBeVisible();
  await d.getByLabel('Não é cliente cadastrado').check();
  await d.getByLabel('Quem pediu').fill('Joana Visitante');
  await d.getByLabel('O que pediu').selectOption('INFORMACAO');
  await expect(d.getByText(/aviso de privacidade/)).toBeVisible();
  await d.getByLabel('Detalhes').fill('Perguntou no balcão como usamos os dados.');
  await d.getByRole('button', { name: 'Registrar' }).click();
  await expect(page.getByRole('status')).toContainText(/Pedido LGPD-\d{4}-\d{4} registrado/);
  const card = page.locator('.req', { hasText: 'Joana Visitante' });
  await expect(card).toContainText(/Faltam 1[45] dias/);
});

test('concluir pedido de exclusão anonimiza o cadastro na hora', async ({ page }) => {
  await abrir(page);
  await lgpd(page);
  const antes = Number((await page.locator('.lgpd-stats span', { hasText: 'anonimizados' }).locator('b').innerText()));
  const card = page.locator('.req', { hasText: 'Apagar os dados' });
  const nome = (await card.locator('.req-who').innerText()).split(' · ')[0]!.trim();
  await card.getByRole('button', { name: 'Concluir' }).click();
  const d = page.getByRole('dialog', { name: 'Concluir pedido' });
  await expect(d.getByLabel(/Anonimizar o cadastro agora/)).toBeChecked();
  await d.getByRole('button', { name: 'Anonimizar e concluir' }).click();
  await expect(d.getByText('mínimo 10 letras')).toBeVisible();
  await d.getByLabel('O que foi feito e como o cliente foi avisado').fill('Cadastro anonimizado, cliente avisado pelo WhatsApp.');
  await d.getByRole('button', { name: 'Anonimizar e concluir' }).click();
  await expect(page.getByRole('status')).toContainText('anonimizado');
  await expect(page.locator('.lgpd-stats span', { hasText: 'anonimizados' }).locator('b')).toHaveText(String(antes + 1));
  await page.goto('./#/clientes');
  await page.getByLabel('Buscar cliente').fill(nome);
  await page.waitForTimeout(600);
  await expect(page.getByText(nome, { exact: true })).toHaveCount(0);
});

test('clientes parados há mais de 5 anos: escolher e anonimizar com confirmação', async ({ page }) => {
  await abrir(page);
  await lgpd(page);
  const linhas = page.locator('.old-table tbody tr');
  await expect(linhas.first()).toBeVisible();
  const total = await linhas.count();
  await expect(page.getByRole('button', { name: /^Anonimizar/ })).toBeDisabled();
  await page.getByLabel('Escolher Bar do Zé').check();
  await page.getByLabel('Escolher Bazar Estrela').check();
  await page.getByRole('button', { name: 'Anonimizar (2)' }).click();
  const d = page.getByRole('dialog', { name: 'Anonimizar clientes' });
  await expect(d).toContainText('Não dá para desfazer');
  await d.getByRole('button', { name: 'Anonimizar para sempre' }).click();
  await expect(page.getByRole('status')).toContainText('2 clientes anonimizados');
  await expect(linhas).toHaveCount(total - 2);
});

test('responsável pelos dados aparece no aviso de privacidade', async ({ page }) => {
  await abrir(page);
  await lgpd(page);
  await page.getByLabel('E-mail ou WhatsApp para o cliente falar').fill('(98) 98111-2233');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.locator('.aviso')).toContainText('(98) 98111-2233');
  await page.getByLabel('Nome (encarregado)').fill('');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Escreva o nome do responsável.');
});

test('só o administrador vê Backup e LGPD', async ({ page }) => {
  await abrir(page, 'normal', 'Financeiro');
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Backup e LGPD' })).toHaveCount(0);
});

test('botões vermelhos têm texto legível', async ({ page }) => {
  await abrir(page);
  await lgpd(page);
  await page.locator('.req', { hasText: 'Apagar os dados' }).getByRole('button', { name: 'Concluir' }).click();
  const b = page.getByRole('button', { name: 'Anonimizar e concluir' });
  const [cor, fundo] = await b.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
  expect(cor).not.toBe(fundo);
  expect(cor).toBe('rgb(255, 255, 255)');
});

test('cabe no celular sem rolar para o lado', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await abrir(page, 'backup-atrasado');
  await expect(page.getByRole('heading', { name: 'O último backup falhou' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await lgpd(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
