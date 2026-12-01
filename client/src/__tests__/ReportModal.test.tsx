import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCallback, useState } from 'react';
import ReportModal from '../components/ReportModal';
import { classService } from '../services/ClassService';
import { softwareEngineering, databases } from '../test-support/fixtures';
import { ReportData } from '../types/Report';

jest.mock('../services/ClassService', () => ({ classService: { getClassReport: jest.fn() } }));

const report: ReportData = {
  classId: softwareEngineering.id, topic: softwareEngineering.topic,
  year: softwareEngineering.year, semester: softwareEngineering.semester,
  totalEnrolled: 1, studentsAverage: 7.25,
  approvedCount: 1, inFinalCount: 0, approvedFinalCount: 0, notApprovedCount: 0,
  evaluationPerformance: [], students: [{ studentId: '1', name: 'Ana', finalGrade: 7.25, status: 'APPROVED' }],
  generatedAt: '2026-11-20T14:30:00.000Z'
};

describe('ReportModal summary', () => {
  test('shows enrollment count and the class average only in the first student table row', async () => {
    (classService.getClassReport as jest.Mock).mockResolvedValue(report);
    render(<ReportModal classObj={softwareEngineering} onClose={jest.fn()} onError={jest.fn()} />);
    expect(await screen.findByText('Enrolled Students: 1')).toBeInTheDocument();
    const summary = screen.getByText('Enrolled Students: 1').closest('.report-summary');
    expect(summary).not.toHaveTextContent('Class Average');
    const table = within(screen.getByRole('region', { name: 'Students table' })).getByRole('table');
    const averageRow = within(table).getAllByRole('row')[1];
    expect(within(averageRow).getAllByRole('cell').map(cell => cell.textContent)).toEqual(['Class Average', '7.3', '']);
    expect(screen.getAllByText(/Class Average/i, { selector: 'td' })).toHaveLength(1);
  });

  test('does not show a zero average as a calculated average for an empty class', async () => {
    (classService.getClassReport as jest.Mock).mockResolvedValue({ ...report, totalEnrolled: 0, studentsAverage: 0, approvedCount: 0, students: [] });
    render(<ReportModal classObj={softwareEngineering} onClose={jest.fn()} onError={jest.fn()} />);
    expect(await screen.findByText('Enrolled Students: 0')).toBeInTheDocument();
    expect(screen.getByText('No students enrolled in this class')).toBeInTheDocument();
    expect(screen.queryByText(/Class Average/i)).not.toBeInTheDocument();
  });
});

// A pending request lets tests exercise the dialog before the server responds.
function deferredReport() {
  let resolve!: (data: ReportData) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<ReportData>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function ReportHarness({ onError }: { onError: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <div data-testid="report-background">
        <button onClick={() => setOpen(true)}>Report</button>
        <button>Other action</button>
      </div>
      {open && <ReportModal classObj={softwareEngineering} onClose={close} onError={onError} />}
    </>
  );
}

describe('ReportModal robustness and accessibility', () => {
  const getReport = classService.getClassReport as jest.Mock;
  beforeEach(() => { getReport.mockReset(); });

  test('announces loading and moves focus into the named dialog', async () => {
    const user = userEvent.setup();
    const pending = deferredReport();
    getReport.mockReturnValue(pending.promise);
    render(<ReportHarness onError={jest.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Report' }));
    const dialog = screen.getByRole('dialog', { name: 'Report of Software Engineering (2025.1)' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByRole('status')).toHaveTextContent('Loading report...');
    expect(within(dialog).getByRole('button', { name: 'Close report' })).toHaveFocus();
    expect(screen.getByTestId('report-background')).toHaveAttribute('inert');
    expect(document.body.style.overflow).toBe('hidden');
    await act(async () => pending.resolve(report));
    expect(screen.queryByText('Loading report...')).not.toBeInTheDocument();
    expect(screen.getByText('Enrolled Students: 1')).toBeInTheDocument();
  });

  test('cycles focus during loading and after controls appear, and restores it on Escape', async () => {
    const user = userEvent.setup();
    const pending = deferredReport();
    getReport.mockReturnValue(pending.promise);
    const previousOverflow = document.body.style.overflow;
    render(<ReportHarness onError={jest.fn()} />);
    const trigger = screen.getByRole('button', { name: 'Report' });
    await user.click(trigger);
    const closeButton = screen.getByRole('button', { name: 'Close report' });
    const content = screen.getByRole('region', { name: 'Report content' });
    await user.tab({ shift: true });
    expect(content).toHaveFocus();
    await user.tab();
    expect(closeButton).toHaveFocus();
    await act(async () => pending.resolve(report));
    await user.tab({ shift: true });
    expect(screen.getByRole('region', { name: 'Students table' })).toHaveFocus();
    await user.tab();
    expect(closeButton).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(screen.getByTestId('report-background')).not.toHaveAttribute('inert');
    expect(document.body.style.overflow).toBe(previousOverflow);
  });

  test('closes with the button while loading and ignores a later rejection', async () => {
    const user = userEvent.setup();
    const pending = deferredReport();
    const onError = jest.fn();
    getReport.mockReturnValue(pending.promise);
    render(<ReportHarness onError={onError} />);
    const trigger = screen.getByRole('button', { name: 'Report' });
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Close report' }));
    expect(trigger).toHaveFocus();
    await act(async () => pending.reject(new Error('Late failure')));
    expect(onError).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('reports a request failure, closes the dialog and allows a fresh request', async () => {
    const user = userEvent.setup();
    const onError = jest.fn();
    getReport.mockRejectedValueOnce(new Error('Report unavailable')).mockResolvedValueOnce(report);
    render(<ReportHarness onError={onError} />);
    const trigger = screen.getByRole('button', { name: 'Report' });
    await user.click(trigger);
    await waitFor(() => expect(onError).toHaveBeenCalledWith('Report unavailable'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    await user.click(trigger);
    expect(await screen.findByText('Enrolled Students: 1')).toBeInTheDocument();
    expect(getReport).toHaveBeenCalledTimes(2);
  });

  test('uses a useful fallback when the rejected value is not an Error', async () => {
    const onError = jest.fn();
    const onClose = jest.fn();
    getReport.mockRejectedValue('unexpected rejection');
    render(<ReportModal classObj={softwareEngineering} onClose={onClose} onError={onError} />);
    await waitFor(() => expect(onError).toHaveBeenCalledWith('Failed to load class report'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('ignores an obsolete response if the selected class changes during loading', async () => {
    const first = deferredReport();
    const second = deferredReport();
    const onClose = jest.fn();
    const onError = jest.fn();
    getReport.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { rerender } = render(<ReportModal classObj={softwareEngineering} onClose={onClose} onError={onError} />);
    rerender(<ReportModal classObj={databases} onClose={onClose} onError={onError} />);
    await act(async () => second.resolve({ ...report, classId: databases.id, totalEnrolled: 0, approvedCount: 0, students: [] }));
    expect(screen.getByText('Enrolled Students: 0')).toBeInTheDocument();
    await act(async () => first.resolve(report));
    expect(screen.queryByText('Enrolled Students: 1')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Report of Databases (2024.2)' })).toBeInTheDocument();
    expect(onError).not.toHaveBeenCalled();
  });
});
