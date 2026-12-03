import { expect, test as base, type Page } from '@playwright/test';

// Pacote "Cliente volta": origem do cliente, repetir pedido e lembrete de recompra.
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
async function entrar(page: Page, quem: string, rota = '#/', cenario = 'normal', precos: Record<string, unknown[]> = PRECOS) {
  await page.addInitScript((c) => { try { localStorage.setItem('crm-mock-cenario', c); } catch { /* */ } }, cenario);
  await page.addInitScript((p) => { try { sessionStorage.setItem('crm-mock-precos-teste', JSON.stringify(p)); } catch { /* */ } }, precos);
  await page.goto('./');
  await page.getByRole('button', { name: quem, exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  if (rota !== '#/') await page.goto(`./${rota}`);
}

/** Cria pedido de 2 banners para o Thiago e abre o pedido. */
async function criarPedido(page: Page, isMobile: boolean) {
  await page.goto('./#/pedidos');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.getByLabel('Cliente').fill('thiago nogueira');
  await page.getByRole('option', { name: 'Thiago Nogueira Lima' }).click();
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona com acabamento' });
  await page.locator('#ped-larg-0').fill('1'); await page.locator('#ped-alt-0').fill('1'); // lona é vendida por m²
  await page.getByLabel('Qtd.').fill('2');
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  const aviso = page.getByText(/Pedido #\d+ criado como Orçamento\./);
  await expect(aviso).toBeVisible();
  const n = (await aviso.textContent())!.match(/#(\d+)/)![1]!;
  if (isMobile) await page.getByRole('tab', { name: /Orçamento/ }).click();
  await page.getByRole('button', { name: new RegExp(`^Abrir pedido ${n} de`) }).click();
  return n;
}

test('origem do cliente no cadastro, no detalhe e no painel', async ({ page }) => {
  await entrar(page, 'Atendimento', '#/clientes');
  await page.getByRole('button', { name: 'Novo cliente' }).click();
  await page.getByLabel('Nome completo').fill('Zuleide Origem Teste');
  await page.getByLabel('WhatsApp', { exact: true }).fill('98988776655');
  await page.getByLabel('Como conheceu a ClubGraf?').selectOption('App ClubGraf');
  await page.getByRole('button', { name: 'Salvar cliente' }).click();
  await page.getByLabel('Buscar cliente').fill('zuleide');
  await page.getByRole('button', { name: 'Zuleide Origem Teste' }).click();
  await expect(page.getByRole('dialog').getByText('App ClubGraf')).toBeVisible();
  await page.goto('./#/');
  const card = page.locator('.card', { has: page.getByRole('heading', { name: /De onde vêm os clientes/ }) });
  await expect(card.locator('.origin-row', { hasText: 'App ClubGraf' }).locator('.val').first()).toHaveText('4');
  // Atendimento vê quantos clientes, mas não vê valores.
  await expect(card.locator('.origin-money')).toHaveCount(0);
});

test('cadastro rápido no pedido também pergunta a origem', async ({ page }) => {
  await entrar(page, 'Atendimento', '#/pedidos');
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  await page.getByLabel('Cliente').fill('Cliente Rapido Origem');
  await page.getByRole('button', { name: 'Cadastrar cliente novo' }).click();
  await page.getByLabel('WhatsApp').fill('98988887777');
  await page.getByLabel('Como conheceu a ClubGraf?').selectOption('Instagram');
  await page.getByRole('button', { name: 'Salvar e usar no pedido' }).click();
  await expect(page.locator('.chosen')).toContainText('Cliente Rapido Origem');
  await page.goto('./#/clientes');
  await page.getByLabel('Buscar cliente').fill('rapido origem');
  await page.getByRole('button', { name: 'Cliente Rapido Origem' }).click();
  await expect(page.getByRole('dialog').getByText('Instagram')).toBeVisible();
});

test('repetir pedido pelo próprio pedido: mesmos itens, preço de hoje', async ({ page, isMobile }) => {
  await entrar(page, 'Atendimento');
  const n = await criarPedido(page, isMobile);
  await page.getByRole('button', { name: 'Repetir', exact: true }).click();
  const dlg = page.getByRole('dialog', { name: `Repetir pedido #${n}` });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText(`Mesmos itens e quantidades do pedido #${n}.`)).toBeVisible();
  await expect(dlg.locator('.chosen')).toContainText('Thiago Nogueira Lima');
  await expect(dlg.locator('#ped-prod-0 option:checked')).toHaveText('Banner em Lona com acabamento');
  await expect(dlg.getByLabel('Qtd.')).toHaveValue('2');
  await dlg.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(page.getByText(new RegExp(`Pedido #\\d+ criado como Orçamento, repetindo o pedido #${n}\\.`))).toBeVisible();
});

test('repetir pelo cadastro do cliente; produto que perdeu o preço fica de fora com aviso', async ({ page, isMobile }) => {
  await entrar(page, 'Administrador');
  const n = await criarPedido(page, isMobile);
  // Tira o preço do banner.
  await page.goto('./#/produtos');
  await page.locator('.products-table tbody tr', { hasText: 'Banner em Lona com acabamento' }).getByRole('button', { name: 'Editar Banner em Lona com acabamento', exact: true }).click();
  await page.getByLabel('Preço de venda (R$)').fill('');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.goto('./#/clientes');
  await page.getByLabel('Buscar cliente').fill('thiago nogueira');
  await page.getByRole('button', { name: 'Thiago Nogueira Lima' }).click();
  await expect(page.locator('.cust-order', { hasText: `#${n}` })).toContainText('2× Banner em Lona com acabamento');
  await page.getByRole('button', { name: `Repetir pedido ${n}` }).click();
  const dlg = page.getByRole('dialog', { name: `Repetir pedido #${n}` });
  await expect(dlg.getByText('Ficou de fora')).toBeVisible();
  await expect(dlg.getByText(/Banner em Lona com acabamento \(1,00 × 1,00 m\)\./)).toBeVisible();
  await expect(dlg.locator('#ped-prod-0')).toHaveValue('');
});

test('lembrete de recompra: oferecer pelo WhatsApp respeita a autorização (LGPD)', async ({ page }) => {
  await entrar(page, 'Atendimento');
  const card = page.locator('.rp-card');
  await expect(card.locator('.rp-row').first()).toBeVisible();
  const total = Number(await card.locator('.card-head .badge').innerText());
  expect(total).toBeGreaterThanOrEqual(5);
  await card.getByRole('button', { name: /Ver todos/ }).click();
  // Sem autorização: botão desligado.
  const semAut = card.locator('.rp-row', { hasText: 'Sem autorização de promoções' }).first();
  await expect(semAut.getByRole('button', { name: /^Oferecer pelo WhatsApp/ })).toBeDisabled();
  // Com autorização: abre a mensagem pronta e o lembrete sai por 15 dias.
  const ok = card.locator('.rp-row').filter({ hasNotText: 'Sem autorização' }).first();
  const nome = await ok.locator('.cell-main').innerText();
  await ok.getByRole('button', { name: /^Oferecer pelo WhatsApp/ }).click();
  await expect(card.getByText(`Mensagem pronta para ${nome}. O lembrete volta em 15 dias se ele não comprar.`)).toBeVisible();
  const wa = await card.getByRole('link', { name: 'Abrir WhatsApp com a mensagem' }).getAttribute('href');
  expect(wa).toMatch(/^https:\/\/wa\.me\/55\d+\?text=/);
  expect(decodeURIComponent(wa!)).toContain('responder SAIR');
  await expect(card.locator('.card-head .badge')).toHaveText(String(total - 1));
  // Não oferecer mais.
  const outro = card.locator('.rp-row').first();
  const nome2 = await outro.locator('.cell-main').innerText();
  await outro.getByRole('button', { name: `Não oferecer mais para ${nome2}` }).click();
  await expect(card.locator('.card-head .badge')).toHaveText(String(total - 2));
});

test('lembrete de recompra vira pedido com a quantidade da última compra', async ({ page }) => {
  await entrar(page, 'Atendimento');
  const row = page.locator('.rp-card .rp-row', { hasText: 'Impressão colorida A4 sulfite 75g' });
  await page.locator('.rp-card').getByRole('button', { name: /Ver todos/ }).click();
  await expect(row).toContainText('200×');
  await row.getByRole('button', { name: /^Criar pedido de recompra/ }).click();
  const dlg = page.getByRole('dialog', { name: 'Novo pedido (recompra)' });
  await expect(dlg.getByText(/Recompra: .* costuma levar Impressão colorida A4 sulfite 75g a cada 30 dias\./)).toBeVisible();
  await expect(dlg.getByLabel('Qtd.')).toHaveValue('200');
  await dlg.getByRole('button', { name: 'Criar pedido' }).click();
  await expect(page.getByText(/Pedido #\d+ criado como Orçamento\. Ele está em Pedidos\./)).toBeVisible();
});

test('quem vê: Financeiro vê valores por origem; Produção não vê os cartões', async ({ page }) => {
  await entrar(page, 'Financeiro');
  const card = page.locator('.card', { has: page.getByRole('heading', { name: /De onde vêm os clientes/ }) });
  await expect(card.locator('.origin-money').first()).toContainText('R$');
  await expect(page.locator('.rp-card')).toBeVisible();
  await expect(page.locator('.rp-card').getByRole('button', { name: /^Criar pedido/ })).toHaveCount(0);
  await page.evaluate(() => sessionStorage.clear());
  await entrar(page, 'Produção');
  await expect(page.locator('.rp-card')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /De onde vêm os clientes/ })).toHaveCount(0);
});

test('sem dados: os cartões explicam o que vai aparecer', async ({ page }) => {
  await entrar(page, 'Administrador', '#/', 'sem-dados');
  await expect(page.locator('.rp-card')).toContainText('a partir da 2ª compra do mesmo produto');
  await expect(page.getByText('Nenhum cliente cadastrado ainda.')).toBeVisible();
});
