import { Enrollment } from '../models/Enrollment';
import { Evaluation, EVALUATION_GOALS } from '../models/Evaluation';
import { Student } from '../models/Student';
import { DomainError } from '../models/DomainError';
import { calcularMediaPosFinal } from '../models/ResultadoFinal';

type Conceito = 'MANA' | 'MPA' | 'MA';

// Matrícula com o mesmo conceito em todas as metas, exceto as indicadas em `excecoes`.
function matriculaCom(conceito: Conceito, excecoes: Record<string, Conceito | null> = {}): Enrollment {
  const matricula = new Enrollment(new Student('Maria Silva', '12345678901', 'maria@cin.ufpe.br'));
  for (const meta of EVALUATION_GOALS) {
    const nota = meta in excecoes ? excecoes[meta] : conceito;
    if (nota) matricula.addOrUpdateEvaluation(meta, nota);
  }
  return matricula;
}

describe('Enrollment - média antes da prova final (MA = 10, MPA = 7, MANA = 4)', () => {
  it.each([
    ['MA', 10],
    ['MPA', 7],
    ['MANA', 4],
  ] as const)('com %s em todas as metas a média é %d', (conceito, media) => {
    expect(matriculaCom(conceito).calculateMediaPreFinal()).toBe(media);
  });

  it('dá o mesmo peso a todas as metas', () => {
    // (5 × 7 + 10) / 6 = 7,5
    expect(matriculaCom('MPA', { Tests: 'MA' }).calculateMediaPreFinal()).toBeCloseTo(7.5);
    // (5 × 7 + 4) / 6 = 6,5
    expect(matriculaCom('MPA', { Tests: 'MANA' }).calculateMediaPreFinal()).toBeCloseTo(6.5);
  });

  it('não calcula a média enquanto alguma meta estiver sem conceito', () => {
    const matricula = matriculaCom('MA', { Tests: null });

    expect(matricula.calculateMediaPreFinal()).toBeNull();
    expect(matricula.getMediaPreFinal()).toBeNull();
  });

  it('atualiza a média guardada quando um conceito é alterado ou removido', () => {
    const matricula = matriculaCom('MPA');
    expect(matricula.getMediaPreFinal()).toBe(7);

    matricula.addOrUpdateEvaluation('Tests', 'MA');
    expect(matricula.getMediaPreFinal()).toBeCloseTo(7.5);
    expect(matricula.toJSON().mediaPreFinal).toBeCloseTo(7.5);

    matricula.removeEvaluation('Tests');
    expect(matricula.getMediaPreFinal()).toBeNull();
  });

  it('ignora metas que não fazem parte do cálculo', () => {
    const matricula = matriculaCom('MPA');
    matricula.addOrUpdateEvaluation('Meta extra', 'MANA');

    expect(matricula.getMediaPreFinal()).toBe(7);
  });

  it('recalcula a média a partir das notas ao carregar do arquivo, ignorando o valor salvo', () => {
    const aluno = new Student('Maria Silva', '12345678901', 'maria@cin.ufpe.br');
    const matricula = Enrollment.fromJSON({
      student: aluno.toJSON(),
      evaluations: EVALUATION_GOALS.map(meta => new Evaluation(meta, 'MPA').toJSON()),
      mediaPreFinal: 0
    }, aluno);

    expect(matricula.getMediaPreFinal()).toBe(7);
  });
});

