// Funções usadas pelos testes do relatório de desempenho do roteiro (serviço e GUI)
// para montar e limpar os dados no servidor.
//
// Pelo contrato de roteiros, os resultados do relatório vêm das respostas corrigidas dos alunos.
// Para cada "a turma X tem, no Roteiro R, média de acertos A, média de erros E e tempo T", os testes:
//   1. cadastram as questões e o roteiro R da turma X pelas rotas do cadastro de roteiros;
//   2. gravam as respostas de um aluno com A notas 10 e E notas 0, enviadas T dias depois da abertura
//      (rota de apoio aos testes do relatório, porque "Corrigir roteiros" ainda não existe).
import expect from 'expect';

export const serverUrl = 'http://localhost:3005';

const ABERTURA = '2026-11-01T00:00:00.000Z';
const PRAZO = '2026-12-31T23:59:00.000Z';

// Aluno usado para responder os roteiros nos testes
const ALUNO_TESTE = { name: 'Aluno Teste Roteiro', cpf: '999.888.777-66', email: 'aluno.roteiro@teste.com' };

// O que os testes criaram, para apagar no final de cada cenário
let turmasCriadas: string[] = [];
let roteirosCriados = new Map<string, { id: string; totalQuestoes: number }>(); // chave: "turmaId|título"
let questoesCriadas: string[] = [];

// "ESS - 2026.2" -> topic "ESS", year 2026, semester 2, id "ESS-2026-2"
export function parseTurma(nome: string) {
  const [topic, periodo] = nome.split(' - ');
  const [year, semester] = periodo.split('.').map(Number);
  return { topic, year, semester, id: `${topic}-${year}-${semester}` };
}

// "8" -> 8, "1 dia" -> 1, "2 dias" -> 2, "7,5" -> 7.5
export function parseNumero(valor: string): number {
  return parseFloat(valor.replace(',', '.'));
}

