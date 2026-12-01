import { Classes } from '../models/Classes';
import { Class } from '../models/Class';
import { Student } from '../models/Student';
import { Roteiro } from '../models/Roteiro';
import { RoteiroList } from '../models/RoteiroList';
import { RoteiroAluno, StatusRoteiroAluno } from '../models/RoteiroAluno';
import { RoteiroAlunoList } from '../models/RoteiroAlunoList';
import { RespostaQuestao } from '../models/RespostaQuestao';
import { DEFAULT_ESPECIFICACAO_DO_CALCULO_DA_MEDIA } from '../models/EspecificacaoDoCalculoDaMedia';
import {
  ComparacaoService, MEDIA_DAS_TURMAS_PASSADAS, MENSAGEM_DE_ERRO, NOTA_MINIMA_DE_ACERTO
} from '../models/ComparacaoService';

const ABERTURA = '2026-11-01T00:00:00.000Z';
const PRAZO = '2026-12-31T23:59:00.000Z';
const UM_DIA = 24 * 60 * 60 * 1000;

describe('ComparacaoService', () => {
  let turmas: Classes;
  let roteiros: RoteiroList;
  let roteirosAlunos: RoteiroAlunoList;
  let service: ComparacaoService;
  const aluno = new Student('Aluno Teste', '11122233344', 'aluno@cin.ufpe.br');
  const outroAluno = new Student('Outro Aluno', '55566677788', 'outro@cin.ufpe.br');

  // Cria a turma com os dois alunos matriculados
  function criarTurma(year: number, semester: number): Class {
    const turma = new Class('ESS', semester, year, DEFAULT_ESPECIFICACAO_DO_CALCULO_DA_MEDIA);
    turma.addEnrollment(aluno);
    turma.addEnrollment(outroAluno);
    turmas.addClass(turma);
    return turma;
  }

  // Cria (ou reaproveita) o roteiro da turma com esse título, com a quantidade de questões pedida
  function criarRoteiro(turma: Class, titulo: string, totalQuestoes: number): Roteiro {
    const existente = roteiros.findByTitulo(titulo, turma.getClassId());
    if (existente) {
      return existente;
    }
    const questaoIds = Array.from({ length: totalQuestoes }, (_, i) => `${turma.getClassId()}-${titulo}-q${i + 1}`);
    return roteiros.add(new Roteiro({
      titulo,
      dataAbertura: ABERTURA,
      prazoEntrega: PRAZO,
      questaoIds,
      turmaIds: [turma.getClassId()]
    }));
  }

  // Grava as respostas de um aluno com as notas dadas, enviadas "dias" depois da abertura do roteiro
  function registrarRespostas(
    turma: Class, roteiro: Roteiro, quem: Student, notas: (number | null)[], dias: number,
    status: StatusRoteiroAluno = 'enviado'
  ): void {
    const respostas = roteiro.getQuestaoIds().map((id, i) => new RespostaQuestao(id, 'resposta', 0, notas[i]));
    const dataEnvio = new Date(Date.parse(ABERTURA) + dias * UM_DIA);
    roteirosAlunos.add(new RoteiroAluno(roteiro.getId(), quem.getCPF(), turma.getClassId(), status, dataEnvio, respostas));
  }

  // Atalho: "acertos" questões com nota 10 e "erros" com nota 0
  function cadastrarResultado(
    turma: Class, titulo: string, acertos: number, erros: number, dias: number,
    quem: Student = aluno, status: StatusRoteiroAluno = 'enviado'
  ): void {
    const roteiro = criarRoteiro(turma, titulo, acertos + erros);
    const notas = [...Array(acertos).fill(10), ...Array(erros).fill(0)];
    registrarRespostas(turma, roteiro, quem, notas, dias, status);
  }

  beforeEach(() => {
    turmas = new Classes();
    roteiros = new RoteiroList();
    roteirosAlunos = new RoteiroAlunoList();
    service = new ComparacaoService(turmas, roteiros, roteirosAlunos);
  });

  describe('relatório com turma atual e turmas passadas', () => {
    test('compara a turma atual com a média das turmas passadas (cenário 1)', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 3);
      cadastrarResultado(criarTurma(2025, 2), 'Roteiro 1', 8, 2, 1);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1', 'ESS-2025-2']);

      expect(linhas).toEqual([
        { turma: 'ESS - 2026.2', mediaAcertos: 8, mediaErros: 2, mediaTempoEntrega: 1 },
        { turma: MEDIA_DAS_TURMAS_PASSADAS, mediaAcertos: 7, mediaErros: 3, mediaTempoEntrega: 2 }
      ]);
    });

    test('com uma só turma passada, a média das passadas é o desempenho dela', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 3);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1']);

      expect(linhas[1]).toEqual({ turma: MEDIA_DAS_TURMAS_PASSADAS, mediaAcertos: 6, mediaErros: 4, mediaTempoEntrega: 3 });
    });

    test('faz a média de três turmas passadas', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(criarTurma(2024, 2), 'Roteiro 1', 4, 6, 4);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 3);
      cadastrarResultado(criarTurma(2025, 2), 'Roteiro 1', 8, 2, 2);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2024-2', 'ESS-2025-1', 'ESS-2025-2']);

      expect(linhas[1]).toEqual({ turma: MEDIA_DAS_TURMAS_PASSADAS, mediaAcertos: 6, mediaErros: 4, mediaTempoEntrega: 3 });
    });

    test('só usa as turmas passadas que o professor escolheu', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 2, 8, 5); // não escolhida
      cadastrarResultado(criarTurma(2025, 2), 'Roteiro 1', 6, 4, 3);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-2']);

      expect(linhas[1]).toEqual({ turma: MEDIA_DAS_TURMAS_PASSADAS, mediaAcertos: 6, mediaErros: 4, mediaTempoEntrega: 3 });
    });
  });

  describe('cálculo a partir das respostas corrigidas', () => {
    test('calcula a média da turma a partir de cada aluno', () => {
      const turmaAtual = criarTurma(2026, 2);
      cadastrarResultado(turmaAtual, 'Roteiro 1', 10, 0, 1);
      cadastrarResultado(turmaAtual, 'Roteiro 1', 6, 4, 2, outroAluno);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 3);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1']);

      expect(linhas[0]).toEqual({ turma: 'ESS - 2026.2', mediaAcertos: 8, mediaErros: 2, mediaTempoEntrega: 1.5 });
    });

    test(`nota a partir de ${NOTA_MINIMA_DE_ACERTO} conta como acerto e abaixo dela como erro`, () => {
      const turmaAtual = criarTurma(2026, 2);
      const roteiro = criarRoteiro(turmaAtual, 'Roteiro 1', 3);
      registrarRespostas(turmaAtual, roteiro, aluno, [NOTA_MINIMA_DE_ACERTO, 5.9, 10], 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 3);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1']);

      expect(linhas[0]).toMatchObject({ mediaAcertos: 2, mediaErros: 1 });
    });

    test('o tempo de entrega são os dias entre a abertura e o envio', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 2.5);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 0.5);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1']);

      expect(linhas.map(l => l.mediaTempoEntrega)).toEqual([2.5, 0.5]);
    });

    test('ignora o aluno que ainda está respondendo o roteiro', () => {
      const turmaAtual = criarTurma(2026, 2);
      cadastrarResultado(turmaAtual, 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(turmaAtual, 'Roteiro 1', 0, 10, 1, outroAluno, 'em_andamento');
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 3);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1']);

      expect(linhas[0]).toMatchObject({ mediaAcertos: 8, mediaErros: 2 });
    });

    test('ignora o aluno com alguma questão ainda sem nota', () => {
      const turmaAtual = criarTurma(2026, 2);
      cadastrarResultado(turmaAtual, 'Roteiro 1', 2, 1, 1);
      const roteiro = criarRoteiro(turmaAtual, 'Roteiro 1', 3);
      registrarRespostas(turmaAtual, roteiro, outroAluno, [10, null, 10], 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 2, 1, 3);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1']);

      expect(linhas[0]).toMatchObject({ mediaAcertos: 2, mediaErros: 1 });
    });

    test('a média das passadas dá o mesmo peso a cada turma, não a cada aluno', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
      const turmaComDoisAlunos = criarTurma(2025, 1);
      cadastrarResultado(turmaComDoisAlunos, 'Roteiro 1', 10, 0, 1);
      cadastrarResultado(turmaComDoisAlunos, 'Roteiro 1', 10, 0, 1, outroAluno);
      cadastrarResultado(criarTurma(2025, 2), 'Roteiro 1', 4, 6, 3);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1', 'ESS-2025-2']);

      // (10 + 4) / 2 = 7, e não (10 + 10 + 4) / 3 = 8
      expect(linhas[1].mediaAcertos).toBe(7);
    });

    test('mostra médias com casas decimais', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 7, 3, 1);
      cadastrarResultado(criarTurma(2025, 2), 'Roteiro 1', 8, 2, 2);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1', 'ESS-2025-2']);

      expect(linhas[1]).toEqual({ turma: MEDIA_DAS_TURMAS_PASSADAS, mediaAcertos: 7.5, mediaErros: 2.5, mediaTempoEntrega: 1.5 });
    });

    test('arredonda as médias para duas casas decimais', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(criarTurma(2024, 2), 'Roteiro 1', 1, 1, 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 2, 2, 2);
      cadastrarResultado(criarTurma(2025, 2), 'Roteiro 1', 2, 2, 2);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2024-2', 'ESS-2025-1', 'ESS-2025-2']);

      expect(linhas[1].mediaAcertos).toBe(1.67);
    });
  });

  describe('roteiros diferentes do pedido', () => {
    test('ignora resultados de outros roteiros (cenário 2)', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 2', 4, 6, 3);
      const turmaPassada = criarTurma(2025, 2);
      cadastrarResultado(turmaPassada, 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(turmaPassada, 'Roteiro 2', 4, 6, 2);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-2']);

      expect(linhas[1]).toEqual({ turma: MEDIA_DAS_TURMAS_PASSADAS, mediaAcertos: 8, mediaErros: 2, mediaTempoEntrega: 1 });
    });

    test('turma passada escolhida sem esse roteiro fica fora da média', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 2', 4, 6, 3);
      cadastrarResultado(criarTurma(2025, 2), 'Roteiro 1', 6, 4, 2);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1', 'ESS-2025-2']);

      expect(linhas[1]).toEqual({ turma: MEDIA_DAS_TURMAS_PASSADAS, mediaAcertos: 6, mediaErros: 4, mediaTempoEntrega: 2 });
    });

    test('encontra o roteiro ignorando maiúsculas e espaços nas pontas do título', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 3);

      const linhas = service.comparar('ESS-2026-2', '  roteiro 1 ', ['ESS-2025-1']);

      expect(linhas).toHaveLength(2);
    });
  });

  describe('turma atual sem resultados', () => {
    test('mostra só a média das passadas (cenário 4)', () => {
      criarRoteiro(criarTurma(2026, 2), 'Roteiro 1', 10); // roteiro cadastrado, mas ninguém respondeu
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 3);
      cadastrarResultado(criarTurma(2025, 2), 'Roteiro 1', 8, 2, 1);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1', 'ESS-2025-2']);

      expect(linhas).toEqual([
        { turma: MEDIA_DAS_TURMAS_PASSADAS, mediaAcertos: 7, mediaErros: 3, mediaTempoEntrega: 2 }
      ]);
    });

    test('mostra só a média das passadas quando a atual nem tem esse roteiro', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 2', 8, 2, 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 3);

      const linhas = service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1']);

      expect(linhas.map(l => l.turma)).toEqual([MEDIA_DAS_TURMAS_PASSADAS]);
    });
  });

  describe('erros', () => {
    test('dá erro quando nenhuma turma passada é escolhida (cenário 3)', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);

      expect(() => service.comparar('ESS-2026-2', 'Roteiro 1', [])).toThrow(MENSAGEM_DE_ERRO);
    });

    test('dá erro quando as turmas passadas escolhidas não têm resultados nesse roteiro', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 2', 4, 6, 3);
      criarRoteiro(criarTurma(2025, 2), 'Roteiro 1', 10);

      expect(() => service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1', 'ESS-2025-2'])).toThrow(MENSAGEM_DE_ERRO);
    });

    test('dá erro quando a turma atual não existe', () => {
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 3);

      expect(() => service.comparar('ESS-2030-1', 'Roteiro 1', ['ESS-2025-1'])).toThrow(MENSAGEM_DE_ERRO);
    });

    test('dá erro quando uma das turmas passadas não existe', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 3);

      expect(() => service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1', 'ESS-2019-1'])).toThrow(MENSAGEM_DE_ERRO);
    });

    test('dá erro para um roteiro que nenhuma turma tem', () => {
      cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
      cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 3);

      expect(() => service.comparar('ESS-2026-2', 'Roteiro 9', ['ESS-2025-1'])).toThrow(MENSAGEM_DE_ERRO);
    });
  });

  test('pedir o relatório não altera as respostas dos alunos', () => {
    cadastrarResultado(criarTurma(2026, 2), 'Roteiro 1', 8, 2, 1);
    cadastrarResultado(criarTurma(2025, 1), 'Roteiro 1', 6, 4, 3);
    const antes = roteirosAlunos.getAll().map(ra => ra.toJSON());

    service.comparar('ESS-2026-2', 'Roteiro 1', ['ESS-2025-1']);

    expect(roteirosAlunos.getAll().map(ra => ra.toJSON())).toEqual(antes);
  });
});
