import { Classes } from './Classes';
import { Class } from './Class';
import { Desempenho, arredondar, media, RespostasDeRoteiro } from './RespostasDeRoteiro';
import { RespostasDeAvaliacao } from './RespostasDeAvaliacao';
import { Roteiro } from './Roteiro';
import { RoteiroList } from './RoteiroList';
import { RoteiroAluno, StatusRoteiroAluno } from './RoteiroAluno';
import { RoteiroAlunoList } from './RoteiroAlunoList';

export const MEDIA_DAS_TURMAS_PASSADAS = 'Média das turmas passadas';
export const MENSAGEM_DE_ERRO = 'Não é possível fazer essa operação!';

// Nota mínima (escala de 0 a 10) para uma questão contar como acerto
export const NOTA_MINIMA_DE_ACERTO = 6;

const MILISSEGUNDOS_POR_DIA = 24 * 60 * 60 * 1000;

// Só entram no relatório os roteiros que o aluno já terminou
const STATUS_FINALIZADOS: StatusRoteiroAluno[] = ['respondido', 'enviado'];

// Formato de cada linha devolvida por comparar() (uma linha da tabela do relatório).
// Não é uma entidade nem um value object do DDD; só descreve os dados devolvidos.
export interface LinhaDoRelatorio extends Desempenho {
  turma: string;
}

// Compara o desempenho da turma atual em um roteiro com o das turmas passadas
export class ComparacaoService {
  private turmas: Classes;
  private roteiros: RoteiroList;
  private roteirosAlunos: RoteiroAlunoList;

  constructor(turmas: Classes, roteiros: RoteiroList, roteirosAlunos: RoteiroAlunoList) {
    this.turmas = turmas;
    this.roteiros = roteiros;
    this.roteirosAlunos = roteirosAlunos;
  }

  // As turmas vêm pelo id ("ESS-2026-2") e o roteiro pelo título
  comparar(turmaAtualId: string, tituloRoteiro: string, passadasIds: string[]): LinhaDoRelatorio[] {
    const turmaDoRelatorio = this.buscarTurma(turmaAtualId);
    const turmasPassadas = passadasIds.map(turmaId => this.buscarTurma(turmaId));

    // Só entram na média as turmas passadas que têm resultados nesse roteiro
    const desempenhosPassados = turmasPassadas
      .map(turma => this.desempenhoNoRoteiro(turma, tituloRoteiro))
      .filter((desempenho): desempenho is Desempenho => desempenho !== undefined);

    if (desempenhosPassados.length === 0) {
      throw new Error(MENSAGEM_DE_ERRO);
    }

    const linhas: LinhaDoRelatorio[] = [];

    // Se a turma atual ainda não tem resultados, mostra só a média das passadas
    const desempenhoAtual = this.desempenhoNoRoteiro(turmaDoRelatorio, tituloRoteiro);
    if (desempenhoAtual) {
      linhas.push({ turma: turmaDoRelatorio.getNome(), ...desempenhoAtual });
    }

    linhas.push({ turma: MEDIA_DAS_TURMAS_PASSADAS, ...this.calcularMediaDasPassadas(desempenhosPassados) });

    return linhas;
  }

  // Desempenho da turma no roteiro, ou undefined se ela não tem resultados nele
  private desempenhoNoRoteiro(turma: Class, tituloRoteiro: string): Desempenho | undefined {
    const roteiro = this.roteiros.findByTitulo(tituloRoteiro, turma.getClassId());
    if (!roteiro) {
      return undefined;
    }

    const respostasDoRoteiro = new RespostasDeRoteiro(roteiro);
    this.respostasFinalizadas(roteiro, turma)
      .map(respostaDoAluno => this.resultadoDoAluno(turma, roteiro, respostaDoAluno))
      .forEach(resultado => {
        if (resultado) {
          respostasDoRoteiro.addAvaliacao(resultado);
        }
      });

    return respostasDoRoteiro.temResultados() ? respostasDoRoteiro.calcularDesempenho() : undefined;
  }

  // Respostas dos alunos da turma nesse roteiro que já foram terminadas (respondidas ou enviadas)
  private respostasFinalizadas(roteiro: Roteiro, turma: Class): RoteiroAluno[] {
    return this.roteirosAlunos
      .getAll()
      .filter(ra => ra.getRoteiroId() === roteiro.id && ra.getTurmaId() === turma.getClassId())
      .filter(ra => STATUS_FINALIZADOS.includes(ra.getStatus()));
  }

  // Resultado de um aluno: acerto é nota >= NOTA_MINIMA_DE_ACERTO e o tempo de entrega
  // são os dias entre a abertura do roteiro e o envio.
  // Devolve undefined se a resposta ainda não pode entrar no relatório.
  private resultadoDoAluno(turma: Class, roteiro: Roteiro, respostaDoAluno: RoteiroAluno): RespostasDeAvaliacao | undefined {
    const aluno = turma.findEnrollmentByStudentCPF(respostaDoAluno.getCpfAluno())?.getStudent();
    const notas = roteiro.getQuestaoIds().map(id => respostaDoAluno.findResposta(id)?.getNota());
    const abertura = Date.parse(roteiro.getDataAbertura());
    const dataEnvio = respostaDoAluno.getDataEnvio();

    if (!aluno || !dataEnvio || Number.isNaN(abertura) || !todasCorrigidas(notas)) {
      return undefined;
    }

    const acertos = notas.filter(nota => nota >= NOTA_MINIMA_DE_ACERTO).length;
    const dias = Math.max(0, (dataEnvio.getTime() - abertura) / MILISSEGUNDOS_POR_DIA);
    return new RespostasDeAvaliacao(aluno, acertos, notas.length - acertos, arredondar(dias));
  }

  // Cada turma passada pesa igual: é a média das médias das turmas
  private calcularMediaDasPassadas(desempenhos: Desempenho[]): Desempenho {
    return {
      mediaAcertos: media(desempenhos.map(d => d.mediaAcertos)),
      mediaErros: media(desempenhos.map(d => d.mediaErros)),
      mediaTempoEntrega: media(desempenhos.map(d => d.mediaTempoEntrega))
    };
  }

  // Busca pelo id da turma (topic-year-semester), formato do contrato de roteiro
  private buscarTurma(turmaId: string): Class {
    const turma = this.turmas.findClassById(turmaId);
    if (!turma) {
      throw new Error(MENSAGEM_DE_ERRO);
    }
    return turma;
  }
}

// true se o roteiro tem questões e todas já têm nota
function todasCorrigidas(notas: (number | null | undefined)[]): notas is number[] {
  return notas.length > 0 && notas.every(nota => nota != null);
}