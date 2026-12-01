import { Classes } from './Classes';
import { Class } from './Class';
import { Roteiro } from './Roteiro';
import { RoteiroList } from './RoteiroList';
import { RoteiroAlunoList } from './RoteiroAlunoList';
import {
  RoteiroAluno,
  MENSAGEM_PRAZO_ENCERRADO,
  MENSAGEM_ROTEIRO_JA_RESPONDIDO,
  MENSAGEM_ROTEIRO_NAO_ABERTO,
} from './RoteiroAluno';
import { QuestaoList } from './QuestaoList';
import { Alternativa, TipoQuestao } from './Questao';

export type SituacaoRoteiro =
  | 'em_andamento'
  | 'respondido'
  | 'enviado'
  | 'nao_iniciado'
  | 'ainda_nao_aberto'
  | 'prazo_encerrado';

export interface RoteiroDoAlunoResumo {
  id: string;
  titulo: string;
  descricao: string;
  dataAbertura: string;
  prazoEntrega: string;
  turmaId: string;
  turma: string;
  totalQuestoes: number;
  questoesRespondidas: number;
  situacao: SituacaoRoteiro;
  disponivel: boolean;
  dataEnvio: string | null; // quando o roteiro foi respondido ou enviado
}

export interface ResultadoListagem {
  roteiros: RoteiroDoAlunoResumo[];
  houveAlteracao: boolean; 
}

// Mensagens de erro de abrirOuRetomar (o server.ts usa para escolher o status HTTP)
export const MENSAGEM_ROTEIRO_NAO_ENCONTRADO = 'Roteiro não encontrado';
export const MENSAGEM_ALUNO_FORA_DA_TURMA = 'Você não está matriculado na turma deste roteiro.';
export const MENSAGEM_ROTEIRO_NAO_INICIADO = 'Abra o roteiro antes de responder as questões.';
export const MENSAGEM_QUESTAO_NAO_ENCONTRADA = 'Questão não encontrada';
export {
  MENSAGEM_PRAZO_ENCERRADO,
  MENSAGEM_ROTEIRO_JA_RESPONDIDO,
  MENSAGEM_ROTEIRO_NAO_ABERTO,
} from './RoteiroAluno';

// Formato devolvido por abrirOuRetomar(): o que a página "Responder Roteiro" precisa.
// Não é uma entidade nem um value object; só descreve os dados devolvidos.
export interface QuestaoParaResponder {
  id: string;
  titulo: string;
  enunciado: string;
  tipo: TipoQuestao;
  alternativas: Alternativa[] | null;
}

export interface RoteiroParaResponder {
  roteiro: { id: string; titulo: string; descricao: string; prazoEntrega: string; turmaId: string; turma: string };
  questoes: QuestaoParaResponder[];
  progresso: ReturnType<RoteiroAluno['toJSON']>;
  proximaQuestaoId: string | null;
}

export interface ResultadoSalvarQuestao {
  progresso: ReturnType<RoteiroAluno['toJSON']>;
  proximaQuestaoId: string | null;
}

export interface ResultadoAbertura {
  dados: RoteiroParaResponder;
  houveAlteracao: boolean; // true quando o progresso foi criado ou enviado automaticamente
}


export class RoteiroAlunoService {
  constructor(
    private readonly roteiros: RoteiroList,
    private readonly roteirosAlunos: RoteiroAlunoList,
    private readonly turmas: Classes,
    private readonly questoes: QuestaoList
  ) {}

