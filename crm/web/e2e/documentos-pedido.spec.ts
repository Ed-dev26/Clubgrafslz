import { expect, test as base, type Page } from '@playwright/test';

// Leva 1 dos relatórios: ordem de serviço, pedido confirmado, comprovante de entrega e resposta LGPD.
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

async function entrar(page: Page, quem: string, aba = '#/pedidos') {
  await page.addInitScript(() => { try { sessionStorage.setItem('crm-mock-precos-teste', JSON.stringify({ 'Banner em Lona com acabamento': [5990, 2400, 2, 'Lona fosca 440g com ilhós'] })); } catch { /* */ } });
  await page.goto('./');
  await page.getByRole('button', { name: quem, exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await page.goto('./' + aba);
}

/** Cria um pedido de 2 banners e leva até a etapa pedida. Devolve o número. */
async function pedidoAte(page: Page, isMobile: boolean, ultima: string) {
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
    if (st === ultima) break;
  }
  return n;
}
async function reabrir(page: Page, isMobile: boolean, n: string, etapa: string) {
  await page.goto('./#/pedidos');
  if (isMobile) await page.getByRole('tab', { name: new RegExp(etapa) }).click();
  await page.getByRole('button', { name: new RegExp(`^Abrir pedido ${n} de`) }).click();
}
const folha = (page: Page) => page.frameLocator('.quote-preview iframe');

test('ordem de serviço: ficha sem valores, especificação vem do produto e pode ser ajustada', async ({ page, isMobile }) => {
  await entrar(page, 'Administrador');
  const n = await pedidoAte(page, isMobile, 'Produção');
  await page.getByRole('button', { name: 'Documentos' }).click();
  const dlg = page.getByRole('dialog', { name: `Documentos do pedido #${n}` });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText('Especificações vieram da descrição padrão')).toBeVisible();
  const spec = dlg.getByLabel('2× Banner em Lona com acabamento');
  await expect(spec).toHaveValue('Lona fosca 440g com ilhós');
  await spec.fill('1,00 × 0,80 m, lona fosca 440 g, ilhós nos 4 cantos');
  await dlg.getByLabel('Observações para a produção').fill('Cor azul royal, conferir o telefone');
  await expect(folha(page).locator('[data-d="itens"]')).toContainText('1,00 × 0,80 m');
  await expect(folha(page).locator('body')).not.toContainText('R$');
  await dlg.getByRole('button', { name: 'Imprimir / PDF' }).click();
  await expect(dlg.getByText('Salve a ficha antes de imprimir')).toBeVisible();
  await dlg.getByRole('button', { name: 'Salvar ficha' }).click();
  await expect(dlg.getByText('Ficha salva.')).toBeVisible();
  await expect(folha(page).locator('[data-d="obs"]')).toHaveText('Cor azul royal, conferir o telefone');
});

