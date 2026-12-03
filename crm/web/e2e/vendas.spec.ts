import { expect, test as base, type Page } from '@playwright/test';

// Pacote Vendas: funil de orçamentos, cobrança de resposta, motivo de perda e regra de pagamento (50% + 50%, ou 100% abaixo de R$ 150).
const test = base.extend<{ semErrosJs: void }>({
  semErrosJs: [async ({ page }, use) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await use();
    expect(erros, 'erros de JavaScript na tela').toEqual([]);
  }, { auto: true }],
});
test.use({ timezoneId: 'America/Fortaleza', locale: 'pt-BR' });

const PRECOS = { 'Banner em Lona com acabamento': [5990, 2400, 2, 'Lona fosca 440g com ilhós'], 'Impressão colorida A4 sulfite 75g': [150, 40, 1] };
async function entrar(page: Page, quem: string, rota = '#/', cenario = 'normal') {
  await page.addInitScript((c) => { try { localStorage.setItem('crm-mock-cenario', c); } catch { /* */ } }, cenario);
  await page.addInitScript((p) => { try { sessionStorage.setItem('crm-mock-precos-teste', JSON.stringify(p)); } catch { /* */ } }, PRECOS);
  await page.goto('./');
  await page.getByRole('button', { name: quem, exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  if (rota !== '#/') await page.goto(`./${rota}`);
}

test('cobrar no WhatsApp registra a cobrança e tira o orçamento da lista de hoje', async ({ page }) => {
  await entrar(page, 'Atendimento', '#/vendas');
  const lista = page.locator('[data-testid^="cobrar-"]');
  await expect(lista.first()).toBeVisible();
  const antes = await lista.count();
  const linha = lista.first();
  const id = await linha.getAttribute('data-testid');
  await linha.getByRole('button', { name: 'Cobrar no WhatsApp' }).click();
  await expect(page.getByLabel('Mensagem')).toHaveValue(/orçamento nº \d+/);
  await page.getByRole('button', { name: 'Registrar e abrir WhatsApp' }).click();
  await expect(page.getByRole('link', { name: 'Abrir conversa no WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/55\d{10,11}\?text=/);
  await page.getByRole('button', { name: 'Concluir' }).click();
  await expect(page.getByText(/Cobrança \d de 3 registrada/)).toBeVisible();
  await expect(page.locator(`[data-testid="${id}"]`)).toHaveCount(0);
  await expect(lista).toHaveCount(antes - 1);
});

test('orçamento perdido pede o motivo e entra no gráfico', async ({ page, isMobile }) => {
  await entrar(page, 'Atendimento', '#/vendas');
  const linha = page.locator('[data-testid^="cobrar-"]').first();
  const n = (await linha.getAttribute('data-testid'))!.replace('cobrar-', '');
  await linha.getByRole('button', { name: 'Perdido' }).click();
  const marcar = page.getByRole('button', { name: 'Marcar como perdido' });
  await expect(marcar).toBeDisabled();
  await page.getByRole('button', { name: 'Outro', exact: true }).click();
  await expect(marcar).toBeDisabled(); // "Outro" precisa de detalhe
  await page.getByRole('button', { name: 'Prazo', exact: true }).click();
  await page.getByLabel(/Detalhe/).fill('Precisava para amanhã');
  await marcar.click();
  await expect(page.getByText(`Orçamento #${n} marcado como perdido (Prazo).`)).toBeVisible();
  if (isMobile) await page.getByRole('tab', { name: /Perdido/ }).click();
  const col = page.getByRole('region', { name: 'Perdido' });
  await expect(col.getByText(`#${n} ·`, { exact: false })).toBeVisible();
  await expect(col.getByText('Precisava para amanhã')).toBeVisible();
  // O pedido foi para Cancelado com o motivo no histórico.
  await page.goto('./#/pedidos');
  await expect(page.getByRole('button', { name: new RegExp(`^Abrir pedido ${n} de`) })).toHaveCount(0);
});

test('aprovar mostra a regra de pagamento e manda o pedido para Arte', async ({ page, isMobile }) => {
  await entrar(page, 'Atendimento', '#/vendas');
  if (isMobile) await page.getByRole('tab', { name: /Aguardando/ }).click();
  const botao = page.getByRole('button', { name: /^Aprovar orçamento \d+$/ }).first();
  const n = (await botao.getAttribute('aria-label'))!.match(/\d+/)![0];
  await botao.click();
  const regra = page.getByTestId('regra-pagamento');
  await expect(regra).toContainText(/50% na encomenda e 50% na retirada|Valor total adiantado/);
  await page.getByRole('button', { name: 'Aprovar e mandar para Arte' }).click();
  await expect(page.getByText(new RegExp(`Pedido #${n} aprovado e foi para Arte\\. Cobre`))).toBeVisible();
  if (isMobile) await page.getByRole('tab', { name: /Aprovado/ }).click();
  await expect(page.getByRole('region', { name: 'Aprovado' }).getByText(`#${n} ·`, { exact: false })).toBeVisible();
});

test('pedido abaixo de R$ 150: orçamento só aceita pagamento todo adiantado', async ({ page, isMobile }) => {
  await entrar(page, 'Atendimento', '#/pedidos');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.getByLabel('Cliente').fill('thiago nogueira');
  await page.getByRole('option', { name: 'Thiago Nogueira Lima' }).click();
  await page.locator('#ped-prod-0').selectOption({ label: 'Impressão colorida A4 sulfite 75g' });
  await page.getByLabel('Qtd.').fill('10');
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  const aviso = page.getByText(/Pedido #\d+ criado como Orçamento\./);
  await expect(aviso).toBeVisible();
  const n = (await aviso.textContent())!.match(/#(\d+)/)![1]!;
  if (isMobile) await page.getByRole('tab', { name: /Orçamento/ }).click();
  await page.getByRole('button', { name: new RegExp(`^Abrir pedido ${n} de`) }).click();
  await page.getByRole('button', { name: 'Orçamento', exact: true }).click();
  await expect(page.getByTestId('regra-100')).toBeVisible();
  await expect(page.locator('#orc-cond')).toHaveValue('100');
  await expect(page.locator('#orc-cond option[value="50"]')).toBeDisabled();
});

test('sem sinal pago o pedido não entra em Produção; o gerente pode liberar com motivo', async ({ page, isMobile }) => {
  await entrar(page, 'Administrador', '#/pedidos');
  if (isMobile) await page.getByRole('tab', { name: /Aprovação/ }).click();
  const col = page.getByRole('region', { name: 'Aprovação' });
  const cards = col.getByRole('button', { name: /^Abrir pedido \d+ de/ });
  await expect(cards.first()).toBeVisible();
  // Acha um pedido em Aprovação que ainda não pagou o sinal.
  let achou = false;
  for (let i = 0; i < await cards.count() && !achou; i++) {
    await cards.nth(i).click();
    const sinal = page.getByTestId('sinal-pedido');
    await expect(sinal).toBeVisible();
    if (/Falta receber/.test((await sinal.textContent()) ?? '')) { achou = true; break; }
    await page.getByRole('button', { name: 'Fechar' }).first().click();
  }
  expect(achou, 'algum pedido em Aprovação sem sinal').toBe(true);
  await page.getByRole('button', { name: 'Avançar para Produção' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Falta receber o sinal' })).toBeVisible();
  await page.getByLabel('Liberar a produção sem o sinal').fill('Cliente antigo, paga na retirada');
  await page.getByRole('button', { name: 'Liberar e mandar para Produção' }).click();
  await expect(page.getByText(/foi para Produção\./).first()).toBeVisible();
  await expect(page.getByText('Liberado sem sinal: Cliente antigo, paga na retirada', { exact: false })).toBeVisible();
});

test('produção não vê Vendas; sistema novo mostra o funil vazio', async ({ page, isMobile }) => {
  await entrar(page, 'Produção');
  if (isMobile) await page.getByRole('button', { name: 'Abrir menu' }).click();
  await expect(page.getByRole('link', { name: 'Pedidos' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Vendas' })).toHaveCount(0);

  await page.context().clearCookies();
  const p2 = await page.context().newPage();
  await entrar(p2, 'Atendimento', '#/vendas', 'sem-dados');
  await expect(p2.getByText('Ninguém para cobrar hoje.')).toBeVisible();
  await expect(p2.getByText('Nenhum orçamento perdido nos últimos 30 dias.')).toBeVisible();
});
