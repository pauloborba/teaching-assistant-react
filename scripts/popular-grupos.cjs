// Cria grupos e monitores de exemplo pela API, para demonstrar a aba Groups.
// Grupos e monitores ficam só na memória do servidor, então rode de novo após reiniciá-lo.
//
// Uso (com o servidor rodando):
//   node scripts/popular-grupos.cjs [endereço da API]
// O endereço padrão é http://localhost:3005.
//
// Pode ser rodado mais de uma vez: o que já existe é mantido e não é criado de novo.

const api = (process.argv[2] || 'http://localhost:3005').replace(/\/$/, '');

// Os mesmos alunos de server/data/app-data.json. No modo de teste (NODE_ENV=test) o servidor
// não lê esse arquivo, e por isso o script cadastra os que estiverem faltando.
const alunos = [
  { name: 'Paulo Borba', cpf: '11111111111', email: 'phmb@cin.ufpe.br' },
  { name: 'Maria Modularidade', cpf: '22222222222', email: 'mm@cin.ufpe.br' },
  { name: 'João Elegância', cpf: '33333333333', email: 'je@cin.ufpe.br' },
  { name: 'Joana Refatoração', cpf: '55555555555', email: 'jr@gmail.com' }
];

const monitores = [
  { login: 'joaosilva', nome: 'João Silva', email: 'joaosilva@cin.ufpe.br' },
  { login: 'anacosta', nome: 'Ana Costa', email: 'anacosta@cin.ufpe.br' }
];

const grupos = [
  { nome: 'ESS-G1', alunos: ['Paulo Borba', 'Maria Modularidade'], monitor: 'joaosilva' },
  { nome: 'ESS-G2', alunos: ['João Elegância', 'Joana Refatoração'], monitor: null }
];

/** Envia a requisição e devolve o corpo JSON; um erro da API vira exceção com a mensagem do servidor. */
async function requisitar(metodo, caminho, corpo) {
  const resposta = await fetch(api + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo)
  });
  const dados = resposta.status === 204 ? null : await resposta.json().catch(() => null);
  if (!resposta.ok) {
    throw new Error(`${metodo} ${caminho}: ${resposta.status} ${dados?.error ?? ''}`.trim());
  }
  return dados;
}

async function executar() {
  console.log('API: ' + api);

  // A API devolve o CPF formatado (111.111.111-11); compara só os dígitos.
  const soDigitos = cpf => String(cpf).replace(/\D/g, '');
  const alunosExistentes = new Set((await requisitar('GET', '/api/students')).map(a => soDigitos(a.cpf)));
  for (const aluno of alunos) {
    if (alunosExistentes.has(aluno.cpf)) continue;
    await requisitar('POST', '/api/students', aluno);
    console.log('Aluno cadastrado: ' + aluno.name);
  }

  const monitoresExistentes = new Set((await requisitar('GET', '/api/monitores/situacao')).map(m => m.login));
  for (const monitor of monitores) {
    if (monitoresExistentes.has(monitor.login)) {
      console.log('Monitor já existia: ' + monitor.login);
      continue;
    }
    await requisitar('POST', '/api/monitores', monitor);
    console.log('Monitor cadastrado: ' + monitor.login);
  }

  const gruposExistentes = new Map((await requisitar('GET', '/api/grupos')).map(g => [g.nome, g]));
  for (const grupo of grupos) {
    const existente = gruposExistentes.get(grupo.nome);
    if (existente) {
      console.log('Grupo já existia: ' + grupo.nome);
    } else {
      await requisitar('POST', '/api/grupos', { nome: grupo.nome, alunos: grupo.alunos });
      console.log('Grupo criado: ' + grupo.nome + ' (' + grupo.alunos.join(', ') + ')');
    }
    if (grupo.monitor && !existente?.monitor) {
      await requisitar('POST', `/api/grupos/${encodeURIComponent(grupo.nome)}/monitor`, { monitor: grupo.monitor });
      console.log('Monitor ' + grupo.monitor + ' alocado ao grupo ' + grupo.nome);
    }
  }

  console.log('\nPronto. Abra a aba Groups em http://localhost:3004 e atualize a página.');
}

executar().catch(erro => {
  console.error('Falha: ' + erro.message);
  if (erro.cause?.code === 'ECONNREFUSED') {
    console.error('O servidor não está rodando? Suba com "npm run dev" na pasta server.');
  }
  process.exitCode = 1;
});