test('pedido confirmado: vai por WhatsApp com link e o cliente confere o que vai ser produzido', async ({ page, isMobile }) => {
  await entrar(page, 'Administrador');
  const n = await pedidoAte(page, isMobile, 'Aprovação');
  await page.getByRole('button', { name: 'Documentos' }).click();
  const dlg = page.getByRole('dialog', { name: `Documentos do pedido #${n}` });
  await expect(dlg.getByRole('tab', { name: 'Pedido confirmado' })).toHaveAttribute('aria-selected', 'true');
  await expect(folha(page).locator('[data-d="falta"]')).toContainText('119,80');
  await dlg.getByRole('button', { name: 'Enviar por WhatsApp' }).click();
  await expect(dlg.getByText('Link criado.')).toBeVisible();
  await expect(dlg.locator('.quote-msg')).toContainText(`pedido nº ${n}`);
  const link = await dlg.getByRole('link', { name: 'Ver como o cliente vê' }).getAttribute('href');
  await page.goto(link!);
  await expect(page.getByText(`Seu pedido nº ${n} está confirmado`)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Está tudo certo' })).toHaveAttribute('href', /wa\.me/);
  await expect(page.getByText('Lona fosca 440g com ilhós')).toBeVisible();
});

test('comprovante de entrega: outra pessoa retira, CPF fica mascarado e o pedido vai para Entregue', async ({ page, isMobile }) => {
  await entrar(page, 'Administrador');
  const n = await pedidoAte(page, isMobile, 'Pronto');
  await trocarUsuario(page, 'Atendimento');
  await reabrir(page, isMobile, n, 'Pronto');
  await page.getByRole('button', { name: 'Documentos' }).click();
  const dlg = page.getByRole('dialog', { name: `Documentos do pedido #${n}` });
  await expect(dlg.getByRole('tab', { name: 'Comprovante de entrega' })).toHaveAttribute('aria-selected', 'true');
  await dlg.getByRole('button', { name: 'Outra pessoa' }).click();
  await dlg.getByLabel('Nome de quem retira').fill('Maria Souza');
  await dlg.getByLabel('CPF (opcional)').fill('52998224725');
  await expect(folha(page).locator('[data-d="declaracao"]')).toContainText('***.982.247-**');
  await dlg.getByRole('button', { name: /Registrar entrega/ }).click();
  await expect(dlg.getByText('Entrega registrada e o pedido foi para Entregue.')).toBeVisible();
  await expect(folha(page).locator('[data-d="declaracao"]')).toContainText('Maria Souza');
  await expect(folha(page).locator('body')).not.toContainText('52998224725');
  await expect(folha(page).locator('[data-d="pagamento"]')).toContainText('FALTA PAGAR');
  await dlg.getByRole('button', { name: 'Fechar' }).first().click();
  await expect(page.getByRole('dialog', { name: `Pedido #${n}` }).locator('.stage-pill')).toHaveText('Entregue');
});

test('Produção vê a ordem de serviço sem valores e não altera nem envia nada', async ({ page }) => {
  await entrar(page, 'Produção');
  await page.getByRole('button', { name: /^Abrir pedido \d+ de/ }).first().click();
  await page.getByRole('button', { name: 'Documentos' }).click();
  const dlg = page.getByRole('dialog', { name: /Documentos do pedido/ });
  await dlg.getByRole('tab', { name: 'Ordem de serviço' }).click();
  await expect(dlg.getByRole('tab', { name: 'Pedido confirmado' })).toHaveCount(0);
  await expect(dlg.getByRole('button', { name: 'Salvar ficha' })).toHaveCount(0);
  await expect(dlg.locator('textarea').first()).toHaveAttribute('readonly', '');
  await expect(folha(page).locator('body')).not.toContainText('R$');
});

test('resposta LGPD: junta cadastro, pedidos e direitos num PDF para entregar em mãos', async ({ page }) => {
  await entrar(page, 'Administrador', '#/clientes');
  await page.getByLabel('Buscar cliente').fill('Thiago Nogueira Lima');
  await page.getByRole('button', { name: 'Thiago Nogueira Lima' }).click();
  await page.getByRole('button', { name: 'Dados do cliente (PDF)' }).click();
  const dlg = page.getByRole('dialog', { name: /Dados do cliente \(LGPD\)/ });
  await expect(dlg.getByText('entregue em mãos')).toBeVisible();
  await expect(folha(page).locator('[data-d="cadastro"]')).toContainText('Thiago Nogueira Lima');
  await expect(folha(page).locator('[data-d="cadastro"]')).toContainText(/\d{3}\.\d{3}\.\d{3}-\d{2}/);
  await expect(folha(page).locator('body')).toContainText('Com quem compartilhamos');
  await dlg.getByLabel('Por onde pediu').selectOption('WHATSAPP');
  await expect(folha(page).locator('[data-d="declaracao"]')).toContainText('WhatsApp');
});
