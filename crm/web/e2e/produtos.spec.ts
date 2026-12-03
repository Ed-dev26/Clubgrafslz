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
  // Nos testes, um produto real já tem preço (para dar para criar pedido).
  await page.addInitScript(() => { try { sessionStorage.setItem('crm-mock-precos-teste', JSON.stringify({ 'Banner em Lona com acabamento': [5990, 2400, 2, 'Lona fosca 440g com ilhós'] })); } catch { /* */ } });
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


const linha = (page: Page, nome: string) => tabela(page).locator('tbody tr', { hasText: nome });
async function editar(page: Page, nome: string) {
  await linha(page, nome).getByRole('button', { name: `Editar ${nome}`, exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Editar produto' })).toBeVisible();
}

test('mostra os 46 produtos reais, sem os fictícios, com aviso de quem está sem preço', async ({ page }) => {
  await entrar(page, 'Administrador');
  await expect(page.getByRole('heading', { name: 'Produtos' })).toBeVisible();
  await expect(page.getByText('46 de 46 produtos')).toBeVisible();
  await expect(page.getByText('45 produtos estão sem preço.')).toBeVisible();
  await expect(linha(page, 'Camiseta Personalizada')).toHaveCount(0);
  await expect(linha(page, 'Caneca em porcelana personalizada')).toContainText('Sem preço');
  await page.getByRole('group', { name: 'Filtrar por categoria' }).getByRole('button', { name: 'Lonas e Banners' }).click();
  await expect(tabela(page).locator('tbody tr')).toHaveCount(4);
  await page.getByRole('group', { name: 'Filtrar por categoria' }).getByRole('button', { name: 'Todas' }).click();
  await page.getByLabel('Buscar produto').fill('bone truck');
  await expect(tabela(page).locator('tbody tr')).toHaveCount(1);
  await expect(tabela(page).locator('tbody tr')).toContainText('Boné truck');
  await page.getByLabel('Buscar produto').fill('');
  await page.getByRole('button', { name: 'Ver só os sem preço' }).click();
  await expect(tabela(page).locator('tbody tr')).toHaveCount(45);
});

test('cada produto tem botão Editar; tocar na linha também abre', async ({ page }) => {
  await entrar(page, 'Administrador');
  await expect(tabela(page).getByRole('button', { name: /^Editar / })).toHaveCount(46);
  await linha(page, 'Boné truck').locator('td').first().click();
  await expect(page.getByRole('dialog', { name: 'Editar produto' })).toBeVisible();
  await expect(page.getByLabel('Nome')).toHaveValue('Boné truck');
});

test('preenche preço, custo e prazo de um produto real e ele entra no pedido novo', async ({ page }) => {
  await entrar(page, 'Administrador', '#/pedidos');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  // Sem preço não aparece na lista (no celular, opção desligada confundia); um aviso explica.
  await expect(page.locator('#ped-prod-0 option', { hasText: 'Lona com ilhós' })).toHaveCount(0);
  await expect(page.locator('#ped-prod-0 option')).toHaveText(['Escolha (só os com preço)...', 'Banner em Lona com acabamento', '45 sem preço não aparecem. Preencha em Produtos.']);
  await expect(page.getByText('Só 1 produto tem preço. Os outros 45 estão escondidos até você colocar o preço em Produtos.')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: '45 produtos ainda não têm preço e não aparecem na lista.' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto('./#/produtos');
  await editar(page, 'Lona com ilhós');
  await page.getByLabel('Preço de venda (R$)').fill('45,00');
  await page.getByLabel('Custo (R$)').fill('18,00');
  await page.getByLabel('Prazo de produção (dias)').fill('2');
  await expect(page.getByRole('status').filter({ hasText: 'Margem de 60%' })).toBeVisible();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Produto Lona com ilhós atualizado.')).toBeVisible();
  await expect(linha(page, 'Lona com ilhós')).toContainText('R$ 45,00');
  await expect(linha(page, 'Lona com ilhós')).toContainText('60%');
  await expect(page.getByText('44 produtos estão sem preço.')).toBeVisible();
  await page.goto('./#/pedidos');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await expect(page.locator('#ped-prod-0 option', { hasText: /^Lona com ilhós$/ })).toBeEnabled();
  await expect(page.getByRole('status').filter({ hasText: '44 produtos ainda não têm preço' })).toBeVisible();
});

test('sem nenhum preço, o pedido novo explica por que a lista está vazia e leva a Produtos', async ({ page }) => {
  // Igual ao que o Edvan viu: nenhum dos 46 produtos tem preço ainda.
  await page.goto('./');
  await page.getByRole('button', { name: 'Administrador', exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await page.goto('./#/pedidos');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await expect(page.getByText('Nenhum produto tem preço ainda.')).toBeVisible();
  await expect(page.locator('#ped-prod-0 option')).toHaveText(['Nenhum produto com preço', '46 sem preço não aparecem. Preencha em Produtos.']);
  await page.getByRole('link', { name: 'Produtos', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Produtos' })).toBeVisible();
  await page.getByRole('group', { name: 'Filtrar por categoria' }).getByRole('button', { name: 'Brindes' }).click();
  await expect(tabela(page).locator('tbody tr')).toHaveCount(3);
  await expect(tabela(page).locator('tbody tr').first()).toContainText('Brindes');
});

test('cadastra produto novo', async ({ page }) => {
  await entrar(page, 'Administrador');
  await novoProduto(page, 'Kit Brinde Empresa', '45,00');
  await expect(linha(page, 'Kit Brinde Empresa')).toContainText('Caneca + chaveiro');
  await expect(page.getByText('47 de 47 produtos')).toBeVisible();
});

test('confere o formulário: nome, categoria e nome repetido', async ({ page }) => {
  await entrar(page, 'Administrador');
  await page.getByRole('button', { name: 'Novo produto' }).click();
  await page.getByRole('button', { name: 'Cadastrar produto' }).click();
  await expect(page.getByText('Informe o nome (pelo menos 3 letras).')).toBeVisible();
  await expect(page.getByText('Escolha a categoria.')).toBeVisible();
  await page.getByLabel('Nome').fill('lona COM ilhos');
  await page.getByLabel('Categoria', { exact: true }).selectOption('Lonas e Banners');
  await page.getByRole('button', { name: 'Cadastrar produto' }).click();
  await expect(page.getByRole('alert')).toContainText('Já existe um produto com esse nome.');
});

test('mudar o preço avisa que pedidos antigos não mudam e guarda o histórico', async ({ page }) => {
  await entrar(page, 'Administrador');
  await editar(page, 'Banner em Lona com acabamento');
  await page.getByLabel('Preço de venda (R$)').fill('64,90');
  await expect(page.getByText(/O preço novo vale para pedidos e orçamentos novos\./)).toBeVisible();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(linha(page, 'Banner em Lona com acabamento')).toContainText('R$ 64,90');
  await editar(page, 'Banner em Lona com acabamento');
  await page.getByText('Histórico de preço (1)').click();
  await expect(page.locator('.prod-history')).toContainText('R$ 59,90 → R$ 64,90');
});

test('preço abaixo do custo: aviso no formulário e na lista', async ({ page }) => {
  await entrar(page, 'Administrador');
  await editar(page, 'Banner em Lona com acabamento');
  await page.getByLabel('Preço de venda (R$)').fill('20,00');
  await expect(page.getByRole('status').filter({ hasText: 'cada venda dá R$ 4,00 de prejuízo' })).toBeVisible();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('alert')).toContainText('Banner em Lona com acabamento está com preço abaixo do custo.');
  await expect(linha(page, 'Banner em Lona com acabamento')).toContainText('Prejuízo');
});

test('produto usado em pedido só pode ser desativado; reativar devolve', async ({ page, isMobile }) => {
  await entrar(page, 'Administrador', '#/pedidos');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.getByLabel('Cliente').fill('thiago nogueira');
  await page.getByRole('option', { name: 'Thiago Nogueira Lima' }).click();
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona com acabamento' });
  await page.locator('#ped-larg-0').fill('1'); await page.locator('#ped-alt-0').fill('1'); // lona é vendida por m²
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(page.getByText(/Pedido #\d+ criado como Orçamento\./)).toBeVisible();
  void isMobile;
  await page.goto('./#/produtos');
  await editar(page, 'Banner em Lona com acabamento');
  await expect(page.getByText(/Está em \d+ pedido/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Apagar', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Desativar produto' }).click();
  await page.getByRole('button', { name: 'Desativar', exact: true }).click();
  await expect(page.getByText('Banner em Lona com acabamento foi desativado.')).toBeVisible();
  await expect(linha(page, 'Banner em Lona com acabamento')).toHaveCount(0);
  await page.getByLabel(/Mostrar desativados/).check();
  await expect(linha(page, 'Banner em Lona com acabamento')).toContainText('Desativado');
  await editar(page, 'Banner em Lona com acabamento');
  await page.getByRole('button', { name: 'Reativar produto' }).click();
  await expect(page.getByText('Banner em Lona com acabamento voltou para os pedidos novos.')).toBeVisible();
});

test('produto que nunca foi usado pode ser apagado', async ({ page }) => {
  await entrar(page, 'Administrador');
  await novoProduto(page, 'Produto Para Apagar', '10,00', '2,00');
  await editar(page, 'Produto Para Apagar');
  await page.getByRole('button', { name: 'Apagar', exact: true }).click();
  await page.getByRole('button', { name: 'Apagar produto' }).click();
  await expect(page.getByText('Produto Para Apagar foi apagado.')).toBeVisible();
  await expect(linha(page, 'Produto Para Apagar')).toHaveCount(0);
});

test('Atendimento vê a tabela sem custo e sem editar; Produção não vê Produtos', async ({ page, browser }) => {
  await entrar(page, 'Atendimento');
  await expect(linha(page, 'Banner em Lona com acabamento')).toContainText('R$ 59,90');
  await expect(page.getByText('Peça ao administrador para preencher.')).toBeVisible();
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
  await entrar(page, 'Administrador', '#/pedidos');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.getByLabel('Cliente').fill('thiago nogueira');
  await page.getByRole('option', { name: 'Thiago Nogueira Lima' }).click();
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona com acabamento' });
  await page.locator('#ped-larg-0').fill('1'); await page.locator('#ped-alt-0').fill('1'); // lona é vendida por m²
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
