import { Given, When, Then, Before, After, setDefaultTimeout } from '@cucumber/cucumber';
import assert from 'assert';
import puppeteer, { Browser, Page } from 'puppeteer';

setDefaultTimeout(60000);

const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3004';
const API_URL = process.env.API_URL || 'http://localhost:3005';

let browser: Browser | null = null;
let page: Page | null = null;
const createdRoteiroIds: string[] = [];
const createdRoteiroTitulos: string[] = [];
const createdQuestaoIds: string[] = [];

function escapeAttr(valor: string): string {
  return valor.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

async function apiRequest(endpoint: string, options: RequestInit = {}): Promise<Response> {
  return fetch(`${API_URL}${endpoint}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
}

async function limparRoteirosDeTeste(): Promise<void> {
  createdRoteiroTitulos.length = 0;

  while (createdRoteiroIds.length > 0) {
    const id = createdRoteiroIds.pop();
    if (id) {
      await apiRequest(`/api/roteiros/${id}`, { method: 'DELETE' }).catch(() => {});
    }
  }

  const res = await apiRequest('/api/roteiros');
  if (res.ok) {
    const lista: Array<{ id: string; titulo: string }> = await res.json();
    for (const r of lista) {
      if (
        r.titulo === 'Tutorial de Git' ||
        r.titulo === 'Tutorial Avançado de Git' ||
        r.titulo === 'Introdução ao GitHub'
      ) {
        await apiRequest(`/api/roteiros/${r.id}`, { method: 'DELETE' }).catch(() => {});
      }
    }
  }

  while (createdQuestaoIds.length > 0) {
    const qid = createdQuestaoIds.pop();
    if (qid) {
      await apiRequest(`/api/questoes/${qid}`, { method: 'DELETE' }).catch(() => {});
    }
  }

  const resQ = await apiRequest('/api/questoes');
  if (resQ.ok) {
    const qs: Array<{ id: string; titulo: string }> = await resQ.json();
    for (const q of qs) {
      if (['Criar repositório', 'Criar branch', 'Resolver conflito'].includes(q.titulo)) {
        await apiRequest(`/api/questoes/${q.id}`, { method: 'DELETE' }).catch(() => {});
      }
    }
  }
}

async function garantirTurmaCadastrada(turmaId: string): Promise<void> {
  const res = await apiRequest('/api/classes');
  if (!res.ok) return;
  const classes: Array<{
    id?: string;
    topic: string;
    year: number | string;
    semester: number | string;
  }> = await res.json();
  const existe = classes.some(
    (c) => (c.id && c.id === turmaId) || `${c.topic}-${c.year}-${c.semester}` === turmaId
  );
  if (!existe) {
    const match = /^(.+)-(\d{4})-(\d+)$/.exec(turmaId);
    if (match) {
      await apiRequest('/api/classes', {
        method: 'POST',
        body: JSON.stringify({
          topic: match[1],
          year: Number(match[2]),
          semester: Number(match[3]),
        }),
      }).catch(() => {});
    }
  }
}

async function criarQuestaoNoBanco(titulo: string): Promise<string> {
  const res = await apiRequest('/api/questoes', {
    method: 'POST',
    body: JSON.stringify({
      titulo,
      enunciado: titulo,
      tipo: 'texto',
      alternativas: null,
    }),
  });
  if (res.ok) {
    const criada: { id: string } = await res.json();
    createdQuestaoIds.push(criada.id);
    return criada.id;
  }
  throw new Error(`Falha ao criar questão "${titulo}" no banco (${res.status})`);
}

async function selecionarTurmasViaSelect(p: Page, turmasStr: string): Promise<void> {
  const termos = turmasStr
    .split(';')
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  if (termos.length === 0) return;

  await p.waitForSelector('[data-testid="roteiro-turmas-select"]', { timeout: 10000 });
  await p.click('[data-testid="roteiro-turmas-select"]');
  await p.waitForSelector('[data-testid="roteiro-turmas-opcoes"]', { timeout: 10000 });

  for (const termoTurma of termos) {
    const marcado = await p.evaluate((termo) => {
      const exato = document.querySelector(
        `[data-testid="roteiro-turma-${CSS.escape(termo)}"]`
      ) as HTMLInputElement | null;
      if (exato) {
        if (!exato.checked) exato.click();
        return true;
      }

      const labels = Array.from(document.querySelectorAll('.turmas-select-opcao'));
      const alvo = labels.find((lbl) =>
        (lbl.textContent || '').toLowerCase().includes(termo.toLowerCase())
      );
      if (alvo) {
        const input = alvo.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
        if (input && !input.checked) {
          input.click();
        } else if (alvo instanceof HTMLElement) {
          alvo.click();
        }
        return true;
      }
      return false;
    }, termoTurma);

    assert.ok(marcado, `Não foi possível encontrar a turma "${termoTurma}" no seletor`);
  }

  await p.click('[data-testid="roteiro-turmas-select"]');
}

async function acharBotaoAdicionar(p: Page, titulo: string): Promise<string | null> {
  return p.evaluate((tituloBuscado) => {
    const rows = Array.from(
      document.querySelectorAll('[data-testid="questoes-banco-lista"] tbody tr')
    );
    for (const row of rows) {
      const firstCell = row.querySelector('td');
      if (firstCell && firstCell.textContent?.trim() === tituloBuscado) {
        const btn = row.querySelector('button[data-testid^="adicionar-questao-"]');
        if (btn && !(btn as HTMLButtonElement).disabled) {
          return `[data-testid="${btn.getAttribute('data-testid')}"]`;
        }
      }
    }
    return null;
  }, titulo);
}

async function preencherQuestoesViaModal(p: Page, questoesStr: string): Promise<void> {
  const titulos = questoesStr
    .split(';')
    .map((q) => q.trim())
    .filter((q) => q.length > 0);

  if (titulos.length === 0) return;

  await p.waitForSelector('[data-testid="roteiro-editar-questoes-button"]', { timeout: 10000 });
  await p.click('[data-testid="roteiro-editar-questoes-button"]');
  await p.waitForSelector('[data-testid="questoes-roteiro-modal"]', { timeout: 10000 });

  for (const tituloQuestao of titulos) {
    const seletor = await acharBotaoAdicionar(p, tituloQuestao);
    if (seletor) {
      // questão já existe no banco: só adicionar
      await p.click(seletor);
    } else {
      // criar pelo formulário; o modal pai já a adiciona às selecionadas
      await p.click('[data-testid="nova-questao-button"]');
      await p.waitForSelector('[data-testid="questao-form-modal"]', { timeout: 10000 });

      const tituloInput = await p.$('[data-testid="questao-titulo-input"]');
      assert.ok(tituloInput, 'Campo título da questão não encontrado');
      await tituloInput.click({ clickCount: 3 });
      await tituloInput.type(tituloQuestao);

      const enunciadoInput = await p.$('[data-testid="questao-enunciado-input"]');
      assert.ok(enunciadoInput, 'Campo enunciado da questão não encontrado');
      await enunciadoInput.click({ clickCount: 3 });
      await enunciadoInput.type(tituloQuestao);

      await p.click('[data-testid="questao-submit-button"]');
      try {
        await p.waitForFunction(
          () => !document.querySelector('[data-testid="questao-form-modal"]'),
          { timeout: 15000 }
        );
      } catch {
        const erroUi = await p
          .$eval('[data-testid="questao-error-message"]', (el) => el.textContent)
          .catch(() => '(sem mensagem de erro na UI)');
        await p.screenshot({ path: 'debug-form-nao-fechou.png' });
        throw new Error(`Formulário de questão não fechou. Erro na UI: ${erroUi}`);
      }
    }

    try {
      await p.waitForFunction(
        (expected) =>
          Array.from(document.querySelectorAll('[data-testid^="questao-selecionada-"]')).some(
            (el) => el.textContent?.includes(expected)
          ),
        { timeout: 15000 },
        tituloQuestao
      );
    } catch {
      await p.screenshot({ path: 'debug-questao-nao-listada.png' });
      throw new Error(`Questão "${tituloQuestao}" não apareceu entre as selecionadas`);
    }
  }

  await p.click('[data-testid="adicionar-ao-roteiro-button"]');
  await p.waitForFunction(
    () => !document.querySelector('[data-testid="questoes-roteiro-modal"]'),
    { timeout: 15000 }
  );
}

async function irParaTelaDeRoteiros(p: Page): Promise<void> {
  const roteirosTab = await p.$('[data-testid="roteiros-tab"]');
  if (roteirosTab) {
    await roteirosTab.click();
  }

  await p.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button, [role="tab"]'));
    const subTab = buttons.find((el) =>
      el.textContent?.trim().toLowerCase().includes('cadastro e acompanhamento')
    );
    if (subTab instanceof HTMLElement) {
      subTab.click();
    }
  });

  await p.waitForSelector('[data-testid="roteiros-page"]', { timeout: 15000 });
  await p.waitForSelector('[data-testid="roteiro-titulo-input"]', { timeout: 15000 });
}

Before({ tags: '@cadastro-roteiros-gui' }, async function () {
  await limparRoteirosDeTeste();
  await garantirTurmaCadastrada('Engenharia de Software e Sistemas-2026-2');

  browser = await puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
    ],
  });
  page = await browser.newPage();
  page.on('response', (r) => {
    if (r.url().includes('/api/questoes')) {
      console.log(r.request().method(), r.url(), r.status());
    }
  });
  page.on('console', (m) => console.log('BROWSER:', m.text()));
  await page.setViewport({ width: 1280, height: 800 });
});

After({ tags: '@cadastro-roteiros-gui' }, async function () {
  if (browser) {
    await browser.close();
    browser = null;
    page = null;
  }
  await limparRoteirosDeTeste();
});

Given('que estou autenticado como professor {string}', async function (_professor: string) {
  assert.ok(true);
});

Given('que a turma {string} está cadastrada', async function (turmaId: string) {
  await garantirTurmaCadastrada(turmaId);
});

Given('que estou na página de gerenciamento de roteiros', async function () {
  assert.ok(page, 'Página do Puppeteer não inicializada');
  await page.goto(CLIENT_URL, { waitUntil: 'networkidle2' });
  await irParaTelaDeRoteiros(page);
});

Given(
  'que não existe roteiro {string} na turma {string}',
  async function (titulo: string, turmaId: string) {
    const res = await apiRequest('/api/roteiros');
    if (res.ok) {
      const lista: Array<{ id: string; titulo: string; turmaIds?: string[] }> = await res.json();
      const encontrados = lista.filter(
        (r) => r.titulo === titulo && (!r.turmaIds || r.turmaIds.includes(turmaId))
      );
      for (const r of encontrados) {
        await apiRequest(`/api/roteiros/${r.id}`, { method: 'DELETE' });
      }
    }
    if (page) {
      await page.reload({ waitUntil: 'networkidle2' });
      await irParaTelaDeRoteiros(page);
    }
  }
);

When('eu insiro o roteiro com os seguintes dados:', async function (dataTable) {
  assert.ok(page, 'Página do Puppeteer não inicializada');
  await page.waitForSelector('[data-testid="roteiro-titulo-input"]', { timeout: 10000 });

  const rows: string[][] = dataTable.raw();
  const dados: Record<string, string> = {};
  for (const [chave, valor] of rows) {
    if (chave && valor !== undefined) {
      dados[chave.trim().toLowerCase()] = valor.trim();
    }
  }

  if (dados['título']) {
    await page.type('[data-testid="roteiro-titulo-input"]', dados['título']);
  }
  if (dados['descrição']) {
    await page.type('[data-testid="roteiro-descricao-input"]', dados['descrição']);
  }
  if (dados['turmas']) {
    await selecionarTurmasViaSelect(page, dados['turmas']);
  }
  if (dados['data de abertura']) {
    await page.type('[data-testid="roteiro-abertura-input"]', dados['data de abertura']);
  }
  if (dados['prazo de entrega']) {
    await page.type('[data-testid="roteiro-prazo-input"]', dados['prazo de entrega']);
  }
  if (dados['questões']) {
    await preencherQuestoesViaModal(page, dados['questões']);
  }

  await page.click('[data-testid="roteiro-submit-button"]');
});

Then('devo ver uma mensagem de sucesso', async function () {
  assert.ok(page, 'Página do Puppeteer não inicializada');
  await page.waitForSelector('[data-testid="roteiro-success-message"]', { timeout: 15000 });
  const texto = await page.$eval(
    '[data-testid="roteiro-success-message"]',
    (el) => el.textContent?.trim() || ''
  );
  assert.ok(texto.length > 0, 'Mensagem de sucesso estava vazia');
});

Then(
  'o roteiro {string} está armazenado na turma {string}',
  async function (titulo: string, turmaId: string) {
    const res = await apiRequest('/api/roteiros');
    assert.strictEqual(res.ok, true, 'Falha ao consultar /api/roteiros');
    const lista: Array<{ id: string; titulo: string; turmaIds?: string[] }> = await res.json();
    const encontrado = lista.find(
      (r) => r.titulo === titulo && Array.isArray(r.turmaIds) && r.turmaIds.includes(turmaId)
    );
    assert.ok(encontrado, `Roteiro "${titulo}" não encontrado na turma "${turmaId}"`);
    createdRoteiroIds.push(encontrado.id);
    createdRoteiroTitulos.push(titulo);

    if (page) {
      const seletorLinha = `[data-testid="roteiro-row-${escapeAttr(titulo)}"]`;
      await page.waitForSelector(seletorLinha, { timeout: 15000 });
    }
  }
);

Then(
  'ele tem o prazo de entrega {string} e {int} questões',
  async function (prazoEsperado: string, qtdQuestoesEsperada: number) {
    assert.ok(page, 'Página do Puppeteer não inicializada');
    let tituloAlvo = createdRoteiroTitulos[createdRoteiroTitulos.length - 1];

    if (!tituloAlvo && createdRoteiroIds.length > 0) {
      const ultimoId = createdRoteiroIds[createdRoteiroIds.length - 1];
      const res = await apiRequest('/api/roteiros');
      if (res.ok) {
        const lista: Array<{ id: string; titulo: string }> = await res.json();
        const encontrado = lista.find((r) => r.id === ultimoId);
        if (encontrado) tituloAlvo = encontrado.titulo;
      }
    }

    assert.ok(tituloAlvo, 'Não foi possível identificar o título do roteiro para validar a linha');
    const seletorLinha = `[data-testid="roteiro-row-${escapeAttr(tituloAlvo)}"]`;
    const row = await page.$(seletorLinha);
    assert.ok(row, `Linha do roteiro "${tituloAlvo}" não encontrada na tabela`);

    const cells = await page.$$eval(`${seletorLinha} td`, (tds) =>
      tds.map((td) => td.textContent?.trim() || '')
    );

    assert.strictEqual(cells[2], prazoEsperado);
    assert.strictEqual(Number(cells[4]), qtdQuestoesEsperada);
  }
);

Given(
  'que a turma {string} tem apenas o roteiro {string}',
  async function (turmaId: string, titulo: string) {
    await garantirTurmaCadastrada(turmaId);
    const qid = await criarQuestaoNoBanco('Questão base');
    const res = await apiRequest('/api/roteiros', {
      method: 'POST',
      body: JSON.stringify({
        titulo,
        descricao: 'Roteiro inicial',
        turmaIds: [turmaId],
        dataAbertura: '01/11/2026',
        prazoEntrega: '10/11/2026',
        questaoIds: [qid],
      }),
    });
    if (res.ok) {
      const criado: { id: string } = await res.json();
      createdRoteiroIds.push(criado.id);
    }
    if (page) {
      await page.reload({ waitUntil: 'networkidle2' });
      await irParaTelaDeRoteiros(page);
    }
  }
);

When(
  'eu tento inserir um roteiro sem título, com descrição {string}',
  async function (descricao: string) {
    assert.ok(page);
    await page.type('[data-testid="roteiro-descricao-input"]', descricao);
  }
);

When('prazo de entrega {string}', async function (prazo: string) {
  assert.ok(page);
  await page.type('[data-testid="roteiro-prazo-input"]', prazo);
  await page.click('[data-testid="roteiro-submit-button"]');
});

Then(
  'devo ver uma mensagem de erro sobre a obrigatoriedade do título',
  async function () {
    assert.ok(page);
    await page.waitForSelector('[data-testid="roteiro-error-message"]', { timeout: 15000 });
    const msg = await page.$eval(
      '[data-testid="roteiro-error-message"]',
      (el) => el.textContent?.trim() || ''
    );
    assert.ok(msg.toLowerCase().includes('título'));
  }
);

Then(
  'a turma {string} continua com apenas o roteiro {string}',
  async function (turmaId: string, titulo: string) {
    const res = await apiRequest('/api/roteiros');
    const lista: Array<{ titulo?: string; turmaIds?: string[] }> = await res.json();
    const daTurma = lista.filter(
      (r) => Array.isArray(r.turmaIds) && r.turmaIds.includes(turmaId)
    );
    assert.ok(
      daTurma.some((r) => r.titulo === titulo),
      `Roteiro "${titulo}" não encontrado na turma "${turmaId}"`
    );
    assert.strictEqual(
      daTurma.some((r) => !r.titulo || r.titulo.trim() === ''),
      false,
      'Um roteiro sem título foi armazenado na turma'
    );
  }
);

When(
  'eu tento inserir o roteiro {string} com data de abertura {string}',
  async function (titulo: string, abertura: string) {
    assert.ok(page);
    await page.type('[data-testid="roteiro-titulo-input"]', titulo);
    await page.type('[data-testid="roteiro-abertura-input"]', abertura);
  }
);

Then('devo ver uma mensagem de erro sobre prazo inválido', async function () {
  assert.ok(page);
  await page.waitForSelector('[data-testid="roteiro-error-message"]', { timeout: 15000 });
  const msg = await page.$eval(
    '[data-testid="roteiro-error-message"]',
    (el) => el.textContent?.trim() || ''
  );
  assert.ok(msg.toLowerCase().includes('prazo'));
});

Then('o roteiro {string} não está armazenado no sistema', async function (titulo: string) {
  const res = await apiRequest('/api/roteiros');
  const lista: Array<{ titulo: string }> = await res.json();
  assert.strictEqual(lista.some((r) => r.titulo === titulo), false);
});

Given(
  'que a turma {string} tem o roteiro {string}',
  async function (turmaId: string, titulo: string) {
    await garantirTurmaCadastrada(turmaId);
    const qid = await criarQuestaoNoBanco('Questão existente');
    const res = await apiRequest('/api/roteiros', {
      method: 'POST',
      body: JSON.stringify({
        titulo,
        descricao: 'Descrição existente',
        turmaIds: [turmaId],
        dataAbertura: '10/11/2026',
        prazoEntrega: '17/11/2026',
        questaoIds: [qid],
      }),
    });
    if (res.ok) {
      const criado: { id: string } = await res.json();
      createdRoteiroIds.push(criado.id);
    }
    if (page) {
      await page.reload({ waitUntil: 'networkidle2' });
      await irParaTelaDeRoteiros(page);
    }
  }
);

When(
  'eu tento inserir outro roteiro {string} na turma {string}',
  async function (titulo: string, turmaId: string) {
    assert.ok(page);
    await page.type('[data-testid="roteiro-titulo-input"]', titulo);
    await selecionarTurmasViaSelect(page, turmaId);
    await page.type('[data-testid="roteiro-abertura-input"]', '12/11/2026');
    await page.type('[data-testid="roteiro-prazo-input"]', '20/11/2026');
    await page.click('[data-testid="roteiro-submit-button"]');
  }
);

Then('devo ver uma mensagem de erro sobre título duplicado', async function () {
  assert.ok(page);
  await page.waitForSelector('[data-testid="roteiro-error-message"]', { timeout: 15000 });
  const msg = await page.$eval(
    '[data-testid="roteiro-error-message"]',
    (el) => el.textContent?.trim() || ''
  );
  assert.ok(msg.toLowerCase().includes('já existe'));
});

Then(
  'a turma {string} continua com apenas um roteiro {string}',
  async function (turmaId: string, titulo: string) {
    const res = await apiRequest('/api/roteiros');
    const lista: Array<{ titulo: string; turmaIds?: string[] }> = await res.json();
    const iguais = lista.filter(
      (r) => r.titulo === titulo && Array.isArray(r.turmaIds) && r.turmaIds.includes(turmaId)
    );
    assert.strictEqual(iguais.length, 1);
  }
);