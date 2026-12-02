import { LinhaDoRelatorio } from '../types/RelatorioRoteiro';

const API_BASE_URL = 'http://localhost:3005';

class RelatorioRoteiroService {
  // As turmas vão pelo id, ex.: "ESS-2026-2", e o roteiro pelo título
  static async getRelatorio(turmaAtualId: string, roteiro: string, passadasIds: string[]): Promise<LinhaDoRelatorio[]> {
    const params = new URLSearchParams();
    params.append('turmaAtual', turmaAtualId);
    params.append('roteiro', roteiro);
    passadasIds.forEach(turmaId => params.append('passadas', turmaId));

    const response = await fetch(`${API_BASE_URL}/api/relatorio-roteiro?${params.toString()}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to fetch report');
    }

    return data;
  }
}

export default RelatorioRoteiroService;