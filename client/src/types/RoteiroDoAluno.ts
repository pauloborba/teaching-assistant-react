export type SituacaoRoteiro =
  | 'em_andamento'
  | 'respondido'
  | 'enviado'
  | 'nao_iniciado'
  | 'ainda_nao_aberto'
  | 'prazo_encerrado';

export interface RoteiroDoAluno {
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

export const SITUACAO_LABEL: Record<SituacaoRoteiro, string> = {
  em_andamento: 'Em andamento',
  respondido: 'Respondido',
  enviado: 'Enviado',
  nao_iniciado: 'Não iniciado',
  ainda_nao_aberto: 'Ainda não aberto',
  prazo_encerrado: 'Prazo encerrado'
};

// ----- Página "Responder Roteiro" (POST /api/students/:cpf/roteiros/:id/abrir) -----

export type TipoQuestao = 'texto' | 'multipla' | 'imagem';

export interface QuestaoParaResponder {
  id: string;
  titulo: string;
  enunciado: string;
  tipo: TipoQuestao;
  alternativas: { id: string; texto: string }[] | null;
}

export interface RespostaDoAluno {
  questaoId: string;
  valor: string | null;
  tempo: number; // segundos acumulados
  status: 'respondida' | 'nao_respondida';
  nota: number | null;
}

export interface RoteiroParaResponder {
  roteiro: {
    id: string;
    titulo: string;
    descricao: string;
    prazoEntrega: string;
    turmaId: string;
    turma: string;
  };
  questoes: QuestaoParaResponder[];
  progresso: {
    roteiroId: string;
    cpfAluno: string;
    turmaId: string;
    status: 'em_andamento' | 'respondido' | 'enviado';
    dataEnvio: string | null;
    respostas: RespostaDoAluno[];
  };
  proximaQuestaoId: string | null;
}

// Resposta de PUT /api/students/:cpf/roteiros/:id/questoes/:questaoId
export interface ResultadoSalvarQuestao {
  progresso: RoteiroParaResponder['progresso'];
  proximaQuestaoId: string | null;
}
