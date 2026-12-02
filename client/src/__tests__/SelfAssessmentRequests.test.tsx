import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SelfAssessmentRequests from '../components/SelfAssessmentRequests';
import { classService } from '../services/ClassService';
import { selfAssessmentRequestService } from '../services/SelfAssessmentRequestService';
import { SelfAssessmentStatusReport } from '../types/SelfAssessmentStatus';
import { ana, bruno, softwareEngineering } from '../test-support/fixtures';

jest.mock('../services/ClassService', () => ({
  classService: { getAllClasses: jest.fn() }
}));
jest.mock('../services/SelfAssessmentRequestService', () => ({
  selfAssessmentRequestService: { request: jest.fn(), remind: jest.fn(), getStatus: jest.fn() }
}));

/**
 * Class (unit) tests of the "Self-assessment requests" page: the services are
 * mocked, so only the page's own behavior is checked.
 */

const getAllClasses = classService.getAllClasses as jest.Mock;
const requestSelfAssessment = selfAssessmentRequestService.request as jest.Mock;
const remind = selfAssessmentRequestService.remind as jest.Mock;
const getStatus = selfAssessmentRequestService.getStatus as jest.Mock;
const CLASS_ID = softwareEngineering.id;

const status = (overrides: Partial<SelfAssessmentStatusReport> = {}): SelfAssessmentStatusReport => ({
  request: { deadline: '2026-10-20', sentDate: '2026-10-08' },
  students: [
    { student: ana, status: 'Completed', goalsGraded: 6, lastReminder: null },
    { student: bruno, status: 'Pending', goalsGraded: 2, lastReminder: '2026-10-15' }
  ],
  ...overrides
});

const rows = () =>
  within(screen.getByTestId('self-assessment-status')).getAllByRole('row').slice(1).map(row =>
    within(row).getAllByRole('cell').map(cell => cell.textContent));

/** Renders the page and selects the class, waiting for its status. */
async function openClass() {
  const user = userEvent.setup();
  render(<SelfAssessmentRequests />);
  await screen.findByRole('option', { name: 'Software Engineering (2025/1)' });
  await user.selectOptions(screen.getByTestId('self-assessment-requests-class-select'), CLASS_ID);
  await screen.findByTestId('self-assessment-status');
  return user;
}

