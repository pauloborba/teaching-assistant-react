// Funções usadas pelos testes de aceitação de responder roteiros (serviço e GUI)
// para montar os dados pelas rotas do sistema.
//
// Os testes não alteram o estado do sistema: no início do cenário o servidor pausa a gravação
// do arquivo de dados e, no fim, descarta o que foi feito em memória e recarrega o arquivo.
import expect from 'expect';

export const serverUrl = 'http://localhost:3005';

const DIA = 24 * 60 * 60 * 1000;
const diasAPartirDeHoje = (dias: number) => new Date(Date.now() + dias * DIA).toISOString();

interface RoteiroDeTeste {
  id: string;
  questaoIds: string[];
}

const alunos = new Map<string, string>(); // nome -> CPF
const roteiros = new Map<string, RoteiroDeTeste>(); // título -> roteiro

export async function enviar(metodo: string, caminho: string, corpo?: unknown): Promise<Response> {
  return fetch(`${serverUrl}${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo)
  });
}

export async function iniciarCenario(): Promise<void> {
  const response = await enviar('POST', '/api/teste/iniciar');
  expect(response.status).toBe(204);
}

export async function encerrarCenario(): Promise<void> {
  alunos.clear();
  roteiros.clear();
  await enviar('POST', '/api/teste/encerrar');
}

// "Teste Responder - 2099.1" -> topic "Teste Responder", year 2099, semester 1, id "Teste Responder-2099-1"
export function parseTurma(nome: string) {
  const [topic, periodo] = nome.split(' - ');
  const [year, semester] = periodo.split('.').map(Number);
  return { topic, year, semester, id: `${topic}-${year}-${semester}` };
}

export function cpfDo(nome: string): string {
  const cpf = alunos.get(nome);
  if (!cpf) throw new Error(`Aluno "${nome}" não foi cadastrado no cenário`);
  return cpf;
}

export function roteiroDe(titulo: string): RoteiroDeTeste {
  const roteiro = roteiros.get(titulo);
  if (!roteiro) throw new Error(`Roteiro "${titulo}" não foi cadastrado no cenário`);
  return roteiro;
}

export function questaoDe(titulo: string, numero: number): string {
  return roteiroDe(titulo).questaoIds[numero - 1];
}

export async function garantirAluno(nome: string, cpf: string): Promise<void> {
  alunos.set(nome, cpf.replace(/\D/g, ''));
  // Se o aluno já existir, o servidor recusa e seguimos normalmente
  await enviar('POST', '/api/students', { name: nome, cpf, email: `${cpf.replace(/\D/g, '')}@teste.com` });
}

export async function garantirTurma(nomeTurma: string): Promise<string> {
  const { topic, year, semester, id } = parseTurma(nomeTurma);
  // Se a turma já existir, o servidor recusa e seguimos normalmente
  await enviar('POST', '/api/classes', { topic, year, semester });
  return id;
}

export async function matricular(nomeTurma: string, nome: string): Promise<void> {
  const turmaId = await garantirTurma(nomeTurma);
  // Se o aluno já estiver matriculado, o servidor recusa e seguimos normalmente
  await enviar('POST', `/api/classes/${encodeURIComponent(turmaId)}/enroll`, { studentCPF: cpfDo(nome) });
}

// Cadastra as questões e o roteiro da turma pelas rotas do cadastro, aberto desde ontem e com prazo em 7 dias
export async function cadastrarRoteiroAberto(titulo: string, nomeTurma: string, totalQuestoes: number): Promise<void> {
  const turmaId = await garantirTurma(nomeTurma);

  const questaoIds: string[] = [];
  for (let i = 1; i <= totalQuestoes; i++) {
    const response = await enviar('POST', '/api/questoes', { titulo: `${titulo} - questão ${i}`, enunciado: `Enunciado da questão ${i}`, tipo: 'texto' });
    expect(response.status).toBe(201);
    questaoIds.push((await response.json()).id);
  }

  const response = await enviar('POST', '/api/roteiros', {
    titulo, dataAbertura: diasAPartirDeHoje(-1), prazoEntrega: diasAPartirDeHoje(7), questaoIds, turmaIds: [turmaId]
  });
  expect(response.status).toBe(201);
  roteiros.set(titulo, { id: (await response.json()).id, questaoIds });
}

// Move o prazo do roteiro para o passado (as rotas usam a hora real)
export async function encerrarPrazo(titulo: string): Promise<void> {
  const response = await enviar('PUT', `/api/roteiros/${roteiroDe(titulo).id}`, {
    dataAbertura: diasAPartirDeHoje(-2), prazoEntrega: new Date(Date.now() - 60 * 1000).toISOString()
  });
  expect(response.status).toBe(200);
}

export async function abrirRoteiro(nome: string, titulo: string): Promise<Response> {
  return enviar('POST', `/api/students/${cpfDo(nome)}/roteiros/${roteiroDe(titulo).id}/abrir`);
}

export async function salvarQuestao(nome: string, titulo: string, numero: number, tempo: number, valor?: string): Promise<Response> {
  return enviar('PUT', `/api/students/${cpfDo(nome)}/roteiros/${roteiroDe(titulo).id}/questoes/${questaoDe(titulo, numero)}`, { tempo, valor });
}

// Abre o roteiro e responde as questões indicadas, com o tempo de cada uma
export async function responderQuestoes(nome: string, titulo: string, questoes: { numero: number; tempo: number }[]): Promise<void> {
  expect((await abrirRoteiro(nome, titulo)).status).toBe(200);
  for (const { numero, tempo } of questoes) {
    const response = await salvarQuestao(nome, titulo, numero, tempo, `Resposta da questão ${numero}`);
    expect(response.status).toBe(200);
  }
}

// Progresso do aluno no roteiro, como está no servidor (undefined se não existe)
export async function buscarProgresso(nome: string, titulo: string): Promise<any | undefined> {
  const response = await fetch(`${serverUrl}/api/teste/roteiros/${roteiroDe(titulo).id}/progressos/${cpfDo(nome)}`);
  return response.status === 404 ? undefined : response.json();
}

export async function buscarResposta(nome: string, titulo: string, numero: number): Promise<any | undefined> {
  const progresso = await buscarProgresso(nome, titulo);
  return progresso?.respostas.find((r: any) => r.questaoId === questaoDe(titulo, numero));
}
