import { expect, test as base, type Page } from '@playwright/test';

// Cadastro de produtos: tabela de preços, custo e margem, desativar, e ligação com pedidos e orçamento.
const test = base.extend<{ semErrosJs: void }>({
  semErrosJs: [async ({ page }, use) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await use();
    expect(erros, 'erros de JavaScript na tela').toEqual([]);
  }, { auto: true }],
});

async function entrar(page: Page, quem: string, rota = '#/produtos') {
  await page.goto('./');
  await page.getByRole('button', { name: quem, exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await page.goto(`./${rota}`);
}
const tabela = (page: Page) => page.locator('.products-table');

async function novoProduto(page: Page, nome: string, preco: string, custo = '10,00') {
  await page.getByRole('button', { name: 'Novo produto' }).click();
  await page.getByLabel('Nome').fill(nome);
  await page.getByLabel('Categoria', { exact: true }).selectOption('Brindes');
  await page.getByLabel('Unidade').selectOption('KIT');
  await page.getByLabel('Preço de venda (R$)').fill(preco);
  await page.getByLabel('Custo (R$)').fill(custo);
  await page.getByLabel('Descrição padrão (sai no orçamento)').fill('Caneca + chaveiro');
  await page.getByRole('button', { name: 'Cadastrar produto' }).click();
  await expect(page.getByText(`Produto ${nome} cadastrado.`)).toBeVisible();
}

test('administrador vê preço, custo e margem, filtra por categoria e busca', async ({ page }) => {
  await entrar(page, 'Administrador');
  await expect(page.getByRole('heading', { name: 'Produtos' })).toBeVisible();
  const banner = tabela(page).locator('tr', { hasText: 'Banner em Lona' });
  await expect(banner).toContainText('R$ 59,90');
  await expect(banner).toContainText('/M²');
  await expect(banner).toContainText('60%');
  await page.getByRole('group', { name: 'Filtrar por categoria' }).getByRole('button', { name: 'Cartão de Visita' }).click();
  await expect(tabela(page).locator('tbody tr')).toHaveCount(2);
  await page.getByRole('group', { name: 'Filtrar por categoria' }).getByRole('button', { name: 'Todas' }).click();
  await page.getByLabel('Buscar produto').fill('lona');
  await expect(tabela(page).locator('tbody tr')).toHaveCount(1);
});

test('cadastra produto e ele aparece no pedido novo', async ({ page }) => {
  await entrar(page, 'Administrador');
  await novoProduto(page, 'Kit Brinde Empresa', '45,00');
  await expect(tabela(page).locator('tr', { hasText: 'Kit Brinde Empresa' })).toContainText('Caneca + chaveiro');
  await page.goto('./#/pedidos');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await expect(page.locator('#ped-prod-0 option', { hasText: 'Kit Brinde Empresa' })).toHaveCount(1);
});

test('confere o formulário: campos obrigatórios e nome repetido', async ({ page }) => {
  await entrar(page, 'Administrador');
  await page.getByRole('button', { name: 'Novo produto' }).click();
  await page.getByRole('button', { name: 'Cadastrar produto' }).click();
  await expect(page.getByText('Informe o nome (pelo menos 3 letras).')).toBeVisible();
  await expect(page.getByText('Escolha a categoria.')).toBeVisible();
  await expect(page.getByText('Informe o preço, ex.: 59,90')).toBeVisible();
  await page.getByLabel('Nome').fill('banner EM lona');
  await page.getByLabel('Categoria', { exact: true }).selectOption('Banners e Placas');
  await page.getByLabel('Preço de venda (R$)').fill('50');
  await page.getByRole('button', { name: 'Cadastrar produto' }).click();
  await expect(page.getByRole('alert')).toContainText('Já existe um produto com esse nome.');
});

test('mudar o preço avisa que pedidos antigos não mudam e guarda o histórico', async ({ page }) => {
  await entrar(page, 'Administrador');
  await page.getByRole('button', { name: 'Editar Banner em Lona' }).click();
  await page.getByLabel('Preço de venda (R$)').fill('64,90');
  await expect(page.getByText(/O preço novo vale para pedidos e orçamentos novos\. Os \d+ pedidos que já têm este produto continuam com o preço antigo\./)).toBeVisible();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Produto Banner em Lona atualizado.')).toBeVisible();
  await expect(tabela(page).locator('tr', { hasText: 'Banner em Lona' })).toContainText('R$ 64,90');
  await page.getByRole('button', { name: 'Editar Banner em Lona' }).click();
  await page.getByText('Histórico de preço (1)').click();
  await expect(page.locator('.prod-history')).toContainText('R$ 59,90 → R$ 64,90');
});

test('preço abaixo do custo: aviso no formulário e na lista', async ({ page }) => {
  await entrar(page, 'Administrador');
  await page.getByRole('button', { name: 'Editar Banner em Lona' }).click();
  await page.getByLabel('Preço de venda (R$)').fill('20,00');
  await expect(page.getByRole('status').filter({ hasText: 'cada venda dá R$ 4,00 de prejuízo' })).toBeVisible();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('alert')).toContainText('Banner em Lona está com preço abaixo do custo.');
  await expect(tabela(page).locator('tr', { hasText: 'Banner em Lona' })).toContainText('Prejuízo');
});

test('desativar tira o produto dos pedidos novos; reativar devolve', async ({ page }) => {
  await entrar(page, 'Administrador');
  await page.getByRole('button', { name: 'Editar Banner em Lona' }).click();
  await expect(page.getByRole('button', { name: 'Apagar', exact: true })).toHaveCount(0); // já usado em pedidos
  await page.getByRole('button', { name: 'Desativar produto' }).click();
  await page.getByRole('button', { name: 'Desativar', exact: true }).click();
  await expect(page.getByText('Banner em Lona foi desativado.')).toBeVisible();
  await expect(tabela(page).locator('tr', { hasText: 'Banner em Lona' })).toHaveCount(0);
  await page.getByLabel(/Mostrar desativados/).check();
  await expect(tabela(page).locator('tr', { hasText: 'Banner em Lona' })).toContainText('Desativado');
  await page.goto('./#/pedidos');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await expect(page.locator('#ped-prod-0 option', { hasText: 'Banner em Lona' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('./#/produtos');
  await page.getByLabel(/Mostrar desativados/).check();
  await page.getByRole('button', { name: 'Editar Banner em Lona' }).click();
  await page.getByRole('button', { name: 'Reativar produto' }).click();
  await expect(page.getByText('Banner em Lona voltou para os pedidos novos.')).toBeVisible();
});

test('produto que nunca foi usado pode ser apagado', async ({ page }) => {
  await entrar(page, 'Administrador');
  await novoProduto(page, 'Produto Para Apagar', '10,00', '2,00');
  await page.getByRole('button', { name: 'Editar Produto Para Apagar' }).click();
  await page.getByRole('button', { name: 'Apagar', exact: true }).click();
  await page.getByRole('button', { name: 'Apagar produto' }).click();
  await expect(page.getByText('Produto Para Apagar foi apagado.')).toBeVisible();
  await expect(tabela(page).locator('tr', { hasText: 'Produto Para Apagar' })).toHaveCount(0);
});

test('Atendimento vê a tabela de preços sem custo; Produção não vê Produtos', async ({ page, browser }) => {
  await entrar(page, 'Atendimento');
  await expect(tabela(page).locator('tr', { hasText: 'Banner em Lona' })).toContainText('R$ 59,90');
  await expect(page.getByRole('columnheader', { name: 'Custo' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Novo produto' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Editar / })).toHaveCount(0);

  const ctx = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const p2 = await ctx.newPage();
  await entrar(p2, 'Produção', '#/');
  await expect(p2.getByRole('link', { name: 'Produtos' })).toHaveCount(0);
  await ctx.close();
});

test('unidade e descrição padrão do produto saem no orçamento', async ({ page, isMobile }) => {
  await entrar(page, 'Atendimento', '#/pedidos');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.getByLabel('Cliente').fill('thiago nogueira');
  await page.getByRole('option', { name: 'Thiago Nogueira Lima' }).click();
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona' });
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  const aviso = page.getByText(/Pedido #\d+ criado como Orçamento\./);
  await expect(aviso).toBeVisible();
  const n = (await aviso.textContent())!.match(/#(\d+)/)![1];
  if (isMobile) await page.getByRole('tab', { name: /Orçamento/ }).click();
  await page.getByRole('button', { name: new RegExp(`^Abrir pedido ${n} de`) }).click();
  await page.getByRole('button', { name: 'Orçamento', exact: true }).click();
  const folha = page.frameLocator('.quote-preview iframe');
  await expect(folha.getByText('Lona fosca 440g com ilhós')).toBeVisible();
  await expect(folha.locator('.pill', { hasText: 'M²' })).toBeVisible();
});