describe('SelfAssessmentRequests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getAllClasses.mockResolvedValue([softwareEngineering]);
    getStatus.mockResolvedValue(status());
  });

  test('shows nothing of a class until one is selected', async () => {
    render(<SelfAssessmentRequests />);
    await screen.findByRole('option', { name: 'Software Engineering (2025/1)' });
    expect(screen.queryByTestId('self-assessment-status')).not.toBeInTheDocument();
    expect(getStatus).not.toHaveBeenCalled();
  });

  test('shows the deadline and, for each student, the status, the goals graded and the last reminder', async () => {
    await openClass();
    expect(getStatus).toHaveBeenCalledWith(CLASS_ID);
    expect(screen.getByTestId('self-assessment-deadline')).toHaveTextContent('20/10/2026');
    expect(rows()).toEqual([
      ['Ana Lima', 'Completed', '6 of 6', ''],
      ['Bruno Melo', 'Pending', '2 of 6', '15/10/2026']
    ]);
    expect(screen.getByTestId('completed-count')).toHaveTextContent('1');
    expect(screen.getByTestId('student-count')).toHaveTextContent('2');
  });

  test('filters the students by status, while the summary still counts the whole class', async () => {
    const user = await openClass();
    const filter = screen.getByTestId('self-assessment-status-filter');
    await user.selectOptions(filter, 'Pending');
    expect(rows()).toEqual([['Bruno Melo', 'Pending', '2 of 6', '15/10/2026']]);
    await user.selectOptions(filter, 'Completed');
    expect(rows()).toEqual([['Ana Lima', 'Completed', '6 of 6', '']]);
    expect(screen.getByTestId('completed-count')).toHaveTextContent('1');
    expect(screen.getByTestId('student-count')).toHaveTextContent('2');
    await user.selectOptions(filter, '');
    expect(rows()).toHaveLength(2);
  });

  test('lists the students "Not submitted" and filters by that status', async () => {
    getStatus.mockResolvedValue(status({
      students: [
        { student: ana, status: 'Completed', goalsGraded: 6, lastReminder: null },
        { student: bruno, status: 'Not submitted', goalsGraded: 2, lastReminder: '2026-10-15' }
      ]
    }));
    const user = await openClass();
    expect(rows().map(row => row[1])).toEqual(['Completed', 'Not submitted']);
    await user.selectOptions(screen.getByTestId('self-assessment-status-filter'), 'Not submitted');
    expect(rows()).toEqual([['Bruno Melo', 'Not submitted', '2 of 6', '15/10/2026']]);
  });

  test('selecting another class shows all its students again', async () => {
    const user = await openClass();
    await user.selectOptions(screen.getByTestId('self-assessment-status-filter'), 'Pending');
    await user.selectOptions(screen.getByTestId('self-assessment-requests-class-select'), '');
    await user.selectOptions(screen.getByTestId('self-assessment-requests-class-select'), CLASS_ID);
    await screen.findByTestId('self-assessment-status');
    expect(screen.getByTestId('self-assessment-status-filter')).toHaveValue('');
    expect(rows()).toHaveLength(2);
  });

  test('tells when the self-assessment of the class was not requested, and offers no reminder', async () => {
    getStatus.mockResolvedValue(status({ request: null }));
    await openClass();
    expect(screen.getByTestId('info-message')).toHaveTextContent('The self-assessment of the class was not requested yet');
    expect(screen.queryByTestId('self-assessment-deadline')).not.toBeInTheDocument();
    expect(screen.getByTestId('send-self-assessment-reminder')).toBeDisabled();
  });

  test('requests the self-assessment with the deadline typed dd/mm/yyyy, then shows what the server keeps', async () => {
    getStatus.mockResolvedValueOnce(status({ request: null }));
    requestSelfAssessment.mockResolvedValue({ deadline: '2026-10-20', sentDate: '2026-10-19', notifiedStudents: 3 });
    const user = await openClass();
    await user.type(screen.getByTestId('self-assessment-deadline-input'), '20/10/2026');
    await user.click(screen.getByTestId('request-self-assessment'));
    expect(await screen.findByTestId('confirmation-message')).toHaveTextContent('Self-assessment requested from 3 students');
    expect(requestSelfAssessment).toHaveBeenCalledWith(CLASS_ID, '2026-10-20');
    expect(getStatus).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('self-assessment-deadline')).toHaveTextContent('20/10/2026');
    expect(screen.getByTestId('self-assessment-deadline-input')).toHaveValue('');
  });

  test('says "student" when a single student is notified or reminded', async () => {
    requestSelfAssessment.mockResolvedValue({ deadline: '2026-10-20', sentDate: '2026-10-19', notifiedStudents: 1 });
    remind.mockResolvedValue({ remindedStudents: 1 });
    const user = await openClass();
    await user.type(screen.getByTestId('self-assessment-deadline-input'), '20/10/2026');
    await user.click(screen.getByTestId('request-self-assessment'));
    expect(await screen.findByTestId('confirmation-message')).toHaveTextContent('Self-assessment requested from 1 student');
    await user.click(screen.getByTestId('send-self-assessment-reminder'));
    await waitFor(() => expect(screen.getByTestId('confirmation-message')).toHaveTextContent('Reminder sent to 1 student'));
  });

  test('rejects a deadline not typed dd/mm/yyyy without asking the server', async () => {
    const user = await openClass();
    for (const typed of ['2026-10-20', '30/02/2026']) {
      await user.clear(screen.getByTestId('self-assessment-deadline-input'));
      await user.type(screen.getByTestId('self-assessment-deadline-input'), typed);
      await user.click(screen.getByTestId('request-self-assessment'));
      expect(await screen.findByTestId('error-message')).toHaveTextContent('The deadline must be a date in the format dd/mm/yyyy');
    }
    expect(requestSelfAssessment).not.toHaveBeenCalled();
  });

  test('shows the error the server reports for a request', async () => {
    requestSelfAssessment.mockRejectedValue(new Error('The deadline must be after today'));
    const user = await openClass();
    await user.type(screen.getByTestId('self-assessment-deadline-input'), '01/10/2026');
    await user.click(screen.getByTestId('request-self-assessment'));
    expect(await screen.findByTestId('error-message')).toHaveTextContent('The deadline must be after today');
  });

  test('sends a reminder and shows how many students were reminded, with the new last reminders', async () => {
    remind.mockResolvedValue({ remindedStudents: 2 });
    const user = await openClass();
    getStatus.mockResolvedValue(status({
      students: [
        { student: ana, status: 'Pending', goalsGraded: 0, lastReminder: '2026-10-19' },
        { student: bruno, status: 'Pending', goalsGraded: 2, lastReminder: '2026-10-19' }
      ]
    }));
    await user.click(screen.getByTestId('send-self-assessment-reminder'));
    expect(await screen.findByTestId('confirmation-message')).toHaveTextContent('Reminder sent to 2 students');
    expect(remind).toHaveBeenCalledWith(CLASS_ID);
    expect(rows().map(row => row[3])).toEqual(['19/10/2026', '19/10/2026']);
  });

  test('tells, as information, when no student has a pending self-assessment', async () => {
    remind.mockResolvedValue({ remindedStudents: 0 });
    const user = await openClass();
    await user.click(screen.getByTestId('send-self-assessment-reminder'));
    expect(await screen.findByTestId('info-message')).toHaveTextContent('No student has a pending self-assessment');
    expect(screen.queryByTestId('confirmation-message')).not.toBeInTheDocument();
  });

  test('shows the error the server reports for a reminder, and the status it keeps', async () => {
    remind.mockRejectedValue(new Error('The self-assessment deadline 20/10/2026 has passed'));
    const user = await openClass();
    await user.click(screen.getByTestId('send-self-assessment-reminder'));
    expect(await screen.findByTestId('error-message')).toHaveTextContent('The self-assessment deadline 20/10/2026 has passed');
    expect(rows().map(row => row[3])).toEqual(['', '15/10/2026']);
  });

  test('selecting another class forgets the message of the previous one', async () => {
    remind.mockResolvedValue({ remindedStudents: 2 });
    getAllClasses.mockResolvedValue([softwareEngineering, { ...softwareEngineering, id: 'ESS-2026-2', topic: 'ESS', year: 2026, semester: 2 }]);
    const user = await openClass();
    await user.click(screen.getByTestId('send-self-assessment-reminder'));
    await screen.findByTestId('confirmation-message');
    await user.selectOptions(screen.getByTestId('self-assessment-requests-class-select'), 'ESS-2026-2');
    expect(screen.queryByTestId('confirmation-message')).not.toBeInTheDocument();
    await waitFor(() => expect(getStatus).toHaveBeenLastCalledWith('ESS-2026-2'));
  });

  test('shows an error when the classes cannot be loaded', async () => {
    getAllClasses.mockRejectedValue(new Error('Network down'));
    render(<SelfAssessmentRequests />);
    expect(await screen.findByTestId('error-message')).toHaveTextContent('Failed to load classes: Network down');
  });
});
