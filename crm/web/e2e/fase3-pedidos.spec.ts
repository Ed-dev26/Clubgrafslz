import { expect, test as base, type Page } from '@playwright/test';

// Fase 3: pedidos.
const test = base.extend<{ semErrosJs: void }>({
  semErrosJs: [async ({ page }, use) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await use();
    expect(erros, 'erros de JavaScript na tela').toEqual([]);
  }, { auto: true }],
});

async function abrirPedidos(page: Page, quem: string, cenario = 'normal') {
  await page.addInitScript((c) => { try { localStorage.setItem('crm-mock-cenario', c); } catch { /* */ } }, cenario);
  await page.goto('./');
  await page.getByRole('button', { name: quem, exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await page.goto('./#/pedidos');
  await expect(page.getByRole('heading', { name: 'Pedidos' })).toBeVisible();
}

/** No celular as etapas ficam em abas: mostra a etapa pedida. */
async function verEtapa(page: Page, etapa: string, isMobile: boolean) {
  if (isMobile) await page.getByRole('tab', { name: new RegExp(etapa) }).click();
  return page.getByRole('region', { name: etapa });
}

test('cria pedido com cliente, produtos, prazo sugerido e desconto', async ({ page, isMobile }) => {
  await abrirPedidos(page, 'Atendimento');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.getByLabel('Cliente').fill('thiago nogueira');
  await page.getByRole('option', { name: 'Thiago Nogueira Lima' }).click();
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona · R$ 59,90' });
  await page.getByLabel('Qtd.').fill('2');
  await expect(page.getByText(/Sugerido pelo produto que demora mais \(2 dias\)/)).toBeVisible();
  await page.getByLabel('Desconto (R$)').fill('19,80');
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(page.getByRole('alert')).toContainText('Informe o motivo do desconto.');
  await page.getByLabel('Motivo do desconto').fill('Cliente fiel');
  await expect(page.locator('.modal .totals .total')).toContainText('R$ 100,00');
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(page.getByText(/Pedido #\d+ criado como Orçamento\./)).toBeVisible();
  const col = await verEtapa(page, 'Orçamento', isMobile);
  await expect(col.getByText('Thiago Nogueira Lima').last()).toBeVisible();
});

test('desconto maior que o pedido é recusado', async ({ page }) => {
  await abrirPedidos(page, 'Atendimento');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.getByLabel('Cliente').fill('thiago');
  await page.getByRole('option', { name: 'Thiago Nogueira Lima' }).click();
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona · R$ 59,90' });
  await page.getByLabel('Desconto (R$)').fill('100');
  await page.getByLabel('Motivo do desconto').fill('teste');
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(page.getByRole('alert')).toContainText('O desconto não pode ser maior que o valor do pedido.');
});

test('avança etapa e registra no histórico', async ({ page, isMobile }) => {
  await abrirPedidos(page, 'Atendimento');
  const col = await verEtapa(page, 'Orçamento', isMobile);
  await col.locator('.kcard-open').first().click();
  await expect(page.getByRole('dialog').getByRole('heading')).toHaveText(/#\d+/);
  const numero = (await page.getByRole('dialog').getByRole('heading').innerText()).match(/#\d+/)![0];
  await page.getByRole('button', { name: 'Avançar para Arte' }).click();
  await expect(page.locator('.alert.ok')).toHaveText(`Pedido ${numero} foi para Arte.`);
  await expect(page.getByRole('dialog')).toContainText('Orçamento → Arte');
  await expect(page.getByRole('dialog')).toContainText('Pedro Atendimento');
});

test('voltar etapa e cancelar exigem motivo', async ({ page, isMobile }) => {
  await abrirPedidos(page, 'Atendimento');
  const col = await verEtapa(page, 'Aprovação', isMobile);
  await col.locator('.kcard-open').first().click();
  await page.getByRole('button', { name: 'Voltar para Arte' }).click();
  const confirmar = page.getByRole('dialog').getByRole('button', { name: 'Voltar para Arte' });
  await expect(confirmar).toBeDisabled();
  await page.getByLabel(/Por que o pedido volta/).fill('Cliente pediu outra cor');
  await confirmar.click();
  await expect(page.getByRole('dialog')).toContainText('Aprovação → Arte: Cliente pediu outra cor');

  await page.getByRole('button', { name: 'Cancelar pedido' }).click();
  await page.getByLabel('Motivo do cancelamento').fill('Cliente desistiu');
  await page.getByRole('button', { name: 'Confirmar cancelamento' }).click();
  await expect(page.getByRole('dialog')).toContainText('Arte → Cancelado: Cliente desistiu');
  await expect(page.getByRole('button', { name: /Avançar/ })).toHaveCount(0);
});

test('produção não vê valores e só move entre produção e pronto', async ({ page, isMobile }) => {
  await abrirPedidos(page, 'Produção');
  await expect(page.getByRole('button', { name: 'Novo pedido' })).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('R$');
  let col = await verEtapa(page, 'Orçamento', isMobile);
  await col.locator('.kcard-open').first().click();
  await expect(page.getByRole('button', { name: /Avançar|Voltar|Cancelar/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Fechar' }).click();
  col = await verEtapa(page, 'Produção', isMobile);
  await col.locator('.kcard-open').first().click();
  await expect(page.getByRole('button', { name: 'Avançar para Pronto' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancelar pedido' })).toHaveCount(0);
});

test('busca por número e por cliente', async ({ page }) => {
  await abrirPedidos(page, 'Administrador');
  await page.getByLabel('Buscar pedido').fill('1001');
  await expect(page.locator('.kcard')).toHaveCount(1);
  await page.getByLabel('Buscar pedido').fill('zzz-ninguem');
  await expect(page.locator('.kcard')).toHaveCount(0);
});

test('mês com atrasos: faixa vermelha filtra só os atrasados', async ({ page }) => {
  await abrirPedidos(page, 'Administrador', 'mes-fraco');
  const faixa = page.locator('.late-strip');
  await expect(faixa).toContainText(/pedidos? (está|estão) com prazo vencido/);
  const n = Number((await faixa.innerText()).match(/\d+/)![0]);
  await faixa.click();
  await expect(page.locator('.kcard')).toHaveCount(n);
  await expect(page.locator('.kcard:not(.late)')).toHaveCount(0);
});

test('sistema novo convida a criar o primeiro pedido', async ({ page }) => {
  await abrirPedidos(page, 'Administrador', 'sem-dados');
  await expect(page.getByText('Nenhum pedido ainda.')).toBeVisible();
});