async function enviar(metodo: string, caminho: string, corpo?: any): Promise<Response> {
  return fetch(`${serverUrl}${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo)
  });
}

async function garantirTurma(nomeTurma: string): Promise<string> {
  const { topic, year, semester, id } = parseTurma(nomeTurma);
  const turmas = await (await fetch(`${serverUrl}/api/classes`)).json();

  if (!turmas.some((t: any) => t.id === id)) {
    const response = await enviar('POST', '/api/classes', { topic, year, semester });
    expect(response.status).toBe(201);
    turmasCriadas.push(id);
  }

  // Se o aluno ou a matrícula já existirem, o servidor recusa e seguimos normalmente
  await enviar('POST', '/api/students', ALUNO_TESTE);
  await enviar('POST', `/api/classes/${encodeURIComponent(id)}/enroll`, { studentCPF: ALUNO_TESTE.cpf });
  return id;
}

// Cadastra (ou reaproveita) o roteiro da turma com esse título, pelas rotas do cadastro de roteiros
async function garantirRoteiro(turmaId: string, titulo: string, totalQuestoes: number): Promise<string> {
  const chave = `${turmaId}|${titulo}`;
  const existente = roteirosCriados.get(chave);
  if (existente) {
    expect(existente.totalQuestoes).toBe(totalQuestoes); // o mesmo roteiro tem sempre as mesmas questões
    return existente.id;
  }

  const questaoIds: string[] = [];
  for (let i = 1; i <= totalQuestoes; i++) {
    const response = await enviar('POST', '/api/questoes',
      { titulo: `${titulo} (${turmaId}) - questão ${i}`, enunciado: `Questão ${i}`, tipo: 'texto' });
    expect(response.status).toBe(201);
    const questao = await response.json();
    questaoIds.push(questao.id);
    questoesCriadas.push(questao.id);
  }

  const response = await enviar('POST', '/api/roteiros',
    { titulo, dataAbertura: ABERTURA, prazoEntrega: PRAZO, questaoIds, turmaIds: [turmaId] });
  expect(response.status).toBe(201);
  const roteiro = await response.json();
  roteirosCriados.set(chave, { id: roteiro.id, totalQuestoes });
  return roteiro.id;
}

async function apagarRespostas(roteiroId: string): Promise<void> {
  const response = await enviar('DELETE', `/api/relatorio-roteiro/teste/respostas-corrigidas/${encodeURIComponent(roteiroId)}`);
  expect(response.status).toBe(204);
}

// Deixa a turma com o roteiro cadastrado, mas sem nenhuma resposta corrigida
export async function removerResultados(nomeTurma: string, titulo: string): Promise<void> {
  const turmaId = await garantirTurma(nomeTurma);
  const roteiroId = await garantirRoteiro(turmaId, titulo, roteirosCriados.get(`${turmaId}|${titulo}`)?.totalQuestoes ?? 1);
  await apagarRespostas(roteiroId);
}

// Deixa a turma com exatamente essas médias no roteiro (um aluno com esses resultados)
export async function cadastrarResultado(nomeTurma: string, titulo: string, acertos: string, erros: string, tempo: string): Promise<void> {
  const totalAcertos = parseNumero(acertos);
  const totalErros = parseNumero(erros);
  const turmaId = await garantirTurma(nomeTurma);
  const roteiroId = await garantirRoteiro(turmaId, titulo, totalAcertos + totalErros);
  await apagarRespostas(roteiroId);

  const notas = [...Array(totalAcertos).fill(10), ...Array(totalErros).fill(0)];
  const response = await enviar('POST', '/api/relatorio-roteiro/teste/respostas-corrigidas',
    { roteiroId, studentCPF: ALUNO_TESTE.cpf, turmaId, notas, diasAteEnvio: parseNumero(tempo) });
  expect(response.status).toBe(201);
}

// Pede ao sistema o desempenho de uma turma sozinha: relatório da turma comparada com ela mesma
async function desempenhoDaTurma(turmaId: string, titulo: string): Promise<Response> {
  const params = new URLSearchParams({ turmaAtual: turmaId, roteiro: titulo, passadas: turmaId });
  return fetch(`${serverUrl}/api/relatorio-roteiro?${params.toString()}`);
}

// Confere no servidor as médias da turma no roteiro
export async function verificarResultado(nomeTurma: string, titulo: string, acertos: string, erros: string, tempo: string): Promise<void> {
  const response = await desempenhoDaTurma(parseTurma(nomeTurma).id, titulo);
  expect(response.status).toBe(200);
  const [linhaDaTurma] = await response.json();
  expect(linhaDaTurma).toEqual({
    turma: nomeTurma,
    mediaAcertos: parseNumero(acertos),
    mediaErros: parseNumero(erros),
    mediaTempoEntrega: parseNumero(tempo)
  });
}

// Confere no servidor que a turma não tem resultados no roteiro
export async function verificarSemResultados(nomeTurma: string, titulo: string): Promise<void> {
  const response = await desempenhoDaTurma(parseTurma(nomeTurma).id, titulo);
  expect(response.status).toBe(400);
}

// Confere que nenhuma turma passada tem resultados no roteiro.
// turmasAtuais são as turmas que o cenário já configurou (a turma atual), que não contam como passadas.
export async function verificarNenhumaTurmaPassadaComResultados(titulo: string, turmasAtuais: string[]): Promise<void> {
  const idsAtuais = turmasAtuais.map(nome => parseTurma(nome).id);
  const roteiros = await (await fetch(`${serverUrl}/api/roteiros`)).json();
  const turmasComEsseRoteiro = roteiros
    .filter((r: any) => r.titulo.trim().toLowerCase() === titulo.trim().toLowerCase())
    .flatMap((r: any) => r.turmaIds)
    .filter((id: string) => !idsAtuais.includes(id));

  for (const turmaId of turmasComEsseRoteiro) {
    expect((await desempenhoDaTurma(turmaId, titulo)).status).toBe(400);
  }
}

// Apaga, na ordem certa, tudo o que os testes criaram
export async function limparDadosDeTeste(): Promise<void> {
  for (const { id } of Array.from(roteirosCriados.values())) {
    await enviar('DELETE', `/api/relatorio-roteiro/teste/respostas-corrigidas/${encodeURIComponent(id)}`);
    await enviar('DELETE', `/api/roteiros/${encodeURIComponent(id)}`);
  }
  for (const id of questoesCriadas) {
    await enviar('DELETE', `/api/questoes/${encodeURIComponent(id)}`);
  }
  for (const id of turmasCriadas) {
    await enviar('DELETE', `/api/classes/${encodeURIComponent(id)}`);
  }
  await enviar('DELETE', `/api/students/${ALUNO_TESTE.cpf}`);

  turmasCriadas = [];
  roteirosCriados = new Map();
  questoesCriadas = [];
}
