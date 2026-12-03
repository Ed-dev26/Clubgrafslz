import { expect, test as base, type Page } from '@playwright/test';

// Fase 4: financeiro.
const test = base.extend<{ semErrosJs: void }>({
  semErrosJs: [async ({ page }, use) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await use();
    expect(erros, 'erros de JavaScript na tela').toEqual([]);
  }, { auto: true }],
});
test.use({ timezoneId: 'America/Fortaleza', locale: 'pt-BR' });

async function abrir(page: Page, quem = 'Financeiro', cenario = 'normal') {
  await page.addInitScript((c) => { try { localStorage.setItem('crm-mock-cenario', c); } catch { /* */ } }, cenario);
  await page.goto('./');
  await page.getByRole('button', { name: quem, exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await page.goto('./#/financeiro');
  await expect(page.getByRole('heading', { name: 'Financeiro' })).toBeVisible();
  await expect(page.locator('.fin-cards')).toBeVisible();
}

test('resumo do mês e troca de mês', async ({ page }) => {
  await abrir(page);
  const mes = await page.locator('.month-nav b').innerText();
  await expect(page.getByText('Recebido no mês')).toBeVisible();
  await page.getByRole('button', { name: 'Mês anterior' }).click();
  await expect(page.locator('.month-nav b')).not.toHaveText(mes);
  await expect(page.locator('.fin-cards .value.pos')).toBeVisible();
  await page.getByRole('button', { name: 'Voltar para este mês' }).click();
  await expect(page.locator('.month-nav b')).toHaveText(mes);
});

test('contas vencidas aparecem mesmo de outro mês', async ({ page }) => {
  await abrir(page);
  const faixa = page.locator('.late-strip');
  await expect(faixa).toContainText('contas vencidas');
  await faixa.click();
  await expect(faixa).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.fin-table .col-status').first()).toContainText('Vencido há');
  const situacoes = await page.locator('.fin-table .col-status').allInnerTexts();
  for (const s of situacoes) expect(s).toMatch(/Vencido há/);
  await expect(page.getByText('Restante: faixas de formatura')).toBeVisible();
});

test('despesa repetida cria uma conta por mês', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Novo lançamento' }).click();
  await page.getByRole('button', { name: 'Despesa (sai dinheiro)' }).click();
  await page.getByLabel('Descrição').fill('Aluguel teste');
  await page.getByLabel('Valor (R$)').fill('1.800,00');
  await page.getByLabel('Categoria').selectOption('Aluguel');
  await page.getByLabel('Repetir').selectOption('3');
  await page.getByRole('button', { name: 'Salvar lançamento' }).click();
  await expect(page.getByRole('status')).toContainText('lançado para 3 meses');
  await page.getByLabel('Buscar lançamento').fill('Aluguel teste');
  await expect(page.getByText('Aluguel teste (1/3)')).toBeVisible();
  await page.getByRole('button', { name: 'Próximo mês' }).click();
  await expect(page.getByText('Aluguel teste (2/3)')).toBeVisible();
});

test('formulário avisa no campo: valor inválido e pagamento no futuro', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Novo lançamento' }).click();
  await page.getByRole('button', { name: 'Salvar lançamento' }).click();
  await expect(page.getByLabel('Descrição')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Descrição')).toBeFocused();
  await page.getByLabel('Descrição').fill('Venda balcão');
  await page.getByLabel('Valor (R$)').fill('12,345');
  await expect(page.getByText('Valor inválido')).toBeVisible();
  await page.getByLabel('Valor (R$)').fill('50,00');
  await page.getByLabel('Já foi recebido').check();
  await page.getByLabel('Recebido em').fill('2099-01-01');
  await page.getByRole('button', { name: 'Salvar lançamento' }).click();
  await expect(page.locator('.field-error')).toContainText('não pode ser no futuro');
});

test('recebimento ligado a pedido não passa do que falta receber', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Novo lançamento' }).click();
  await page.getByLabel('Pedido (opcional)').fill('100');
  await page.locator('.pick-list button').first().click();
  await expect(page.locator('.order-balance')).toContainText('Falta');
  await expect(page.getByLabel('Descrição')).toHaveValue(/Pedido #\d+/);
  await page.getByLabel('Valor (R$)').fill('999.999,00');
  await expect(page.locator('.field-error')).toContainText(/Falta receber só|já está todo recebido/);
});

test('dar baixa com forma e data, depois estornar com motivo', async ({ page }) => {
  await abrir(page);
  await page.locator('.late-strip').click();
  const linha = page.locator('.fin-table tbody tr').filter({ hasText: 'Restante: faixas de formatura' });
  await linha.getByRole('button', { name: 'Recebi' }).click();
  await page.getByLabel('Forma de pagamento').selectOption('DINHEIRO');
  await page.getByRole('button', { name: 'Confirmar recebimento' }).click();
  await expect(page.getByRole('status')).toContainText('Recebimento de R$');
  await expect(page.locator('.fin-table').getByText('Restante: faixas de formatura')).toHaveCount(0);
  await page.locator('.late-strip').click(); // volta para o mês
  // No 1º dia do mês ainda pode não haver nada pago: usa o mês passado, que sempre tem.
  await page.getByRole('button', { name: 'Mês anterior' }).click();
  await page.getByRole('button', { name: 'Pagas', exact: true }).click();
  const pago = page.locator('.fin-table tbody tr').filter({ has: page.getByRole('button', { name: 'Estornar' }) }).first();
  await pago.getByRole('button', { name: 'Estornar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Estornar' }).click();
  await expect(page.getByRole('alert')).toContainText('mínimo 5 letras');
  await page.getByLabel('Motivo (obrigatório)').fill('Cobrado duas vezes');
  await page.getByRole('dialog').getByRole('button', { name: 'Estornar' }).click();
  await expect(page.getByRole('status')).toContainText('Estorno de R$');
});

test('Atendimento não entra no financeiro', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Atendimento', exact: true }).click();
  await page.locator('form').getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: /Olá/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Financeiro' })).toHaveCount(0);
});

