import { Roteiro } from './Roteiro';
import { RespostaQuestao } from './RespostaQuestao';
import { Questao } from './Questao';

export type StatusRoteiroAluno = 'em_andamento' | 'respondido' | 'enviado';

export const MENSAGEM_PRAZO_ENCERRADO = 'O prazo para responder este roteiro já se encerrou.';
export const MENSAGEM_ROTEIRO_JA_RESPONDIDO = 'Este roteiro já foi respondido.';
export const MENSAGEM_ROTEIRO_NAO_ABERTO = 'Este roteiro ainda não está aberto para respostas.';
export const MENSAGEM_QUESTAO_FORA_DO_ROTEIRO = 'A questão não pertence a este roteiro.';
export const MENSAGEM_QUESTOES_PENDENTES = 'Responda todas as questões antes de enviar o roteiro.';
export const MENSAGEM_ALTERNATIVA_INVALIDA = 'Escolha uma das alternativas da questão.';
export const MENSAGEM_IMAGEM_INVALIDA = 'Envie uma imagem PNG, JPG, GIF ou WEBP.';

export class RoteiroAluno {
  private readonly roteiroId: string;
  private readonly cpfAluno: string;
  private readonly turmaId: string;
  private status: StatusRoteiroAluno;
  private dataEnvio: Date | null;
  private respostas: RespostaQuestao[];

  constructor(
    roteiroId: string,
    cpfAluno: string,
    turmaId: string,
    status: StatusRoteiroAluno = 'em_andamento',
    dataEnvio: Date | null = null,
    respostas: RespostaQuestao[] = []
  ) {
    if (!roteiroId || !cpfAluno || !turmaId) {
      throw new Error('Roteiro, aluno e turma são obrigatórios');
    }
    if (!['em_andamento', 'respondido', 'enviado'].includes(status)) {
      throw new Error('Status de roteiro inválido');
    }
    this.roteiroId = roteiroId;
    this.cpfAluno = cpfAluno;
    this.turmaId = turmaId;
    this.status = status;
    this.dataEnvio = dataEnvio;
    this.respostas = [...respostas];
  }

  getRoteiroId(): string {
    return this.roteiroId;
  }

  getCpfAluno(): string {
    return this.cpfAluno;
  }

  getTurmaId(): string {
    return this.turmaId;
  }

  getStatus(): StatusRoteiroAluno {
    return this.status;
  }

  getDataEnvio(): Date | null {
    return this.dataEnvio;
  }

  getRespostas(): RespostaQuestao[] {
    return [...this.respostas];
  }

  findResposta(questaoId: string): RespostaQuestao | undefined {
    return this.respostas.find(r => r.getQuestaoId() === questaoId);
  }

  getQuantidadeRespondidas(): number {
    return this.respostas.filter(r => r.estaRespondida()).length;
  }

  // Grava a passagem do aluno por uma questão: soma o tempo ao que já estava registrado
  // e, se vier valor, guarda a resposta. Sem valor, mantém a resposta anterior (ou fica
  // como não respondida). Existe no máximo uma RespostaQuestao por questão: a nova
  // substitui a anterior. Nada é alterado se alguma validação falhar.
  salvarQuestao(roteiro: Roteiro, questao: Questao, tempo: number, agora: Date, valor?: string | null): RespostaQuestao {
    if (roteiro.getId() !== this.roteiroId) {
      throw new Error('Roteiro não corresponde a este progresso');
    }
    if (this.status === 'respondido') {
      throw new Error(MENSAGEM_ROTEIRO_JA_RESPONDIDO);
    }
    if (this.status === 'enviado' || roteiro.prazoEncerrado(agora)) {
      throw new Error(MENSAGEM_PRAZO_ENCERRADO);
    }
    if (roteiro.aindaNaoAbriu(agora)) {
      throw new Error(MENSAGEM_ROTEIRO_NAO_ABERTO);
    }
    if (!roteiro.getQuestaoIds().includes(questao.getId())) {
      throw new Error(MENSAGEM_QUESTAO_FORA_DO_ROTEIRO);
    }
    if (typeof tempo !== 'number' || !Number.isFinite(tempo) || tempo < 0) {
      throw new Error('Tempo de resposta deve ser um número não negativo');
    }

    const valorInformado = typeof valor === 'string' && valor.trim().length > 0 ? valor.trim() : null;

    // Múltipla escolha: o valor é o id de uma das alternativas da questão
    if (valorInformado !== null && questao.getTipo() === 'multipla') {
      const alternativas = questao.getAlternativas() ?? [];
      if (!alternativas.some(alternativa => alternativa.id === valorInformado)) {
        throw new Error(MENSAGEM_ALTERNATIVA_INVALIDA);
      }
    }

    // Imagem: o valor é o caminho do arquivo enviado, que precisa ser uma imagem
    if (valorInformado !== null && questao.getTipo() === 'imagem' && !/\.(png|jpe?g|gif|webp)$/i.test(valorInformado)) {
      throw new Error(MENSAGEM_IMAGEM_INVALIDA);
    }
    const indice = this.respostas.findIndex(r => r.getQuestaoId() === questao.getId());
    const anterior = indice >= 0 ? this.respostas[indice] : undefined;

    const nova = new RespostaQuestao(
      questao.getId(),
      valorInformado ?? anterior?.getValor() ?? null, // não apaga uma resposta já dada
      (anterior?.getTempo() ?? 0) + Math.round(tempo), // tempo acumulado, em segundos
      anterior?.getNota() ?? null
    );

    if (indice >= 0) {
      this.respostas[indice] = nova;
    } else {
      this.respostas.push(nova);
    }
    return nova;
  }