  // Grava a resposta e/ou o tempo do aluno em uma questão do roteiro
  salvarQuestao(
    roteiroId: string,
    cpf: string,
    questaoId: string,
    tempo: number,
    agora: Date,
    valor?: string | null
  ): ResultadoSalvarQuestao {
    const roteiro = this.roteiros.findById(roteiroId);
    if (!roteiro) {
      throw new Error(MENSAGEM_ROTEIRO_NAO_ENCONTRADO);
    }

    const progresso = this.roteirosAlunos.findBy(roteiroId, cpf);
    if (!progresso) {
      throw new Error(MENSAGEM_ROTEIRO_NAO_INICIADO);
    }

    const questao = this.questoes.findById(questaoId);
    if (!questao) {
      throw new Error(MENSAGEM_QUESTAO_NAO_ENCONTRADA);
    }

    RoteiroAlunoService.comEnvioAutomatico(progresso, roteiro, agora, () =>
      progresso.salvarQuestao(roteiro, questao, tempo, agora, valor)
    );

    return {
      progresso: progresso.toJSON(),
      proximaQuestaoId: progresso.proximaQuestao(roteiro) ?? null,
    };
  }

  // Envia (conclui) o roteiro do aluno depois que todas as questões foram respondidas
  enviarRoteiro(roteiroId: string, cpf: string, agora: Date): ReturnType<RoteiroAluno['toJSON']> {
    const roteiro = this.roteiros.findById(roteiroId);
    if (!roteiro) {
      throw new Error(MENSAGEM_ROTEIRO_NAO_ENCONTRADO);
    }

    const progresso = this.roteirosAlunos.findBy(roteiroId, cpf);
    if (!progresso) {
      throw new Error(MENSAGEM_ROTEIRO_NAO_INICIADO);
    }

    RoteiroAlunoService.comEnvioAutomatico(progresso, roteiro, agora, () => progresso.concluir(roteiro, agora));
    return progresso.toJSON();
  }

  // Abre o roteiro para o aluno responder ou retoma de onde ele parou.
  // Na primeira vez cria o RoteiroAluno; nas seguintes, reaproveita o progresso gravado.
  abrirOuRetomar(roteiroId: string, cpf: string, agora: Date): ResultadoAbertura {
    const roteiro = this.roteiros.findById(roteiroId);
    if (!roteiro) {
      throw new Error(MENSAGEM_ROTEIRO_NAO_ENCONTRADO);
    }

    const turma = this.turmas
      .getAllClasses()
      .find(t => roteiro.usadoPelaTurma(t.getClassId()) && t.findEnrollmentByStudentCPF(cpf) !== undefined);
    if (!turma) {
      throw new Error(MENSAGEM_ALUNO_FORA_DA_TURMA);
    }

    let progresso = this.roteirosAlunos.findBy(roteiroId, cpf);
    const enviadoAgora = progresso ? progresso.enviarSePrazoAcabou(roteiro, agora) : false;

    if (roteiro.aindaNaoAbriu(agora)) {
      throw new Error(MENSAGEM_ROTEIRO_NAO_ABERTO);
    }
    if (progresso?.getStatus() === 'respondido') {
      throw new Error(MENSAGEM_ROTEIRO_JA_RESPONDIDO);
    }
    if (roteiro.prazoEncerrado(agora) || progresso?.getStatus() === 'enviado') {
      // O envio automático, se aconteceu, precisa ser gravado mesmo com o erro
      if (enviadoAgora) {
        throw Object.assign(new Error(MENSAGEM_PRAZO_ENCERRADO), { houveAlteracao: true });
      }
      throw new Error(MENSAGEM_PRAZO_ENCERRADO);
    }

    let criado = false;
    if (!progresso) {
      progresso = this.roteirosAlunos.add(new RoteiroAluno(roteiroId, cpf, turma.getClassId()));
      criado = true;
    }

    const turmaDoProgresso =
      this.turmas.findClassById(progresso.getTurmaId()) ?? turma;

    return {
      houveAlteracao: criado,
      dados: {
        roteiro: {
          id: roteiro.id,
          titulo: roteiro.getTitulo(),
          descricao: roteiro.getDescricao(),
          prazoEntrega: roteiro.getPrazoEntrega(),
          turmaId: turmaDoProgresso.getClassId(),
          turma: RoteiroAlunoService.nomeDaTurma(turmaDoProgresso),
        },
        questoes: roteiro.getQuestaoIds().map(id => {
          const questao = this.questoes.findById(id);
          return {
            id,
            titulo: questao ? questao.getTitulo() : id,
            enunciado: questao ? questao.getEnunciado() : '',
            tipo: questao ? questao.getTipo() : 'texto',
            alternativas: questao ? questao.getAlternativas() : null,
          };
        }),
        progresso: progresso.toJSON(),
        proximaQuestaoId: progresso.proximaQuestao(roteiro) ?? null,
      },
    };
  }

