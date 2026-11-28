import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ImportGradeComponent } from '../components/ImportGrade';
import { gradeImportService } from '../services/GradeImportService';

jest.mock('../services/GradeImportService', () => ({ gradeImportService: { importGrades: jest.fn() } }));

const importGrades = gradeImportService.importGrades as jest.Mock;
const spreadsheet = () => new File(['cpf,Design\n123,8'], 'notas.csv', { type: 'text/csv' });
const fileInput = () => screen.getByLabelText('Spreadsheet (.csv)');
const submit = () => screen.getByRole('button', { name: /Fill table|Importing/ });

describe('ImportGradeComponent', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('only allows importing once a file is chosen', async () => {
    const user = userEvent.setup();
    render(<ImportGradeComponent classID="ESS-2026-1" />);
    expect(submit()).toBeDisabled();

    await user.upload(fileInput(), spreadsheet());

    expect(submit()).toBeEnabled();
  });

  test('does not allow importing without a class', async () => {
    const user = userEvent.setup();
    render(<ImportGradeComponent classID="" />);
    await user.upload(fileInput(), spreadsheet());
    expect(submit()).toBeDisabled();
  });

  test('sends the file for the class, confirms the import and tells the page to reload', async () => {
    const user = userEvent.setup();
    const onImported = jest.fn();
    importGrades.mockResolvedValue({ gradesImported: 4, studentsUpdated: 2 });
    render(<ImportGradeComponent classID="ESS-2026-1" onImported={onImported} />);
    const file = spreadsheet();

    await user.upload(fileInput(), file);
    await user.click(submit());

    expect(await screen.findByRole('status')).toHaveTextContent('Import completed: 4 grade(s) for 2 student(s).');
    expect(importGrades).toHaveBeenCalledWith('ESS-2026-1', file);
    expect(onImported).toHaveBeenCalledTimes(1);
    expect(submit()).toBeDisabled();
  });

  test('shows the message of the server when the import is refused, and does not reload the page', async () => {
    const user = userEvent.setup();
    const onImported = jest.fn();
    importGrades.mockRejectedValue(new Error('Nothing was imported because the spreadsheet has problems'));
    render(<ImportGradeComponent classID="ESS-2026-1" onImported={onImported} />);

    await user.upload(fileInput(), spreadsheet());
    await user.click(submit());

    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing was imported because the spreadsheet has problems');
    expect(onImported).not.toHaveBeenCalled();
    expect(submit()).toBeEnabled();
  });

  test('blocks a second import while one is under way', async () => {
    const user = userEvent.setup();
    let finish: (value: unknown) => void = () => {};
    importGrades.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    render(<ImportGradeComponent classID="ESS-2026-1" />);

    await user.upload(fileInput(), spreadsheet());
    await user.click(submit());

    expect(submit()).toBeDisabled();
    expect(submit()).toHaveTextContent('Importing...');

    await act(async () => { finish({ gradesImported: 1, studentsUpdated: 1 }); });
    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument());
  });

  test('forgets the result when another class is selected', async () => {
    const user = userEvent.setup();
    importGrades.mockResolvedValue({ gradesImported: 1, studentsUpdated: 1 });
    const { rerender } = render(<ImportGradeComponent classID="ESS-2026-1" />);
    await user.upload(fileInput(), spreadsheet());
    await user.click(submit());
    await screen.findByRole('status');

    rerender(<ImportGradeComponent classID="Databases-2024-2" />);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