  // Conclui o roteiro: exige todas as questões respondidas e o prazo ainda aberto.
  // Marca como respondido e registra a data e a hora do envio.
  concluir(roteiro: Roteiro, agora: Date): void {
    if (roteiro.getId() !== this.roteiroId) {
      throw new Error('Roteiro não corresponde a este progresso');
    }
    if (this.status === 'respondido') {
      throw new Error(MENSAGEM_ROTEIRO_JA_RESPONDIDO);
    }
    if (this.status === 'enviado' || roteiro.prazoEncerrado(agora)) {
      throw new Error(MENSAGEM_PRAZO_ENCERRADO);
    }
    if (roteiro.aindaNaoAbriu(agora)) {
      throw new Error(MENSAGEM_ROTEIRO_NAO_ABERTO);
    }
    if (this.proximaQuestao(roteiro) !== undefined) {
      throw new Error(MENSAGEM_QUESTOES_PENDENTES);
    }

    this.status = 'respondido';
    this.dataEnvio = agora;
  }

  // Primeira questão, na ordem do roteiro, que ainda não foi respondida
  // (uma questão vista e não respondida também conta como pendente).
  // Devolve undefined quando todas as questões estão respondidas.
  proximaQuestao(roteiro: Roteiro): string | undefined {
    return roteiro.getQuestaoIds().find(questaoId => !this.findResposta(questaoId)?.estaRespondida());
  }

  // Envia o roteiro se o prazo acabou: as questões que o aluno nunca abriu entram como
  // não respondidas, com tempo 0, e a data de envio é o próprio prazo.
  // Devolve true se o roteiro foi enviado agora.
  enviarSePrazoAcabou(roteiro: Roteiro, agora: Date): boolean {
    if (roteiro.getId() !== this.roteiroId) {
      throw new Error('Roteiro não corresponde a este progresso');
    }
    if (this.status !== 'em_andamento' || !roteiro.prazoEncerrado(agora)) {
      return false;
    }

    roteiro.getQuestaoIds().forEach(questaoId => {
      if (!this.findResposta(questaoId)) {
        this.respostas.push(new RespostaQuestao(questaoId, null, 0));
      }
    });
    this.status = 'enviado';
    this.dataEnvio = new Date(roteiro.getPrazoEntrega());
    return true;
  }

  toJSON() {
    return {
      roteiroId: this.roteiroId,
      cpfAluno: this.cpfAluno,
      turmaId: this.turmaId,
      status: this.status,
      dataEnvio: this.dataEnvio ? this.dataEnvio.toISOString() : null,
      respostas: this.respostas.map(r => r.toJSON())
    };
  }

  static fromJSON(data: {
    roteiroId: string;
    cpfAluno: string;
    turmaId: string;
    status: StatusRoteiroAluno;
    dataEnvio?: string | null;
    respostas?: any[];
  }): RoteiroAluno {
    const respostas = data.respostas
      ? data.respostas.map((respostaData: any) => RespostaQuestao.fromJSON(respostaData))
      : [];
    return new RoteiroAluno(
      data.roteiroId,
      data.cpfAluno,
      data.turmaId,
      data.status,
      data.dataEnvio ? new Date(data.dataEnvio) : null,
      respostas
    );
  }
}