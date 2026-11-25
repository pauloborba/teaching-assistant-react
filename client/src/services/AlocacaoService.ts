import {
  AlocacaoItem,
  Monitor,
  TipoAlocacaoAutomatica,
  VisaoTurmaAlocacoes,
} from '../types/Alocacao';

const API_BASE_URL = 'http://localhost:3005';

class AlocacaoService {
  static async listarMonitores(apenasDisponiveis = false): Promise<Monitor[]> {
    const query = apenasDisponiveis ? '?disponiveis=true' : '';
    const response = await fetch(`${API_BASE_URL}/api/monitores${query}`);
    if (!response.ok) {
      throw new Error('Falha ao carregar monitores');
    }
    return response.json();
  }

  static async listarAlocacoesDaTurma(classId: string): Promise<VisaoTurmaAlocacoes> {
    const response = await fetch(`${API_BASE_URL}/api/classes/${encodeURIComponent(classId)}/alocacoes`);
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || 'Falha ao carregar alocações da turma');
    }
    return response.json();
  }

  static async alocarManualmente(
    classId: string,
    studentCPF: string,
    monitorId: string
  ): Promise<AlocacaoItem> {
    const response = await fetch(
      `${API_BASE_URL}/api/classes/${encodeURIComponent(classId)}/alocacoes/manual`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentCPF, monitorId }),
      }
    );
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Erro ao alocar aluno manualmente');
    }
    return data;
  }

  static async alocarAutomaticamente(
    classId: string,
    tipo: TipoAlocacaoAutomatica
  ): Promise<AlocacaoItem[]> {
    const response = await fetch(
      `${API_BASE_URL}/api/classes/${encodeURIComponent(classId)}/alocacoes/automatica`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo }),
      }
    );
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Erro ao executar alocação automática');
    }
    return data;
  }

  static async transferirAlocacao(
    classId: string,
    studentCPF: string,
    novoMonitorId: string
  ): Promise<AlocacaoItem> {
    const response = await fetch(
      `${API_BASE_URL}/api/classes/${encodeURIComponent(classId)}/alocacoes/${encodeURIComponent(studentCPF)}/transferir`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ novoMonitorId }),
      }
    );
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Erro ao transferir alocação');
    }
    return data;
  }

  static async removerAlocacao(classId: string, studentCPF: string): Promise<void> {
    const response = await fetch(
      `${API_BASE_URL}/api/classes/${encodeURIComponent(classId)}/alocacoes/${encodeURIComponent(studentCPF)}`,
      { method: 'DELETE' }
    );
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || 'Erro ao remover alocação');
    }
  }
}

export default AlocacaoService;