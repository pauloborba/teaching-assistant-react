import { render, screen, within } from '@testing-library/react';
import ReportGoalPerformanceTable from '../components/ReportGoalPerformanceTable';
import { EvaluationPerformance } from '../types/Report';

const performances: EvaluationPerformance[] = [
  {
    goal: 'Requirements',
    averageGrade: 7.25,
    gradeDistribution: { MANA: 1, MPA: 2, MA: 3 },
    evaluatedStudents: 6
  },
  {
    goal: 'Design',
    averageGrade: 8,
    gradeDistribution: { MANA: 0, MPA: 2, MA: 4 },
    evaluatedStudents: 6
  }
];

describe('ReportGoalPerformanceTable', () => {
  test('shows the message instead of a table when there are no evaluations', () => {
    render(<ReportGoalPerformanceTable performances={[]} />);
    expect(screen.getByRole('heading', { name: 'Performance by Goal' })).toBeInTheDocument();
    expect(screen.getByText('No evaluations recorded for this class')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('shows goal averages, grade distributions and evaluated student counts', () => {
    render(<ReportGoalPerformanceTable performances={performances} />);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('columnheader').map(header => header.textContent)).toEqual([
      'Goal', 'Average', 'Grade Distribution', 'Evaluated Students', 'MANA', 'MPA', 'MA'
    ]);
    const rows = within(table).getAllByRole('row').slice(2);
    expect(rows.map(row => within(row).getAllByRole('cell').map(cell => cell.textContent))).toEqual([
      ['Requirements', '7.3', '1', '2', '3', '6'],
      ['Design', '8.0', '0', '2', '4', '6']
    ]);
  });
});