test('sistema novo convida a lançar a primeira conta', async ({ page }) => {
  await abrir(page, 'Administrador', 'sem-dados');
  await expect(page.getByRole('button', { name: 'Lançar a primeira conta' })).toBeVisible();
  await expect(page.locator('.late-strip')).toHaveCount(0);
});

test('mês no prejuízo mostra saldo negativo em vermelho', async ({ page }) => {
  await abrir(page, 'Financeiro', 'mes-fraco');
  await page.getByRole('button', { name: 'Mês anterior' }).click();
  await expect(page.locator('.fin-cards .value.neg').first()).toContainText('−');
});

test('planilha do mês mostra a prévia com as colunas antes de baixar', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Mês anterior' }).click();
  await page.getByRole('button', { name: 'Planilha do mês' }).click();
  const previa = page.getByRole('region', { name: 'Prévia da planilha' });
  await expect(previa).toBeVisible();
  for (const c of ['Vencimento', 'Pago em', 'Tipo', 'Descrição', 'Categoria', 'Cliente', 'Pedido', 'Forma', 'Situação', 'Valor (R$)']) {
    await expect(previa.getByRole('columnheader', { name: c })).toBeVisible();
  }
  await expect(page.getByRole('dialog')).toContainText(/financeiro-clubgraf-\d{4}-\d{2}\.xlsx/);
  await expect(page.getByRole('note')).toContainText('No protótipo o arquivo não é baixado');
  await expect(page.getByRole('status')).toHaveCount(0); // não diz "baixada" sem ter baixado
});

test('no celular os botões do topo e os valores dos cartões cabem na tela', async ({ page }) => {
  await abrir(page, 'Financeiro', 'mes-fraco');
  const largura = page.viewportSize()!.width;
  for (const nome of ['Planilha do mês', 'Novo lançamento']) {
    const box = (await page.getByRole('button', { name: nome }).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(largura);
  }
  // Sinal e valor na mesma linha.
  for (const v of await page.locator('.fin-cards .value').all()) {
    const h = (await v.boundingBox())!.height;
    const lh = await v.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.3);
    expect(h).toBeLessThan(lh * 1.6);
    const sobra = await v.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(sobra).toBeLessThanOrEqual(1);
  }
});
