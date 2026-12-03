import { expect, test as base, type Page } from '@playwright/test';

// Recibo de pagamento: sai do pedido entregue, com os pagamentos do Financeiro, no visual da ClubGraf.
const test = base.extend<{ semErrosJs: void }>({
  semErrosJs: [async ({ page }, use) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await use();
    expect(erros, 'erros de JavaScript na tela').toEqual([]);
  }, { auto: true }],
});
test.use({ timezoneId: 'America/Fortaleza', locale: 'pt-BR' });

/** Pedido novo não tem sinal pago: o gerente libera a Produção com motivo (trava do Pacote Vendas). */
async function liberarSeTravado(page: Page, n: string) {
  const liberar = page.getByLabel('Liberar a produção sem o sinal');
  await expect(page.getByRole('dialog', { name: `Pedido #${n}` }).locator('.stage-pill', { hasText: 'Produção' }).or(liberar)).toBeVisible();
  if (await liberar.isVisible()) {
    await liberar.fill('Teste: libera sem sinal');
    await page.getByRole('button', { name: 'Liberar e mandar para Produção' }).click();
  }
}
/** Só o gerente libera sem sinal: prepara o pedido como Administrador e volta como a pessoa do teste. */
async function trocarUsuario(page: Page, quem: string) {
  await page.evaluate(() => { try { const s = JSON.parse(sessionStorage.getItem('crm-mock-estado') ?? '{}'); s.userId = null; sessionStorage.setItem('crm-mock-estado', JSON.stringify(s)); } catch { /* */ } });
  await page.goto('./');
  await page.getByRole('button', { name: quem, exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
}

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

/** Cria um pedido de 2 banners (R$ 119,80) e leva até Entregue. Devolve o número. */
async function pedidoEntregue(page: Page, isMobile: boolean) {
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
  for (const st of ['Arte', 'Aprovação', 'Produção', 'Pronto']) {
    await page.getByRole('button', { name: `Avançar para ${st}` }).click();
    if (st === 'Produção') await liberarSeTravado(page, n);
    await expect(page.getByRole('dialog', { name: `Pedido #${n}` }).locator('.stage-pill')).toHaveText(st);
  }
  // Antes de finalizar, não tem recibo.
  await expect(page.getByRole('button', { name: 'Recibo', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Avançar para Entregue' }).click();
  await expect(page.getByRole('dialog', { name: `Pedido #${n}` }).locator('.stage-pill')).toHaveText('Entregue');
  return n;
}
const folha = (page: Page) => page.frameLocator('.quote-preview iframe');
async function reabrir(page: Page, isMobile: boolean, n: string, etapa: string) {
  await page.goto('./#/pedidos');
  if (isMobile) await page.getByRole('tab', { name: new RegExp(etapa) }).click();
  await page.getByRole('button', { name: new RegExp(`^Abrir pedido ${n} de`) }).click();
}
async function abrirRecibo(page: Page, n: string) {
  await page.getByRole('button', { name: 'Recibo', exact: true }).click();
  await expect(page.getByRole('dialog', { name: `Recibo do pedido #${n}` })).toBeVisible();
}

test('pedido entregue sem pagamento: o administrador dá baixa e o recibo sai quitado', async ({ page, isMobile }) => {
  await entrar(page, 'Administrador');
  const n = await pedidoEntregue(page, isMobile);
  await abrirRecibo(page, n);
  await expect(page.getByText('Nenhum pagamento lançado')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar por WhatsApp' })).toHaveCount(0);
  await page.getByLabel('Recebeu agora? Forma:').selectOption('DINHEIRO');
  await page.getByRole('button', { name: 'Registrar R$ 119,80' }).click();
  await expect(page.getByText('Pagamento de R$ 119,80 registrado no Financeiro (Dinheiro).')).toBeVisible();
  await expect(page.getByTestId('rec-pago')).toHaveText('R$ 119,80');
  await expect(folha(page).locator('[data-r=numero]')).toHaveText(/^\d{4}$/);
  await expect(folha(page).locator('[data-r=declaracao]')).toContainText('Recebemos de Thiago Nogueira Lima, CPF ***.982.247-**');
  await expect(folha(page).locator('[data-r=declaracao]')).toContainText('(cento e dezenove reais e oitenta centavos)');
  await expect(folha(page).locator('[data-r=declaracao]')).toContainText(`pagamento total do pedido nº ${n}`);
  await expect(folha(page).locator('[data-r=situacao]')).toHaveText('PEDIDO QUITADO');
  await expect(folha(page).locator('[data-r=pagamentos] tbody tr')).toHaveCount(1);
  await expect(folha(page).locator('[data-r=pagamentos]')).toContainText('Dinheiro');
  await expect(folha(page).getByText('52998224725')).toHaveCount(0);
  // O pagamento aparece no Financeiro, com o pedido.
  await page.goto('./#/financeiro');
  await page.getByLabel('Buscar lançamento').fill(`#${n}`);
  await expect(page.locator('.fin-table')).toContainText(`Pedido #${n}`);
});

test('pagamento parcial: recibo parcial e, depois da baixa, recibo novo que substitui o anterior', async ({ page, isMobile }) => {
  await entrar(page, 'Administrador');
  const n = await pedidoEntregue(page, isMobile);
  await page.goto('./#/financeiro');
  await page.getByRole('button', { name: 'Novo lançamento' }).click();
  await page.getByLabel('Pedido (opcional)').fill(n);
  await page.locator('.pick-list button').first().click();
  await page.getByLabel('Valor (R$)').fill('50,00');
  await page.getByLabel('Já foi recebido').check();
  await page.getByRole('button', { name: 'Salvar lançamento' }).click();
  await expect(page.getByRole('status').first()).toBeVisible();
  await page.goto('./#/pedidos');
  if (isMobile) await page.getByRole('tab', { name: /Entregue/ }).click();
  await page.getByRole('button', { name: new RegExp(`^Abrir pedido ${n} de`) }).click();
  await abrirRecibo(page, n);
  await expect(page.getByText('Falta receber R$ 69,80 deste pedido.')).toBeVisible();
  await expect(folha(page).locator('[data-r=situacao]')).toHaveText('PAGAMENTO PARCIAL');
  await expect(folha(page).locator('[data-r=declaracao]')).toContainText('(cinquenta reais)');
  const primeiro = await folha(page).locator('[data-r=numero]').innerText();
  await page.getByRole('button', { name: 'Registrar R$ 69,80' }).click();
  await expect(folha(page).locator('[data-r=situacao]')).toHaveText('PEDIDO QUITADO');
  await expect(folha(page).locator('[data-r=numero]')).not.toHaveText(primeiro);
  await expect(folha(page).getByText(`Este recibo substitui o recibo nº ${primeiro}.`)).toBeVisible();
  await expect(folha(page).locator('[data-r=pagamentos] tbody tr')).toHaveCount(2);
  await expect(page.getByText(`substituído pelo nº`)).toBeVisible();
});

test('reabrir o recibo não gasta número novo', async ({ page, isMobile }) => {
  await entrar(page, 'Administrador');
  const n = await pedidoEntregue(page, isMobile);
  await abrirRecibo(page, n);
  await page.getByRole('button', { name: 'Registrar R$ 119,80' }).click();
  const no = await folha(page).locator('[data-r=numero]').innerText();
  await page.getByRole('dialog', { name: `Recibo do pedido #${n}` }).getByRole('button', { name: 'Fechar' }).click();
  await abrirRecibo(page, n);
  await expect(folha(page).locator('[data-r=numero]')).toHaveText(no);
  await expect(page.locator('.quote-sends li')).toHaveCount(1);
});

test('envio por WhatsApp e página do cliente com o PDF', async ({ page, isMobile }) => {
  await entrar(page, 'Administrador');
  const n = await pedidoEntregue(page, isMobile);
  await abrirRecibo(page, n);
  await page.getByRole('button', { name: 'Registrar R$ 119,80' }).click();
  await page.getByRole('button', { name: 'Enviar por WhatsApp' }).click();
  await expect(page.locator('.quote-msg')).toContainText(`recibo nº`);
  await expect(page.locator('.quote-msg')).toContainText(`pedido nº ${n}: recebemos R$ 119,80 (pedido quitado)`);
  const wa = await page.getByRole('link', { name: 'Abrir WhatsApp com a mensagem' }).getAttribute('href');
  expect(wa).toMatch(/^https:\/\/wa\.me\/55\d+\?text=/);
  const link = (await page.getByRole('link', { name: 'Ver como o cliente vê' }).getAttribute('href'))!;
  expect(link).toMatch(/#\/r\/[\w-]{20,}$/);
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'Olá, Thiago!' })).toBeVisible();
  await expect(page.getByTestId('cr-pago')).toHaveText('R$ 119,80');
  await expect(page.getByText('Pedido quitado. Obrigado!')).toBeVisible();
  await page.getByRole('button', { name: 'Ver recibo completo (PDF)' }).click();
  await expect(page.frameLocator('#cr-frame').locator('[data-r=situacao]')).toHaveText('PEDIDO QUITADO');
  await page.goto(link.replace(/#\/r\/.*/, '#/r/link-que-nao-existe-123'));
  await expect(page.getByRole('heading', { name: 'Recibo não encontrado' })).toBeVisible();
});

test('Atendimento vê o recibo, mas quem dá baixa é o Financeiro', async ({ page, isMobile }) => {
  await entrar(page, 'Administrador');
  const n = await pedidoEntregue(page, isMobile);
  await trocarUsuario(page, 'Atendimento');
  await reabrir(page, isMobile, n, 'Entregue');
  await abrirRecibo(page, n);
  await expect(page.getByText('Peça ao Financeiro para dar baixa.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Registrar R\$/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Enviar por WhatsApp' })).toHaveCount(0);
});

test('Financeiro abre o recibo de um pedido já pago; Produção não vê o botão', async ({ page, isMobile }) => {
  await entrar(page, 'Financeiro');
  if (isMobile) await page.getByRole('tab', { name: /Entregue/ }).click();
  await page.locator('section[aria-label="Entregue"] .kcard-open').first().click();
  await abrirRecibo(page, (await page.locator('.modal h2, [role=dialog] h2').first().innerText()).replace(/\D/g, ''));
  // Pedido de exemplo já tem pagamentos no Financeiro: o recibo sai direto.
  await expect(folha(page).locator('[data-r=numero]')).toHaveText(/^\d{4}$/);
  await expect(folha(page).locator('[data-r=pagamentos] tbody tr').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar por WhatsApp' })).toBeVisible();
  await page.goto('./');
  await page.evaluate(() => sessionStorage.clear());
  await page.goto('./');
  await page.getByRole('button', { name: 'Produção', exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await page.goto('./#/pedidos');
  if (isMobile) await page.getByRole('tab', { name: /Entregue/ }).click();
  await page.locator('section[aria-label="Entregue"] .kcard-open').first().click();
  await expect(page.locator('.stage-pill')).toHaveText('Entregue');
  await expect(page.getByRole('button', { name: 'Recibo', exact: true })).toHaveCount(0);
});
