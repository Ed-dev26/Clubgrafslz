import { expect, test as base, type Page } from '@playwright/test';

// Gerador de orçamento: prévia no modelo da ClubGraf, envio por link e página do cliente.
const test = base.extend<{ semErrosJs: void }>({
  semErrosJs: [async ({ page }, use) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await use();
    expect(erros, 'erros de JavaScript na tela').toEqual([]);
  }, { auto: true }],
});

async function entrar(page: Page, quem: string, cenario = 'normal') {
  await page.addInitScript((c) => { try { localStorage.setItem('crm-mock-cenario', c); } catch { /* */ } }, cenario);
  await page.addInitScript(() => { try { sessionStorage.setItem('crm-mock-precos-teste', JSON.stringify({ 'Banner em Lona com acabamento': [5990, 2400, 2, 'Lona fosca 440g com ilhós'] })); } catch { /* */ } });
  await page.goto('./');
  await page.getByRole('button', { name: quem, exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await page.goto('./#/pedidos');
  await expect(page.getByRole('heading', { name: 'Pedidos' })).toBeVisible();
}

/** Cria um pedido (2 banners = R$ 119,80) e abre o orçamento dele. */
async function abrirOrcamento(page: Page, isMobile: boolean, cliente?: { novo: string }) {
  await page.getByRole('button', { name: 'Novo pedido' }).click();
  if (cliente) {
    await page.getByLabel('Cliente').fill(cliente.novo);
    await page.getByRole('button', { name: 'Cadastrar cliente novo' }).click();
    await page.getByLabel('WhatsApp').fill('98988887777');
    await page.getByRole('button', { name: 'Salvar e usar no pedido' }).click();
    await expect(page.locator('.chosen')).toContainText(cliente.novo);
  } else {
    await page.getByLabel('Cliente').fill('thiago nogueira');
    await page.getByRole('option', { name: 'Thiago Nogueira Lima' }).click();
  }
  await page.locator('#ped-prod-0').selectOption({ label: 'Banner em Lona com acabamento' });
  await page.locator('#ped-larg-0').fill('1'); await page.locator('#ped-alt-0').fill('1'); // lona é vendida por m²
  await page.getByLabel('Qtd.').fill('2');
  await page.getByRole('button', { name: 'Criar pedido' }).click();
  const aviso = page.getByText(/Pedido #\d+ criado como Orçamento\./);
  await expect(aviso).toBeVisible();
  const n = (await aviso.textContent())!.match(/#(\d+)/)![1];
  if (isMobile) await page.getByRole('tab', { name: /Orçamento/ }).click();
  await page.getByRole('button', { name: new RegExp(`^Abrir pedido ${n} de`) }).click();
  await page.getByRole('button', { name: 'Orçamento', exact: true }).click();
  await expect(page.getByRole('dialog', { name: `Orçamento do pedido #${n}` })).toBeVisible();
  return n;
}
const folha = (page: Page) => page.frameLocator('.quote-preview iframe');

test('prévia no modelo da ClubGraf com os dados do pedido e CPF mascarado', async ({ page, isMobile }) => {
  await entrar(page, 'Atendimento');
  const n = await abrirOrcamento(page, isMobile);
  await expect(folha(page).locator('[data-q=numero]')).toHaveText(n);
  await expect(folha(page).getByText('Thiago Nogueira Lima')).toBeVisible();
  await expect(folha(page).getByText('***.982.247-**')).toBeVisible();
  await expect(folha(page).getByText('52998224725')).toHaveCount(0);
  await expect(folha(page).getByText('Banner em Lona com acabamento')).toBeVisible();
  await expect(folha(page).locator('[data-q=total]')).toHaveText('R$ 119,80');
  await expect(page.getByTestId('orc-total')).toHaveText('R$ 119,80');
});

test('entrega, validade e prazo mudam a prévia na hora', async ({ page, isMobile }) => {
  await entrar(page, 'Atendimento');
  await abrirOrcamento(page, isMobile);
  await page.getByLabel('Entrega (R$)').fill('15,00');
  await expect(page.getByTestId('orc-total')).toHaveText('R$ 134,80');
  await expect(folha(page).locator('[data-q=total]')).toHaveText('R$ 134,80');
  await page.getByLabel('Prazo de entrega').fill('3 dias úteis');
  await expect(folha(page).locator('[data-q=prazo]')).toHaveText('3 dias úteis');
  await page.getByLabel('Validade').selectOption('15');
  const valida = new Date(Date.now() + 15 * 86400000).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });
  await expect(folha(page).locator('[data-q=validade]')).toHaveText(valida);
});

test('envia por WhatsApp, o cliente abre o link e o CRM mostra que ele abriu', async ({ page, context, isMobile }) => {
  await entrar(page, 'Atendimento');
  await abrirOrcamento(page, isMobile);
  await page.getByRole('button', { name: 'Enviar por WhatsApp' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Link criado' })).toBeVisible();
  await expect(page.locator('.quote-msg')).toContainText('Olá, Thiago!');
  await expect(page.getByRole('link', { name: 'Abrir WhatsApp com a mensagem' })).toHaveAttribute('href', /^https:\/\/wa\.me\/5598981572897\?text=/);
  await expect(page.locator('.quote-sends')).toContainText('Enviado · ainda não abriu');
  const link = await page.getByRole('link', { name: 'Ver como o cliente vê' }).getAttribute('href');

  const cliente = await context.newPage();
  await cliente.goto(link!);
  await expect(cliente.getByRole('heading', { name: 'Olá, Thiago!' })).toBeVisible();
  await expect(cliente.getByTestId('cq-total')).toHaveText('R$ 119,80');
  await expect(cliente.getByRole('link', { name: 'Aprovar pelo WhatsApp' })).toHaveAttribute('href', /wa\.me\/5598981572897/);
  await cliente.getByRole('button', { name: /Ver orçamento completo/ }).click();
  await expect(cliente.frameLocator('#cq-frame').getByText('Thiago Nogueira Lima')).toBeVisible();
  await cliente.close();

  await page.getByRole('dialog', { name: /Orçamento do pedido/ }).getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('button', { name: 'Orçamento', exact: true }).click();
  await expect(page.locator('.quote-sends')).toContainText('Cliente abriu em');
});

test('mudar o orçamento depois de enviado gera a versão 2 com link novo', async ({ page, isMobile }) => {
  await entrar(page, 'Atendimento');
  await abrirOrcamento(page, isMobile);
  await page.getByRole('button', { name: 'Enviar por e-mail' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'E-mail enviado para thiago.nogueira@gmail.com' })).toBeVisible();
  const link1 = await page.getByRole('link', { name: 'Ver como o cliente vê' }).getAttribute('href');
  // Reenviar sem mudar nada usa o mesmo link.
  await page.getByRole('button', { name: 'Enviar por WhatsApp' }).click();
  await expect(page.getByRole('link', { name: 'Ver como o cliente vê' })).toHaveAttribute('href', link1!);
  await page.getByLabel('Entrega (R$)').fill('10');
  await expect(page.getByRole('status').filter({ hasText: 'O próximo envio vira a versão 2' })).toBeVisible();
  await page.getByRole('button', { name: 'Enviar por WhatsApp' }).click();
  await expect(page.locator('.quote-msg')).toContainText('(versão 2)');
  await expect(page.getByRole('link', { name: 'Ver como o cliente vê' })).not.toHaveAttribute('href', link1!);
  await expect(page.locator('.quote-sends li').first()).toContainText('versão 2');
});

test('cliente sem e-mail: botão de e-mail desligado com explicação', async ({ page, isMobile }) => {
  await entrar(page, 'Atendimento');
  await abrirOrcamento(page, isMobile, { novo: 'Gráfica Teste Sem Email' });
  await expect(page.getByRole('button', { name: 'Enviar por e-mail' })).toBeDisabled();
  await expect(page.getByText('Cliente sem e-mail no cadastro.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar por WhatsApp' })).toBeEnabled();
});

test('internet caiu: dá para ver e imprimir, e o envio fica na fila', async ({ page, isMobile }) => {
  await entrar(page, 'Atendimento', 'sem-internet');
  await abrirOrcamento(page, isMobile);
  await expect(page.getByText('Internet fora do ar.')).toBeVisible();
  await page.getByRole('button', { name: 'Enviar por WhatsApp' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'O envio ficou na fila' })).toBeVisible();
  await expect(page.locator('.quote-sends')).toContainText('Na fila (sai sozinho)');
  await expect(page.getByRole('link', { name: 'Abrir WhatsApp com a mensagem' })).toHaveCount(0);
});

test('Produção não vê o botão de orçamento', async ({ page }) => {
  await entrar(page, 'Produção');
  await page.locator('.kcard-open').first().click();
  await expect(page.getByRole('dialog', { name: /Pedido #/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Orçamento', exact: true })).toHaveCount(0);
});

test('link vencido e link errado mostram aviso para o cliente', async ({ page, isMobile }) => {
  await entrar(page, 'Atendimento');
  await abrirOrcamento(page, isMobile);
  await page.goto('./#/o/exemplo-vencido');
  await expect(page.getByRole('heading', { name: 'Este link venceu' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Pedir um orçamento atualizado' })).toBeVisible();
  await page.goto('./#/o/codigo-que-nao-existe');
  await expect(page.getByRole('heading', { name: 'Orçamento não encontrado' })).toBeVisible();
});

test('no celular a prévia cabe na tela sem rolar para o lado', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'só no celular');
  await entrar(page, 'Atendimento');
  await abrirOrcamento(page, isMobile);
  await expect(folha(page).locator('[data-q=total]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const caixa = await page.locator('.quote-preview').boundingBox();
  expect(caixa!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});
