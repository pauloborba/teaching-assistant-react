import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Exam } from '../types/Exam';
import { examPdfService } from '../services/ExamPdfService';
import { saveFile } from '../services/fileDownload';

export const PDF_MESSAGES = {
  noQuestions: 'Nenhuma questão selecionada',
  insufficientData: 'Dados insuficientes',
  failure: 'Falha ao gerar as provas'
};

type Feedback = { kind: 'error' | 'warning' | 'success'; text: string } | null;

interface Props {
  exam: Exam;
  onClose: () => void;
}

/**
 * Pop-up "Gerar PDF" de uma prova cadastrada: o professor informa o tipo e a
 * data da avaliação e a quantidade de alunos e baixa um ZIP com uma prova em
 * PDF por aluno (ordem própria de questões/alternativas e código único) e uma
 * planilha com os gabaritos.
 */
const ExamPdfDialog: React.FC<Props> = ({ exam, onClose }) => {
  const [evaluationType, setEvaluationType] = useState('');
  const [evaluationDate, setEvaluationDate] = useState('');
  const [studentCount, setStudentCount] = useState('');
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [generating, setGenerating] = useState(false);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    firstFieldRef.current?.focus();
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleEscape);
    };
  }, [onClose]);

  const generate = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    if (exam.questionCodes.length === 0) {
      setFeedback({ kind: 'error', text: PDF_MESSAGES.noQuestions });
      return;
    }
    const count = Number(studentCount);
    if (!evaluationType.trim() || !evaluationDate.trim() || studentCount.trim() === '' || !Number.isFinite(count)) {
      setFeedback({ kind: 'error', text: PDF_MESSAGES.insufficientData });
      return;
    }

    setGenerating(true);
    try {
      const result = await examPdfService.generatePdfs(exam.code, {
        evaluationType: evaluationType.trim(),
        evaluationDate: evaluationDate.trim(),
        studentCount: count
      });
      saveFile(result.blob, result.fileName);
      const done = `Arquivo gerado com ${count} ${count === 1 ? 'prova' : 'provas'} e 1 planilha de gabaritos.`;
      setFeedback(result.warning
        ? { kind: 'warning', text: `${result.warning}. ${done}` }
        : { kind: 'success', text: done });
    } catch (error) {
      setFeedback({ kind: 'error', text: error instanceof Error ? error.message : PDF_MESSAGES.failure });
    } finally {
      setGenerating(false);
    }
  };

  return createPortal(
    <div
      className="exl-modal-overlay"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="exl-modal exl-pdf-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="exl-pdf-title"
        data-testid="exam-pdf-dialog"
      >
        <header className="exl-modal-header">
          <div className="exl-modal-heading">
            <span className="exl-eyebrow">GERAR PDF</span>
            <h3 id="exl-pdf-title">{exam.name}</h3>
            <p>Gera uma prova individual por aluno e a planilha de gabaritos.</p>
          </div>
          <button type="button" className="exl-icon-close" onClick={onClose} aria-label="Fechar geração de PDF">
            <span aria-hidden="true">×</span>
          </button>
        </header>

        <form onSubmit={generate} noValidate>
          <div className="exl-modal-body">
            <p className="exl-pdf-info">
              Questões selecionadas: <strong>{exam.questionCodes.length}</strong>
            </p>

            <div className="form-group exl-pdf-field">
              <label htmlFor="evaluation-type">Tipo de Avaliação:</label>
              <input
                ref={firstFieldRef}
                id="evaluation-type"
                type="text"
                list="evaluation-types"
                placeholder="Ex.: Bimestral"
                value={evaluationType}
                onChange={e => setEvaluationType(e.target.value)}
              />
              <datalist id="evaluation-types">
                <option value="Bimestral" />
                <option value="Trimestral" />
                <option value="Semestral" />
              </datalist>
            </div>

            <div className="form-group exl-pdf-field">
              <label htmlFor="evaluation-date">Data de Avaliação:</label>
              <input
                id="evaluation-date"
                type="text"
                placeholder="dd/mm/aaaa"
                value={evaluationDate}
                onChange={e => setEvaluationDate(e.target.value)}
              />
            </div>

            <div className="form-group exl-pdf-field">
              <label htmlFor="student-count">Quantidade de Alunos:</label>
              <input
                id="student-count"
                type="number"
                min={1}
                value={studentCount}
                onChange={e => setStudentCount(e.target.value)}
              />
            </div>

            {feedback && (
              <div
                className={`exam-feedback exam-feedback-${feedback.kind}`}
                role={feedback.kind === 'error' ? 'alert' : 'status'}
                data-testid={`exam-${feedback.kind}`}
              >
                {feedback.text}
              </div>
            )}
          </div>

          <footer className="exl-modal-footer">
            <button type="button" className="exl-secondary-button" onClick={onClose}>Fechar</button>
            <button type="submit" className="exl-close-button" disabled={generating}>
              {generating ? 'Gerando...' : 'Gerar PDF'}
            </button>
          </footer>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default ExamPdfDialog;