describe('Enrollment - nota da prova final', () => {
  // (5 × 7 + 4) / 6 = 6,5: aluno em prova final
  const emFinal = () => matriculaCom('MPA', { Tests: 'MANA' });
  const MENSAGEM_INTERVALO = 'A nota da prova final deve estar entre 0 e 10';
  const MENSAGEM_NAO_ESTA_EM_FINAL = 'O aluno não está em prova final';

  it.each([
    [0, 3.25, 'Reprovado na final'],
    [3.5, 5, 'Aprovado na final'],
    [10, 8.25, 'Aprovado na final'],
  ])('aceita a nota %d e calcula a média final %d: %s', (nota, mediaFinal, resultado) => {
    const matricula = emFinal();

    matricula.registrarNotaProvaFinal(nota);

    expect(matricula.getNotaProvaFinal()).toBe(nota);
    expect(matricula.getMediaPosFinal()).toBeCloseTo(mediaFinal);
    expect(matricula.getResultadoFinal()).toBe(resultado);
  });

  it.each([
    ['acima de 10', 10.1],
    ['abaixo de 0', -0.1],
    ['não numérica (NaN)', NaN],
    ['infinita', Infinity],
  ])('rejeita nota %s e mantém o aluno em "Final" sem nota', (_caso, nota) => {
    const matricula = emFinal();

    expect(() => matricula.registrarNotaProvaFinal(nota)).toThrow(DomainError);
    expect(() => matricula.registrarNotaProvaFinal(nota)).toThrow(MENSAGEM_INTERVALO);
    expect(matricula.getNotaProvaFinal()).toBeNull();
    expect(matricula.getResultadoFinal()).toBe('Final');
  });

  it.each([
    ['aprovado', () => matriculaCom('MA')],
    ['com notas pendentes', () => matriculaCom('MPA', { Tests: null })],
    ['reprovado por falta', () => {
      const matricula = emFinal();
      matricula.setReprovadoPorFalta(true);
      return matricula;
    }],
  ])('rejeita nota da prova final para aluno %s', (_caso, criar) => {
    const matricula = criar();
    const resultadoAntes = matricula.getResultadoFinal();

    expect(() => matricula.registrarNotaProvaFinal(5)).toThrow(MENSAGEM_NAO_ESTA_EM_FINAL);
    expect(matricula.getNotaProvaFinal()).toBeNull();
    expect(matricula.getResultadoFinal()).toBe(resultadoAntes);
  });

  it('confere o intervalo antes de conferir se o aluno está em final', () => {
    expect(() => matriculaCom('MA').registrarNotaProvaFinal(11)).toThrow(MENSAGEM_INTERVALO);
  });

  it('remove a nota com null e o aluno volta para "Final"', () => {
    const matricula = emFinal();
    matricula.registrarNotaProvaFinal(8);
    expect(matricula.getResultadoFinal()).toBe('Aprovado na final');

    matricula.registrarNotaProvaFinal(null);

    expect(matricula.getNotaProvaFinal()).toBeNull();
    expect(matricula.getMediaPosFinal()).toBeNull();
    expect(matricula.getResultadoFinal()).toBe('Final');
  });

  it('uma nota rejeitada não apaga a nota já cadastrada', () => {
    const matricula = emFinal();
    matricula.registrarNotaProvaFinal(6);

    expect(() => matricula.registrarNotaProvaFinal(12)).toThrow(MENSAGEM_INTERVALO);

    expect(matricula.getNotaProvaFinal()).toBe(6);
    expect(matricula.getResultadoFinal()).toBe('Aprovado na final');
  });

  it('a média antes da final prevalece: com média 7 o aluno é "Aprovado", mesmo com nota da final guardada', () => {
    const matricula = emFinal();
    matricula.registrarNotaProvaFinal(0);
    expect(matricula.getResultadoFinal()).toBe('Reprovado na final');

    matricula.addOrUpdateEvaluation('Tests', 'MPA'); // média passa a 7,0

    expect(matricula.getResultadoFinal()).toBe('Aprovado');
  });

  it('ao carregar do arquivo, recupera a nota sem validar e descarta valores que não são números', () => {
    const aluno = new Student('Maria Silva', '12345678901', 'maria@cin.ufpe.br');
    const dados = (notaProvaFinal: any) => ({
      student: aluno.toJSON(),
      evaluations: EVALUATION_GOALS.map(meta => new Evaluation(meta, meta === 'Tests' ? 'MANA' : 'MPA').toJSON()),
      notaProvaFinal
    });

    expect(Enrollment.fromJSON(dados(4.5), aluno).getNotaProvaFinal()).toBe(4.5);
    expect(Enrollment.fromJSON(dados('7'), aluno).getNotaProvaFinal()).toBeNull();
    expect(Enrollment.fromJSON(dados(undefined), aluno).getNotaProvaFinal()).toBeNull();
  });

  it('a nota e a média final aparecem no JSON da matrícula', () => {
    const matricula = emFinal();
    matricula.registrarNotaProvaFinal(3.5);

    expect(matricula.toJSON()).toMatchObject({ notaProvaFinal: 3.5, mediaPosFinal: 5, resultadoFinal: 'Aprovado na final' });
  });
});

describe('calcularMediaPosFinal', () => {
  it('é a média entre a média antes da final e a nota da prova final', () => {
    expect(calcularMediaPosFinal(6, 4)).toBe(5);
    expect(calcularMediaPosFinal(6.5, 3.4)).toBeCloseTo(4.95);
  });

  it.each([
    [null, 5],
    [6, null],
    [null, null],
  ])('média %p e nota %p: sem uma das duas não há média final', (media, nota) => {
    expect(calcularMediaPosFinal(media, nota)).toBeNull();
  });
});
