import { RoteiroDoAluno, RoteiroParaResponder, ResultadoSalvarQuestao } from '../types/RoteiroDoAluno';

const API_BASE_URL = 'http://localhost:3005';

// Erro devolvido pelas rotas de responder roteiros. prazoEncerrado indica que o prazo acabou
// (e o roteiro foi enviado automaticamente): a página leva o aluno de volta a "Meus Roteiros".
export type ErroDoRoteiro = Error & { prazoEncerrado?: boolean };

const erroDaApi = (errorData: { error?: string; prazoEncerrado?: boolean }, mensagemPadrao: string): ErroDoRoteiro =>
  Object.assign(new Error(errorData.error || mensagemPadrao), { prazoEncerrado: !!errorData.prazoEncerrado });

class RoteiroAlunoService {
  // Endereço de uma imagem enviada como resposta (o valor gravado é o caminho no servidor)
  static urlDaImagem(caminho: string): string {
    return `${API_BASE_URL}/${caminho}`;
  }

  // Grava uma imagem como resposta, junto com o tempo gasto na questão (em segundos)
  static async salvarImagem(
    cpf: string,
    roteiroId: string,
    questaoId: string,
    tempo: number,
    imagem: File
  ): Promise<ResultadoSalvarQuestao> {
    try {
      const formData = new FormData();
      formData.append('imagem', imagem);
      formData.append('tempo', String(tempo));

      const response = await fetch(
        `${API_BASE_URL}/api/students/${encodeURIComponent(cpf)}/roteiros/${encodeURIComponent(roteiroId)}/questoes/${encodeURIComponent(questaoId)}/imagem`,
        { method: 'POST', body: formData }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw erroDaApi(errorData, 'Failed to upload image');
      }

      return response.json();
    } catch (error) {
      console.error('Error uploading image:', error);
      throw error;
    }
  }

  
  static async getRoteirosDoAluno(cpf: string): Promise<RoteiroDoAluno[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/students/${encodeURIComponent(cpf)}/roteiros`);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch roteiros');
      }

      return response.json();
    } catch (error) {
      console.error('Error fetching roteiros:', error);
      throw error;
    }
  }

  // Abre o roteiro para responder (ou retoma de onde o aluno parou)
  static async abrirRoteiro(cpf: string, roteiroId: string): Promise<RoteiroParaResponder> {
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/students/${encodeURIComponent(cpf)}/roteiros/${encodeURIComponent(roteiroId)}/abrir`,
        { method: 'POST' }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw erroDaApi(errorData, 'Failed to open roteiro');
      }

      return response.json();
    } catch (error) {
      console.error('Error opening roteiro:', error);
      throw error;
    }
  }

  // Grava o tempo gasto na questão (em segundos) e, se houver, a resposta
  static async salvarQuestao(
    cpf: string,
    roteiroId: string,
    questaoId: string,
    tempo: number,
    valor?: string | null
  ): Promise<ResultadoSalvarQuestao> {
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/students/${encodeURIComponent(cpf)}/roteiros/${encodeURIComponent(roteiroId)}/questoes/${encodeURIComponent(questaoId)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tempo, valor }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw erroDaApi(errorData, 'Failed to save answer');
      }

      return response.json();
    } catch (error) {
      console.error('Error saving answer:', error);
      throw error;
    }
  }

  // Envia (conclui) o roteiro depois que todas as questões foram respondidas
  static async enviarRoteiro(cpf: string, roteiroId: string): Promise<RoteiroParaResponder['progresso']> {
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/students/${encodeURIComponent(cpf)}/roteiros/${encodeURIComponent(roteiroId)}/enviar`,
        { method: 'POST' }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw erroDaApi(errorData, 'Failed to send roteiro');
      }

      return response.json();
    } catch (error) {
      console.error('Error sending roteiro:', error);
      throw error;
    }
  }
}

export default RoteiroAlunoService;