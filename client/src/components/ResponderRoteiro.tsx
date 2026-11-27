import React, { useState } from 'react';
import { RoteiroParaResponder, TipoQuestao } from '../types/RoteiroDoAluno';

interface ResponderRoteiroProps {
  dados: RoteiroParaResponder;
  onVoltar: () => void; // volta para "Meus Roteiros"
}

const TIPO_LABEL: Record<TipoQuestao, string> = {
  texto: 'Resposta em texto',
  multipla: 'Múltipla escolha',
  imagem: 'Imagem',
};

const formatarData = (iso: string): string => {
  const data = new Date(iso);
  return `${data.toLocaleDateString('pt-BR')} ${data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
};

// Página "Responder Roteiro": abre na próxima questão pendente do aluno
const ResponderRoteiro: React.FC<ResponderRoteiroProps> = ({ dados, onVoltar }) => {
  const { roteiro, questoes, proximaQuestaoId } = dados;

  const indiceInicial = Math.max(0, questoes.findIndex(q => q.id === proximaQuestaoId));
  const [indiceAtual] = useState<number>(indiceInicial);
  const questao = questoes[indiceAtual];

  return (
    <div className="responder-roteiro" data-testid="responder-roteiro">
      <div className="responder-roteiro-header">
        <div>
          <h2>{roteiro.titulo}</h2>
          <p className="responder-roteiro-detalhe">
            {roteiro.turma} · Prazo: {formatarData(roteiro.prazoEntrega)}
          </p>
        </div>
        <button type="button" onClick={onVoltar} data-testid="voltar-meus-roteiros">
          Voltar para Meus Roteiros
        </button>
      </div>

      {!questao ? (
        <div className="no-roteiros">Este roteiro não tem questões.</div>
      ) : (
        <div className="questao-atual" data-testid="questao-atual">
          <div className="questao-atual-topo">
            <span className="questao-numero" data-testid="questao-numero">
              Questão {indiceAtual + 1} de {questoes.length}
            </span>
            <span className="questao-tipo">{TIPO_LABEL[questao.tipo]}</span>
          </div>

          <h3 className="questao-titulo">{questao.titulo}</h3>
          <p className="questao-enunciado" data-testid="questao-enunciado">{questao.enunciado}</p>

          {questao.tipo === 'multipla' && questao.alternativas && (
            <ul className="questao-alternativas">
              {questao.alternativas.map(alternativa => (
                <li key={alternativa.id}>
                  <strong>{alternativa.id})</strong> {alternativa.texto}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

export default ResponderRoteiro;
