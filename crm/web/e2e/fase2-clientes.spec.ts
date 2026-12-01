import { expect, test as base, type Page } from '@playwright/test';

// Fase 2: clientes.
const test = base.extend<{ semErrosJs: void }>({
  semErrosJs: [async ({ page }, use) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await use();
    expect(erros, 'erros de JavaScript na tela').toEqual([]);
  }, { auto: true }],
});

async function abrirClientes(page: Page, quem: string, cenario = 'normal') {
  await page.addInitScript((c) => { try { localStorage.setItem('crm-mock-cenario', c); } catch { /* */ } }, cenario);
  await page.goto('./');
  await page.getByRole('button', { name: quem, exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await page.goto('./#/clientes');
  await expect(page.getByRole('heading', { name: 'Clientes' })).toBeVisible();
}

test('lista os clientes e busca pelo WhatsApp', async ({ page }) => {
  await abrirClientes(page, 'Atendimento');
  await expect(page.getByText('46 clientes cadastrados')).toBeVisible();
  await page.getByLabel('Buscar cliente').fill('(98) 98157-2897');
  await expect(page.getByText('1 encontrados')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thiago Nogueira Lima' })).toBeVisible();
});

test('busca pelo CPF e sem resultado explica o que fazer', async ({ page }) => {
  await abrirClientes(page, 'Administrador');
  await page.getByLabel('Buscar cliente').fill('529.982.247-25');
  await expect(page.getByRole('button', { name: 'Thiago Nogueira Lima' })).toBeVisible();
  await page.getByLabel('Buscar cliente').fill('xyzninguem');
  await expect(page.getByText(/Nenhum cliente encontrado para "xyzninguem"/)).toBeVisible();
});

test('cadastro avisa CPF inválido antes de salvar', async ({ page }) => {
  await abrirClientes(page, 'Atendimento');
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  await page.getByLabel('Nome completo').fill('Maria Teste');
  await page.getByLabel(/^CPF/).fill('12345678900');
  await expect(page.getByLabel(/^CPF/)).toHaveValue('123.456.789-00');
  await page.getByRole('button', { name: 'Salvar cliente' }).click();
  await expect(page.getByText('CPF inválido. Confira os números.')).toBeVisible();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('não deixa cadastrar o mesmo CPF duas vezes', async ({ page }) => {
  await abrirClientes(page, 'Atendimento');
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  await page.getByLabel('Nome completo').fill('Thiago Repetido');
  await page.getByLabel(/^CPF/).fill('52998224725');
  await page.getByRole('button', { name: 'Salvar cliente' }).click();
  await expect(page.getByRole('alert')).toContainText('Já existe um cliente com esse CPF: Thiago Nogueira Lima');
});

test('cadastra, encontra e edita um cliente', async ({ page }) => {
  await abrirClientes(page, 'Atendimento');
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  await page.getByLabel('Nome completo').fill('Zélia Gráfica Teste');
  await page.getByLabel('WhatsApp', { exact: true }).fill('98991112222');
  await expect(page.getByLabel('WhatsApp', { exact: true })).toHaveValue('(98) 99111-2222');
  await page.getByRole('button', { name: 'Salvar cliente' }).click();
  await expect(page.getByText('Zélia Gráfica Teste cadastrado.')).toBeVisible();

  await page.getByLabel('Buscar cliente').fill('zelia');
  await page.getByRole('button', { name: 'Zélia Gráfica Teste' }).click();
  await page.getByRole('button', { name: 'Editar' }).click();
  await page.getByLabel('Cidade').fill('Raposa');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Zélia Gráfica Teste atualizado.')).toBeVisible();
  await expect(page.locator('tr', { hasText: 'Zélia' })).toContainText(/Raposa|99111-2222/);
});

test('anonimizar pede confirmação escrita e apaga os dados pessoais', async ({ page }) => {
  await abrirClientes(page, 'Administrador');
  await page.getByLabel('Buscar cliente').fill('Thiago Nogueira Lima');
  await page.getByRole('button', { name: 'Thiago Nogueira Lima' }).click();
  await page.getByRole('button', { name: 'Anonimizar' }).click();
  const confirmar = page.getByRole('button', { name: 'Anonimizar agora' });
  await expect(confirmar).toBeDisabled();
  await page.getByLabel('Para confirmar, digite ANONIMIZAR').fill('anonimizar');
  await confirmar.click();
  await expect(page.getByText(/Cliente anonimizado\./)).toBeVisible();
  await expect(page.getByRole('dialog')).not.toContainText('98157');
});

test('atendimento não vê as ações de LGPD', async ({ page }) => {
  await abrirClientes(page, 'Atendimento');
  await page.locator('.link-btn').first().click();
  await expect(page.getByRole('button', { name: 'Editar' })).toBeVisible();
  await expect(page.getByText('Direitos do titular (LGPD)')).toHaveCount(0);
});

test('com muitos clientes, as páginas funcionam', async ({ page }) => {
  await abrirClientes(page, 'Administrador', 'muitos-clientes');
  await expect(page.getByText('1250 clientes cadastrados')).toBeVisible();
  await expect(page.getByText('Página 1 de 63')).toBeVisible();
  await page.getByRole('button', { name: /Próxima/ }).click();
  await expect(page.getByText('Página 2 de 63')).toBeVisible();
});

test('sistema novo convida a cadastrar o primeiro cliente', async ({ page }) => {
  await abrirClientes(page, 'Administrador', 'sem-dados');
  await expect(page.getByRole('button', { name: 'Cadastrar o primeiro cliente' })).toBeVisible();
});

test('produção não acessa clientes', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Produção', exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Clientes/ })).toHaveCount(0);
  await page.goto('./#/clientes');
  await expect(page.getByRole('heading', { name: 'Clientes' })).toHaveCount(0);
});
