import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ExamList from '../components/ExamList';
import { examService } from '../services/ExamService';
import { examPdfService } from '../services/ExamPdfService';
import { saveFile } from '../services/fileDownload';
import { Exam } from '../types/Exam';

/** Cenários de GUI de features/GerarPdf.feature: botão "Gerar PDF" na aba "Provas criadas" (servidor simulado). */

jest.mock('../services/ExamService', () => ({ examService: { getAllExams: jest.fn(), getExamByCode: jest.fn() } }));
jest.mock('../services/ExamPdfService', () => ({ examPdfService: { generatePdfs: jest.fn() } }));
jest.mock('../services/fileDownload', () => ({ saveFile: jest.fn() }));

const getAllExams = examService.getAllExams as jest.Mock;
const generatePdfs = examPdfService.generatePdfs as jest.Mock;
const zip = new Blob(['zip'], { type: 'application/zip' });

const gitExam: Exam = { code: 'exam-git', name: 'Prova de Git', questionCodes: ['A', 'B', 'C'] };

type User = ReturnType<typeof userEvent.setup>;

const openDialog = async (user: User, code = 'exam-git') => {
  render(<ExamList />);
  await user.click(await screen.findByTestId(`gerar-pdf-${code}`));
  await screen.findByTestId('exam-pdf-dialog');
};

const fillEvaluation = async (user: User, type: string, date: string, count: string) => {
  if (type) await user.type(screen.getByLabelText('Tipo de Avaliação:'), type);
  if (date) await user.type(screen.getByLabelText('Data de Avaliação:'), date);
  if (count) await user.type(screen.getByLabelText('Quantidade de Alunos:'), count);
};

const clickGenerate = (user: User) => user.click(within(screen.getByTestId('exam-pdf-dialog')).getByRole('button', { name: 'Gerar PDF' }));

describe('Botão Gerar PDF (Provas criadas)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getAllExams.mockResolvedValue([gitExam, { code: 'exam-2', name: 'Prova de Testes', questionCodes: ['A'] }]);
    generatePdfs.mockResolvedValue({ blob: zip, fileName: 'provas_prova-de-git_bimestral_25-12-2026.zip' });
  });

  test('cada prova criada tem um botão "Gerar PDF" que abre o formulário com os campos vazios', async () => {
    const user = userEvent.setup();
    await openDialog(user);
    expect(screen.getByTestId('exam-pdf-dialog')).toHaveTextContent('Prova de Git');
    expect(screen.getByLabelText('Tipo de Avaliação:')).toHaveValue('');
    expect(screen.getByLabelText('Data de Avaliação:')).toHaveValue('');
    expect(screen.getByLabelText('Quantidade de Alunos:')).toHaveValue(null);
  });

  test('"Fechar" fecha o formulário sem gerar nada', async () => {
    const user = userEvent.setup();
    await openDialog(user);
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByTestId('exam-pdf-dialog')).not.toBeInTheDocument();
    expect(generatePdfs).not.toHaveBeenCalled();
  });

  describe('Gerar PDF', () => {
    test('sends the chosen exam and the data to the server and downloads the archive', async () => {
      const user = userEvent.setup();
      await openDialog(user);
      await fillEvaluation(user, 'Bimestral', '25/12/2026', '38');
      await clickGenerate(user);

      await waitFor(() =>
        expect(saveFile).toHaveBeenCalledWith(zip, 'provas_prova-de-git_bimestral_25-12-2026.zip')
      );
      expect(generatePdfs).toHaveBeenCalledWith('exam-git', {
        evaluationType: 'Bimestral',
        evaluationDate: '25/12/2026',
        studentCount: 38
      });
      expect(screen.getByTestId('exam-success')).toHaveTextContent('Arquivo gerado com 38 provas e 1 planilha de gabaritos.');
    });

    test('shows the warning, and still downloads the archive, when there are not enough combinations', async () => {
      const user = userEvent.setup();
      generatePdfs.mockResolvedValue({
        blob: zip,
        fileName: 'provas.zip',
        warning: 'Não há combinações suficientes para gerar 20 provas únicas'
      });
      await openDialog(user);
      await fillEvaluation(user, 'Bimestral', '01/12/2026', '20');
      await clickGenerate(user);

      expect(await screen.findByTestId('exam-warning')).toHaveTextContent(
        'Não há combinações suficientes para gerar 20 provas únicas'
      );
      expect(saveFile).toHaveBeenCalledTimes(1);
    });

    test('shows "Dados insuficientes" and generates nothing when type and date are empty', async () => {
      const user = userEvent.setup();
      await openDialog(user);
      await fillEvaluation(user, '', '', '20');
      await clickGenerate(user);

      expect(screen.getByRole('alert')).toHaveTextContent('Dados insuficientes');
      expect(generatePdfs).not.toHaveBeenCalled();
      expect(saveFile).not.toHaveBeenCalled();
    });

    test('mostra "Nenhuma questão selecionada" e não gera nada quando a prova não tem questões', async () => {
      const user = userEvent.setup();
      getAllExams.mockResolvedValue([{ code: 'vazia', name: 'Prova vazia', questionCodes: [] }]);
      await openDialog(user, 'vazia');
      await fillEvaluation(user, 'Bimestral', '25/12/2026', '20');
      await clickGenerate(user);

      expect(screen.getByRole('alert')).toHaveTextContent('Nenhuma questão selecionada');
      expect(generatePdfs).not.toHaveBeenCalled();
      expect(saveFile).not.toHaveBeenCalled();
    });

    test('shows the error reported by the server and downloads nothing', async () => {
      const user = userEvent.setup();
      generatePdfs.mockRejectedValue(new Error('Ocorreu uma falha na geração das provas'));
      await openDialog(user);
      await fillEvaluation(user, 'Bimestral', '25/12/2026', '10');
      await clickGenerate(user);

      expect(await screen.findByRole('alert')).toHaveTextContent('Ocorreu uma falha na geração das provas');
      expect(saveFile).not.toHaveBeenCalled();
    });
  });
});
