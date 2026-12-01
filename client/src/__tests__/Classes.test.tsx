import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Classes from '../components/Classes';
import { studentService } from '../services/StudentService';
import { classService } from '../services/ClassService';
import { enrollmentService } from '../services/EnrollmentService';
import { ana, bruno, softwareEngineering, databases } from '../test-support/fixtures';

jest.mock('../services/StudentService', () => ({ studentService: { getAllStudents: jest.fn() } }));
jest.mock('../services/ClassService', () => ({
  classService: { addClass: jest.fn(), updateClass: jest.fn(), deleteClass: jest.fn(), getClassReport: jest.fn() }
}));
jest.mock('../services/EnrollmentService', () => ({ enrollmentService: { enrollStudent: jest.fn() } }));

const renderClasses = async (classes = [softwareEngineering, databases]) => {
  const callbacks = { onClassAdded: jest.fn(), onClassUpdated: jest.fn(), onClassDeleted: jest.fn(), onError: jest.fn() };
  render(<Classes classes={classes} {...callbacks} />);
  // lets the component finish loading the students for the enrollment panel
  await act(async () => {});
  return callbacks;
};

describe('Classes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (studentService.getAllStudents as jest.Mock).mockResolvedValue([ana, bruno]);
  });

  test('lists the classes with their enrollment counts', async () => {
    await renderClasses();
    expect(screen.getByRole('heading', { name: 'Existing Classes (2)' })).toBeInTheDocument();
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('Software Engineering');
    expect(rows[0]).toHaveTextContent('1st Semester');
    expect(within(rows[0]).getAllByRole('cell')[3]).toHaveTextContent('1');
    expect(rows[1]).toHaveTextContent('2nd Semester');
    expect(within(rows[1]).getAllByRole('cell')[3]).toHaveTextContent('0');
  });

  test('keeps the individual report, comparison and correlation available together', async () => {
    const user = userEvent.setup();
    (classService.getClassReport as jest.Mock).mockResolvedValue({
      classId: softwareEngineering.id, topic: softwareEngineering.topic,
      semester: softwareEngineering.semester, year: softwareEngineering.year,
      totalEnrolled: 1, studentsAverage: 8,
      approvedCount: 1, inFinalCount: 0, approvedFinalCount: 0, notApprovedCount: 0,
      evaluationPerformance: [],
      students: [{ studentId: ana.cpf, name: ana.name, finalGrade: 8, status: 'APPROVED' }],
      generatedAt: '2026-11-20T14:30:00.000Z'
    });
    await renderClasses();
    expect(screen.getByRole('heading', { name: 'Comparação de Desempenho' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Correlações' })).toBeInTheDocument();
    await user.click(screen.getByTestId(`report-class-${softwareEngineering.id}`));
    const dialog = await screen.findByRole('dialog', { name: /Report of Software Engineering/ });
    expect(await within(dialog).findByText('Class Average')).toBeInTheDocument();
    expect(classService.getClassReport).toHaveBeenCalledWith(softwareEngineering.id);
    await user.click(within(dialog).getByRole('button', { name: 'Close report' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Comparação de Desempenho' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Correlações' })).toBeInTheDocument();
  });

  test('shows a hint when there are no classes', async () => {
    await renderClasses([]);
    expect(screen.getByText(/No classes created yet/)).toBeInTheDocument();
  });

  test('adds a class with the typed topic, year and semester and resets the form', async () => {
    const user = userEvent.setup();
    (classService.addClass as jest.Mock).mockResolvedValue(databases);
    const callbacks = await renderClasses();
    await user.type(screen.getByLabelText('Topic:'), 'Databases');
    await user.selectOptions(screen.getByLabelText('Year:'), '2024');
    await user.selectOptions(screen.getByLabelText('Semester:'), '2');
    await user.click(screen.getByRole('button', { name: 'Add Class' }));
    await waitFor(() => expect(callbacks.onClassAdded).toHaveBeenCalled());
    expect(classService.addClass).toHaveBeenCalledWith({ topic: 'Databases', semester: 2, year: 2024 });
    expect((screen.getByLabelText('Topic:') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Semester:') as HTMLSelectElement).value).toBe('1');
  });

  test('rejects a blank topic without calling the service', async () => {
    const user = userEvent.setup();
    const callbacks = await renderClasses();
    await user.type(screen.getByLabelText('Topic:'), '   ');
    await user.click(screen.getByRole('button', { name: 'Add Class' }));
    expect(callbacks.onError).toHaveBeenCalledWith('Topic is required');
    expect(classService.addClass).not.toHaveBeenCalled();
  });

  test('reports a failed creation', async () => {
    const user = userEvent.setup();
    (classService.addClass as jest.Mock).mockRejectedValue(new Error('Class with same topic, year, and semester already exists'));
    const callbacks = await renderClasses();
    await user.type(screen.getByLabelText('Topic:'), 'Databases');
    await user.click(screen.getByRole('button', { name: 'Add Class' }));
    await waitFor(() => expect(callbacks.onError).toHaveBeenCalledWith('Class with same topic, year, and semester already exists'));
  });

  test('Edit fills the form and Update Class sends the changes; Cancel resets it', async () => {
    const user = userEvent.setup();
    (classService.updateClass as jest.Mock).mockResolvedValue(softwareEngineering);
    const callbacks = await renderClasses();
    await user.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
    expect(screen.getByRole('heading', { name: 'Edit Class' })).toBeInTheDocument();
    expect((screen.getByLabelText('Topic:') as HTMLInputElement).value).toBe('Software Engineering');
    await user.selectOptions(screen.getByLabelText('Semester:'), '2');
    await user.click(screen.getByRole('button', { name: 'Update Class' }));
    await waitFor(() => expect(callbacks.onClassUpdated).toHaveBeenCalled());
    expect(classService.updateClass).toHaveBeenCalledWith('Software Engineering-2025-1', { topic: 'Software Engineering', semester: 2, year: 2025 });
    expect(screen.getByRole('heading', { name: 'Add New Class' })).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Edit' })[1]);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('heading', { name: 'Add New Class' })).toBeInTheDocument();
    expect((screen.getByLabelText('Topic:') as HTMLInputElement).value).toBe('');
  });

  test('Delete asks for confirmation, deletes and notifies', async () => {
    const user = userEvent.setup();
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
    (classService.deleteClass as jest.Mock).mockResolvedValue(undefined);
    const callbacks = await renderClasses();
    await user.click(screen.getAllByRole('button', { name: 'Delete' })[1]);
    expect(confirm).toHaveBeenCalledWith('Are you sure you want to delete the class "Databases (2024/2)"?');
    await waitFor(() => expect(callbacks.onClassDeleted).toHaveBeenCalled());
    expect(classService.deleteClass).toHaveBeenCalledWith('Databases-2024-2');
    confirm.mockRestore();
  });

  test('the enrollment panel lists enrolled and available students and enrolls the selected ones', async () => {
    const user = userEvent.setup();
    (enrollmentService.enrollStudent as jest.Mock).mockResolvedValue({});
    const callbacks = await renderClasses();
    await user.click(screen.getAllByRole('button', { name: 'Enroll' })[0]);
    expect(screen.getByRole('heading', { name: 'Enroll Students in Software Engineering' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Currently Enrolled (1):' })).toBeInTheDocument();
    expect(screen.getByText('Ana Lima')).toHaveClass('enrolled-badge');
    expect(screen.getByRole('heading', { name: 'Available Students (1):' })).toBeInTheDocument();
    const modal = screen
      .getByRole('heading', { name: 'Enroll Students in Software Engineering' })
      .closest<HTMLElement>('.enrollment-modal');

    if (!modal) {
      throw new Error('Enrollment modal not found');
    }

    const panel = within(modal);

    const enrollButton = panel.getByRole('button', { name: 'Enroll 0 Students' });
    expect(enrollButton).toBeDisabled();

    await user.click(panel.getByRole('button', { name: 'Select All' }));
    expect(panel.getByRole('checkbox')).toBeChecked();

    await user.click(panel.getByRole('button', { name: 'Select None' }));
    expect(panel.getByRole('checkbox')).not.toBeChecked();
    await user.click(panel.getByText('Bruno Melo'));
    await user.click(panel.getByRole('button', { name: 'Enroll 1 Student' }));
    await waitFor(() => expect(callbacks.onClassUpdated).toHaveBeenCalled());
    expect(enrollmentService.enrollStudent).toHaveBeenCalledWith('Software Engineering-2025-1', '987.654.321-00');
    expect(callbacks.onError).toHaveBeenLastCalledWith('');
    expect(screen.queryByRole('heading', { name: /Enroll Students in/ })).not.toBeInTheDocument();
  });

  test('the enrollment panel says so when every student is already enrolled, and can be closed', async () => {
    const user = userEvent.setup();
    (studentService.getAllStudents as jest.Mock).mockResolvedValue([ana]);
    await renderClasses();
    await user.click(screen.getAllByRole('button', { name: 'Enroll' })[0]);
    expect(screen.getByText('All registered students are already enrolled in this class')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Select All' })).toBeDisabled();
    await user.click(screen.getByTitle('Close'));
    expect(screen.queryByRole('heading', { name: /Enroll Students in/ })).not.toBeInTheDocument();
  });
});
