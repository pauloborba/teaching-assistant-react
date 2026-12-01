import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReportStatusSection from '../components/ReportStatusSection';
import { ReportData } from '../types/Report';

const report: ReportData = {
  classId: 'ESS-2026-2', topic: 'ESS', year: 2026, semester: 2,
  totalEnrolled: 4, studentsAverage: 6,
  approvedCount: 2, inFinalCount: 1, approvedFinalCount: 0, notApprovedCount: 1,
  evaluationPerformance: [], students: [], generatedAt: '2026-11-20T14:30:00.000Z'
};

describe('ReportStatusSection', () => {
  test('keeps the same percentages when switching between the three views', async () => {
    const user = userEvent.setup();
    render(<ReportStatusSection report={report} />);
    const cells = within(screen.getByTestId('status-row-APPROVED')).getAllByRole('cell');
    expect(cells.map(cell => cell.textContent)).toEqual(['Approved', '2', '50%']);
    await user.click(screen.getByRole('button', { name: 'Bar chart' }));
    expect(screen.getByRole('img', { name: 'Bar chart of the students by status' })).toHaveAccessibleDescription('Approved: 2 (50%); In Final Exam: 1 (25%); Approved at Final: 0 (0%); Not Approved: 1 (25%)');
    const bar = screen.getByTestId('chart-segment-APPROVED');
    expect(bar).toHaveAttribute('data-percentage', '50%');
    expect(Number(bar.getAttribute('height'))).toBe(100);
    await user.click(screen.getByRole('button', { name: 'Pie chart' }));
    expect(screen.queryByTestId('status-chart-bar')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Pie chart of the students by status' })).toHaveAccessibleDescription('Approved: 2 (50%); In Final Exam: 1 (25%); Approved at Final: 0 (0%); Not Approved: 1 (25%)');
    expect(screen.getByTestId('chart-segment-APPROVED')).toHaveAttribute('data-percentage', '50%');
    expect(within(screen.getByRole('list')).getByText('Approved: 2 (50%)')).toBeInTheDocument();
    expect(screen.getByText('Approved at Final: 0 (0%)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Table' }));
    expect(screen.getByTestId('status-row-APPROVED')).toBeInTheDocument();
    expect(screen.queryByTestId('status-chart-pie')).not.toBeInTheDocument();
  });

  test('draws a full circle when a single status contains all students', async () => {
    const user = userEvent.setup();
    render(<ReportStatusSection report={{ ...report, approvedCount: 4, inFinalCount: 0, notApprovedCount: 0 }} />);
    await user.click(screen.getByRole('button', { name: 'Pie chart' }));
    const segment = screen.getByTestId('chart-segment-APPROVED');
    expect(segment.tagName.toLowerCase()).toBe('circle');
    expect(segment).toHaveAttribute('data-percentage', '100%');
  });

  test('does not draw an empty chart', async () => {
    const user = userEvent.setup();
    render(<ReportStatusSection report={{ ...report, totalEnrolled: 0, approvedCount: 0, inFinalCount: 0, notApprovedCount: 0 }} />);
    await user.click(screen.getByRole('button', { name: 'Bar chart' }));
    expect(screen.getByText('No data to chart')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pie chart' }));
    expect(screen.getByText('No data to chart')).toBeInTheDocument();
    expect(screen.queryByTestId('status-chart-pie')).not.toBeInTheDocument();
  });

  test('does not draw a misleading pie chart when status counts do not cover enrollment', async () => {
    const user = userEvent.setup();
    render(<ReportStatusSection report={{ ...report, totalEnrolled: 5 }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Status counts do not match');
    expect(screen.getByTestId('status-row-APPROVED')).toHaveTextContent('40%');
    await user.click(screen.getByRole('button', { name: 'Bar chart' }));
    expect(screen.getByTestId('chart-segment-APPROVED')).toHaveAttribute('data-percentage', '40%');
    await user.click(screen.getByRole('button', { name: 'Pie chart' }));
    expect(screen.queryByTestId('status-chart-pie')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Pie chart is unavailable');
  });
});
