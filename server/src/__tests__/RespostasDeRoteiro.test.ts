import { Class } from '../models/Class';
import { Classes } from '../models/Classes';
import { Student } from '../models/Student';
import { Roteiro } from '../models/Roteiro';
import { RespostasDeRoteiro } from '../models/RespostasDeRoteiro';
import { RespostasDeAvaliacao } from '../models/RespostasDeAvaliacao';
import { DEFAULT_ESPECIFICACAO_DO_CALCULO_DA_MEDIA } from '../models/EspecificacaoDoCalculoDaMedia';

const aluno = new Student('Aluno Teste', '11122233344', 'aluno@cin.ufpe.br');
const outroAluno = new Student('Outro Aluno', '55566677788', 'outro@cin.ufpe.br');

// Roteiro no formato do contrato (o mesmo do cadastro de roteiros)
const roteiro1 = new Roteiro({
  id: 'r1',
  titulo: 'Roteiro 1',
  dataAbertura: '2026-11-01T00:00:00.000Z',
  prazoEntrega: '2026-12-31T23:59:00.000Z',
  questaoIds: ['q1', 'q2'],
  turmaIds: ['ESS-2026-2']
});

describe('RespostasDeAvaliacao', () => {
  test('guarda acertos, erros e tempo de entrega do aluno', () => {
    const avaliacao = new RespostasDeAvaliacao(aluno, 8, 2, 1);

    expect(avaliacao.toJSON()).toEqual({ studentCPF: '11122233344', acertos: 8, erros: 2, tempoEntrega: 1 });
  });

  test('não aceita valores negativos', () => {
    expect(() => new RespostasDeAvaliacao(aluno, -1, 2, 1)).toThrow();
    expect(() => new RespostasDeAvaliacao(aluno, 8, -2, 1)).toThrow();
    expect(() => new RespostasDeAvaliacao(aluno, 8, 2, -1)).toThrow();
  });

  test('não aceita valores que não são números', () => {
    expect(() => new RespostasDeAvaliacao(aluno, NaN, 2, 1)).toThrow();
    expect(() => new RespostasDeAvaliacao(aluno, '8' as any, 2, 1)).toThrow();
    expect(() => new RespostasDeAvaliacao(aluno, 8, undefined as any, 1)).toThrow();
  });
});

describe('RespostasDeRoteiro', () => {
  let respostas: RespostasDeRoteiro;

  beforeEach(() => {
    respostas = new RespostasDeRoteiro(roteiro1);
  });

  test('fica ligado ao roteiro do contrato', () => {
    expect(respostas.getRoteiro()).toBe(roteiro1);
  });

  test('começa sem resultados', () => {
    expect(respostas.temResultados()).toBe(false);
  });

  test('não calcula desempenho sem resultados', () => {
    expect(() => respostas.calcularDesempenho()).toThrow('A turma não tem resultados nesse roteiro');
  });

  test('calcula as médias dos alunos', () => {
    respostas.addAvaliacao(new RespostasDeAvaliacao(aluno, 10, 0, 1));
    respostas.addAvaliacao(new RespostasDeAvaliacao(outroAluno, 6, 4, 3));

    expect(respostas.calcularDesempenho()).toEqual({ mediaAcertos: 8, mediaErros: 2, mediaTempoEntrega: 2 });
  });

  test('um novo resultado do mesmo aluno substitui o anterior', () => {
    respostas.addAvaliacao(new RespostasDeAvaliacao(aluno, 2, 8, 5));
    respostas.addAvaliacao(new RespostasDeAvaliacao(aluno, 9, 1, 1));

    expect(respostas.getAvaliacoes()).toHaveLength(1);
    expect(respostas.calcularDesempenho()).toEqual({ mediaAcertos: 9, mediaErros: 1, mediaTempoEntrega: 1 });
  });

  test('o JSON traz o título do roteiro e os resultados dos alunos', () => {
    respostas.addAvaliacao(new RespostasDeAvaliacao(aluno, 8, 2, 1));

    expect(respostas.toJSON()).toEqual({
      roteiro: 'Roteiro 1',
      avaliacoes: [{ studentCPF: '11122233344', acertos: 8, erros: 2, tempoEntrega: 1 }]
    });
  });
});

describe('Turma e TurmaList no relatório', () => {
  test('o nome da turma mostrado na tabela segue o formato dos cenários', () => {
    const turma = new Class('ESS', 2, 2026, DEFAULT_ESPECIFICACAO_DO_CALCULO_DA_MEDIA);

    expect(turma.getNome()).toBe('ESS - 2026.2');
  });

  test('a TurmaList acha a turma pelo id usado no contrato', () => {
    const turmas = new Classes();
    const turma = new Class('ESS', 2, 2026, DEFAULT_ESPECIFICACAO_DO_CALCULO_DA_MEDIA);
    turmas.addClass(turma);

    expect(turmas.findClassById('ESS-2026-2')).toBe(turma);
    expect(turmas.findClassById('ESS-2025-1')).toBeUndefined();
  });

  test('a TurmaList também acha a turma pelo nome (findByNome do DDD)', () => {
    const turmas = new Classes();
    const turma = new Class('ESS', 2, 2026, DEFAULT_ESPECIFICACAO_DO_CALCULO_DA_MEDIA);
    turmas.addClass(turma);

    expect(turmas.findByNome('ESS - 2026.2')).toBe(turma);
    expect(turmas.findByNome('ESS - 2025.1')).toBeUndefined();
  });
});
