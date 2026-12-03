import { expect, test as base, type Page } from '@playwright/test';

// Pacote Preço certo: lona e adesivo por m² (mínimo de R$ 39 por item), calculadora rápida e desconto padrão de 5%.
const test = base.extend<{ semErrosJs: void }>({
  semErrosJs: [async ({ page }, use) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await use();
    expect(erros, 'erros de JavaScript na tela').toEqual([]);
  }, { auto: true }],
});
test.use({ timezoneId: 'America/Fortaleza', locale: 'pt-BR' });

// Banner: R$ 59,90 o m², custo R$ 24,00 o m².
const PRECOS = { 'Banner em Lona com acabamento': [5990, 2400, 2, 'Lona fosca 440g com ilhós'], 'Impressão colorida A4 sulfite 75g': [150, 40, 1] };
async function entrar(page: Page, quem: string, rota = '#/pedidos') {
  await page.addInitScript((p) => { try { sessionStorage.setItem('crm-mock-precos-teste', JSON.stringify(p)); } catch { /* */ } }, PRECOS);
  await page.goto('./');
  await page.getByRole('button', { name: quem, exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await page.goto(`./${rota}`);
}
async function novoPedidoBanner(page: Page) {
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.getByLabel('Cliente').fill('thiago nogueira');
  await page.getByRole('option', { name: 'Thiago Nogueira Lima' }).click();
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona com acabamento' });
}

test('lona por m²: largura × altura × peças, e a medida vai para o pedido', async ({ page, isMobile }) => {
  await entrar(page, 'Atendimento');
  await novoPedidoBanner(page);
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(page.getByRole('alert')).toContainText('Informe largura e altura de Banner em Lona com acabamento em metros');
  await page.getByLabel('Largura (m)').fill('1,20');
  await page.getByLabel('Altura (m)').fill('0,80');
  await page.getByLabel('Qtd.').fill('2');
  await expect(page.getByTestId('calc-0')).toContainText('0,96 m² cada · 1,92 m² no total · R$ 115,00');
  await expect(page.locator('.modal .totals .total')).toContainText('R$ 115,00');
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  const aviso = page.getByText(/Pedido #\d+ criado como Orçamento\./);
  await expect(aviso).toBeVisible();
  const n = (await aviso.textContent())!.match(/#(\d+)/)![1]!;
  if (isMobile) await page.getByRole('tab', { name: /Orçamento/ }).click();
  await page.getByRole('button', { name: new RegExp(`^Abrir pedido ${n} de`) }).click();
  await expect(page.getByRole('dialog', { name: `Pedido #${n}` })).toContainText('2× Banner em Lona com acabamento (1,20 × 0,80 m)');
  await expect(page.getByRole('dialog', { name: `Pedido #${n}` }).locator('.totals .total')).toContainText('R$ 115,00');
});

test('lona pequena cobra o mínimo de R$ 39', async ({ page }) => {
  await entrar(page, 'Atendimento');
  await novoPedidoBanner(page);
  await page.getByLabel('Largura (m)').fill('0,30');
  await page.getByLabel('Altura (m)').fill('0,30');
  await expect(page.getByTestId('calc-0')).toContainText('mínimo de R$ 39,00');
  await expect(page.locator('.modal .totals .total')).toContainText('R$ 39,00');
});

test('botão Dar 5% preenche desconto e motivo; acima de 5% só o gerente', async ({ page }) => {
  await entrar(page, 'Atendimento');
  await novoPedidoBanner(page);
  await page.getByLabel('Largura (m)').fill('1');
  await page.getByLabel('Altura (m)').fill('1');
  await page.getByLabel('Qtd.').fill('2'); // R$ 119,80
  await page.getByRole('button', { name: 'Dar 5%' }).click();
  await expect(page.getByLabel('Desconto (R$)')).toHaveValue('5,99');
  await expect(page.getByLabel('Motivo do desconto')).toHaveValue('Desconto de 5% a pedido do cliente');
  await expect(page.locator('.modal .totals .total')).toContainText('R$ 113,81');
  await page.getByLabel('Desconto (R$)').fill('12,00');
  await expect(page.getByText('Acima de 5% (R$ 5,99) só o gerente pode dar.')).toBeVisible();
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(page.getByRole('alert')).toContainText('Desconto acima de 5% só com o gerente.');
});

test('gerente pode dar mais que 5%', async ({ page }) => {
  await entrar(page, 'Administrador');
  await novoPedidoBanner(page);
  await page.getByLabel('Largura (m)').fill('1');
  await page.getByLabel('Altura (m)').fill('1');
  await page.getByLabel('Desconto (R$)').fill('10,00');
  await page.getByLabel('Motivo do desconto').fill('Cliente antigo');
  await expect(page.getByText(/só o gerente pode dar/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(page.getByText(/Pedido #\d+ criado como Orçamento\./)).toBeVisible();
});

test('calculadora de m² em Produtos: preço cadastrado, simulação sem preço e mínimo', async ({ page }) => {
  await entrar(page, 'Atendimento', '#/produtos');
  await page.getByRole('button', { name: 'Calcular m²' }).click();
  const dlg = page.getByRole('dialog', { name: 'Calcular por m²' });
  await dlg.getByLabel('Produto').selectOption({ label: 'Banner em Lona com acabamento' });
  await expect(dlg.getByLabel('Preço do m² (R$)')).toHaveValue('59,90');
  await dlg.getByLabel('Largura (m)').fill('2');
  await dlg.getByLabel('Altura (m)').fill('1');
  await expect(dlg.getByTestId('calc-resultado')).toContainText('R$ 119,80');
  await expect(dlg.getByText(/margem/)).toHaveCount(0); // Atendimento não vê custo
  // Produto sem preço: dá para simular digitando o preço do m².
  await dlg.getByLabel('Produto').selectOption({ label: 'Adesivo vinil com impressão' });
  await expect(dlg.getByText('Este produto ainda não tem preço.', { exact: false })).toBeVisible();
  await dlg.getByLabel('Preço do m² (R$)').fill('80,00');
  await expect(dlg.getByTestId('calc-resultado')).toContainText('R$ 160,00');
  await dlg.getByLabel('Largura (m)').fill('0,2');
  await dlg.getByLabel('Altura (m)').fill('0,2');
  await expect(dlg.getByText('Ficou abaixo do mínimo', { exact: false })).toBeVisible();
  await expect(dlg.getByTestId('calc-resultado')).toContainText('R$ 39,00');
});

test('administrador vê custo e margem na calculadora; Vendas mostra os descontos do mês', async ({ page }) => {
  await entrar(page, 'Administrador', '#/produtos');
  await page.getByRole('button', { name: 'Calcular m²' }).click();
  const dlg = page.getByRole('dialog', { name: 'Calcular por m²' });
  await dlg.getByLabel('Produto').selectOption({ label: 'Banner em Lona com acabamento' });
  await dlg.getByLabel('Largura (m)').fill('2');
  await dlg.getByLabel('Altura (m)').fill('1');
  await expect(dlg.getByText('Custo R$ 48,00 · margem 60%')).toBeVisible();
  await page.goto('./#/vendas');
  await expect(page.getByTestId('descontos-30')).toContainText(/Descontos dados em 30 dias: R\$\s[\d.,]+ em \d+ pedidos?\./);
});
