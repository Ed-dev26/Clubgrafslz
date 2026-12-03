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
  await page.addInitScript(() => { try { sessionStorage.setItem('crm-mock-precos-teste', JSON.stringify({ 'Banner em Lona com acabamento': [5990, 2400, 2, 'Lona fosca 440g com ilhós'] })); } catch { /* */ } });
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
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona com acabamento' });
  await page.locator('#ped-larg-0').fill('1'); await page.locator('#ped-alt-0').fill('1'); // lona é vendida por m²
  await page.getByLabel('Qtd.').fill('2');
  await expect(page.getByText(/Sugerido pelo produto que demora mais \(2 dias\)/)).toBeVisible();
  // Atendimento dá até 5% (Pacote Preço certo); acima disso só o gerente.
  await page.getByLabel('Desconto (R$)').fill('19,80');
  await expect(page.getByText('Acima de 5% (R$ 5,99) só o gerente pode dar.')).toBeVisible();
  await page.getByLabel('Desconto (R$)').fill('5,00');
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(page.getByRole('alert')).toContainText('Informe o motivo do desconto.');
  await page.getByLabel('Motivo do desconto').fill('Cliente fiel');
  await expect(page.locator('.modal .totals .total')).toContainText('R$ 114,80');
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
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona com acabamento' });
  await page.locator('#ped-larg-0').fill('1'); await page.locator('#ped-alt-0').fill('1'); // lona é vendida por m²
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

test('cliente que falta: campo fica destacado e com aviso', async ({ page }) => {
  await abrirPedidos(page, 'Atendimento');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona com acabamento' });
  await page.locator('#ped-larg-0').fill('1'); await page.locator('#ped-alt-0').fill('1'); // lona é vendida por m²
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  const campo = page.locator('#ped-cliente');
  await expect(campo).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('Escolha o cliente ou cadastre um novo.')).toBeVisible();
  await expect(campo).toBeFocused();
  await campo.fill('thiago');
  await expect(campo).toHaveAttribute('aria-invalid', 'false');
});

test('cadastro rápido de cliente dentro do pedido mantém o que já foi preenchido', async ({ page }) => {
  await abrirPedidos(page, 'Atendimento');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona com acabamento' });
  await page.locator('#ped-larg-0').fill('1'); await page.locator('#ped-alt-0').fill('1'); // lona é vendida por m²
  await page.getByLabel('Qtd.').fill('3');
  await page.getByLabel('Observações').fill('Entregar na loja');
  await page.locator('#ped-cliente').fill('Padaria Pão Quente');
  await expect(page.getByText('Nenhum cliente com esse nome.')).toBeVisible();
  await page.getByRole('button', { name: 'Cadastrar cliente novo' }).click();
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Padaria Pão Quente');
  await page.getByRole('button', { name: 'Salvar e usar no pedido' }).click();
  await expect(page.getByRole('alert')).toContainText(/WhatsApp|telefone/i);
  await page.getByLabel('WhatsApp').fill('98988887777');
  await expect(page.getByLabel('WhatsApp')).toHaveValue('(98) 98888-7777');
  await page.getByRole('button', { name: 'Salvar e usar no pedido' }).click();
  await expect(page.locator('.chosen')).toContainText('Padaria Pão Quente');
  await expect(page.getByLabel('Qtd.')).toHaveValue('3');
  await expect(page.getByLabel('Observações')).toHaveValue('Entregar na loja');
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(page.getByText(/Pedido #\d+ criado como Orçamento\./)).toBeVisible();
  await page.getByRole('searchbox').or(page.getByPlaceholder(/Buscar/)).first().fill('Padaria Pão Quente');
  await expect(page.getByText('Padaria Pão Quente').first()).toBeVisible();
});

test('nome do produto aparece inteiro, com preço, abaixo da escolha', async ({ page }) => {
  await abrirPedidos(page, 'Atendimento');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona com acabamento' });
  await page.locator('#ped-larg-0').fill('1'); await page.locator('#ped-alt-0').fill('1'); // lona é vendida por m²
  const info = page.locator('.item-info').first();
  await expect(info).toBeVisible();
  const nome = await info.locator('b').innerText();
  expect(nome.length).toBeGreaterThan(5);
  // O texto não pode estar cortado: largura do conteúdo cabe na caixa.
  const cortado = await info.locator('b').evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(cortado).toBe(false);
  await expect(info).toContainText(/R\$\s.*cada/);
});

test('administrador também tem o cadastro rápido', async ({ page }) => {
  await abrirPedidos(page, 'Administrador');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await expect(page.getByRole('button', { name: 'Cadastrar cliente novo' })).toBeVisible();
});

test('quantidade: apagar o 1 e digitar outro número troca de verdade (não vira 12)', async ({ page }) => {
  await abrirPedidos(page, 'Atendimento');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona com acabamento' });
  await page.locator('#ped-larg-0').fill('1'); await page.locator('#ped-alt-0').fill('1'); // lona é vendida por m²
  const qtd = page.getByLabel('Qtd.');
  // Como no celular: toca no fim do campo, apaga e digita.
  await qtd.click();
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await expect(qtd).toHaveValue('');
  await page.keyboard.type('2');
  await expect(qtd).toHaveValue('2');
  // Tocar de novo seleciona o número: digitar troca de uma vez.
  await page.getByLabel('Desconto (R$)').click();
  await qtd.click();
  await page.keyboard.type('3');
  await expect(qtd).toHaveValue('3');
  await expect(page.locator('.modal')).toContainText('R$ 179,70');
  // Letras não entram; vazio ao sair volta para 1.
  await page.keyboard.press('Backspace');
  await page.keyboard.type('a');
  await expect(qtd).toHaveValue('');
  await page.getByLabel('Desconto (R$)').click();
  await expect(qtd).toHaveValue('1');
});