  listarRoteirosDoAluno(cpf: string, agora: Date): ResultadoListagem {
    const turmasDoAluno = this.turmas
      .getAllClasses()
      .filter(turma => turma.findEnrollmentByStudentCPF(cpf) !== undefined);
    const idsTurmasDoAluno = turmasDoAluno.map(turma => turma.getClassId());

    let houveAlteracao = false;

    const roteiros = this.roteiros
      .getAll()
      .filter(roteiro => roteiro.getTurmaIds().some(id => idsTurmasDoAluno.includes(id)))
      .map(roteiro => {
        const progresso = this.roteirosAlunos.findBy(roteiro.getId(), cpf);

        if (progresso && progresso.enviarSePrazoAcabou(roteiro, agora)) {
          houveAlteracao = true;
        }

        const turmaId = progresso
          ? progresso.getTurmaId()
          : roteiro.getTurmaIds().find(id => idsTurmasDoAluno.includes(id))!;
        const turma = turmasDoAluno.find(t => t.getClassId() === turmaId);

        const situacao: SituacaoRoteiro = progresso
          ? progresso.getStatus()
          : this.situacaoSemProgresso(roteiro, agora);

        return {
          id: roteiro.getId(),
          titulo: roteiro.getTitulo(),
          descricao: roteiro.getDescricao(),
          dataAbertura: roteiro.getDataAbertura(),
          prazoEntrega: roteiro.getPrazoEntrega(),
          turmaId,
          turma: turma ? RoteiroAlunoService.nomeDaTurma(turma) : turmaId,
          totalQuestoes: roteiro.getTotalQuestoes(),
          questoesRespondidas: progresso ? progresso.getQuantidadeRespondidas() : 0,
          situacao,
          disponivel: roteiro.aberto(agora) && (situacao === 'nao_iniciado' || situacao === 'em_andamento'),
          dataEnvio: progresso?.getDataEnvio()?.toISOString() ?? null
        };
      })
      .sort((a, b) => a.prazoEntrega.localeCompare(b.prazoEntrega));

    return { roteiros, houveAlteracao };
  }

  private situacaoSemProgresso(roteiro: Roteiro, agora: Date): SituacaoRoteiro {
    if (roteiro.aindaNaoAbriu(agora)) return 'ainda_nao_aberto';
    if (roteiro.prazoEncerrado(agora)) return 'prazo_encerrado';
    return 'nao_iniciado';
  }

  // Antes de alterar o progresso, aplica o envio automático se o prazo acabou.
  // Se a ação for recusada depois disso (ex.: prazo encerrado), o erro leva houveAlteracao,
  // para que o envio automático seja gravado mesmo assim.
  private static comEnvioAutomatico<T>(progresso: RoteiroAluno, roteiro: Roteiro, agora: Date, acao: () => T): T {
    const enviadoAgora = progresso.enviarSePrazoAcabou(roteiro, agora);
    try {
      return acao();
    } catch (error) {
      if (enviadoAgora) {
        Object.assign(error as Error, { houveAlteracao: true });
      }
      throw error;
    }
  }

  static nomeDaTurma(turma: Class): string {
    return `${turma.getTopic()} - ${turma.getYear()}.${turma.getSemester()}`;
  }
}