import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReportStudentsTable, { filterStudents } from '../components/ReportStudentsTable';
import { StudentEntry, StudentStatus } from '../types/Report';

const students: StudentEntry[] = [
  { studentId: '1', name: 'Ana', finalGrade: 3, status: 'FAILED' },
  { studentId: '2', name: 'Bruno', finalGrade: 8, status: 'APPROVED' },
  { studentId: '3', name: 'Carla', finalGrade: 5, status: 'IN_FINAL' },
  { studentId: '4', name: 'Daniel', finalGrade: 6, status: 'APPROVED_FINAL' }
];
const average = 5.5;
const shownNames = () => screen.queryAllByTestId('report-student-row')
  .map(row => within(row).getAllByRole('cell')[0].textContent);

describe('filterStudents', () => {
  const statuses: StudentStatus[] = ['FAILED', 'APPROVED', 'IN_FINAL', 'APPROVED_FINAL'];
  test.each(statuses)('filters by %s', status => {
    const expected = { FAILED: 'Ana', APPROVED: 'Bruno', IN_FINAL: 'Carla', APPROVED_FINAL: 'Daniel' };
    expect(filterStudents(students, { type: status }, average).map(s => s.name)).toEqual([expected[status]]);
  });

  test('uses a strict comparison to the class average or the threshold', () => {
    expect(filterStudents(students, { type: 'BELOW_AVERAGE' }, 5).map(s => s.name)).toEqual(['Ana']);
    expect(filterStudents(students, { type: 'BELOW_THRESHOLD', threshold: 5 }, average).map(s => s.name)).toEqual(['Ana']);
    expect(filterStudents(students, { type: 'BELOW_THRESHOLD', threshold: 0 }, average)).toEqual([]);
    expect(filterStudents(students, { type: 'BELOW_THRESHOLD', threshold: 10 }, average)).toEqual(students);
  });

  test.each([undefined, -1, 11, NaN, Infinity])('does not filter with threshold %s', threshold => {
    expect(filterStudents(students, { type: 'BELOW_THRESHOLD', threshold }, average)).toEqual(students);
  });
});

describe('ReportStudentsTable', () => {
  test('always displays the unchanged class average as the first data row, even with no matches', async () => {
    const user = userEvent.setup();
    render(<ReportStudentsTable students={students} studentsAverage={average} />);
    const expectAverageRow = () => {
      const firstDataRow = within(screen.getByRole('table')).getAllByRole('row')[1];
      expect(firstDataRow).toHaveClass('report-average-row');
      expect(within(firstDataRow).getAllByRole('cell').map(cell => cell.textContent)).toEqual(['Class Average', '5.5', '']);
      expect(firstDataRow).not.toHaveAttribute('data-testid', 'report-student-row');
    };
    const select = screen.getByRole('combobox');
    expectAverageRow();
    for (const filter of ['APPROVED', 'IN_FINAL', 'APPROVED_FINAL', 'FAILED', 'BELOW_AVERAGE', 'BELOW_THRESHOLD', 'ALL']) {
      await user.selectOptions(select, filter);
      expectAverageRow();
    }
    await user.selectOptions(select, 'BELOW_THRESHOLD');
    await user.type(screen.getByRole('spinbutton'), '0');
    expectAverageRow();
    expect(shownNames()).toEqual([]);
    expect(screen.getByRole('status')).toHaveTextContent('Showing 0 of 4');
    expect(screen.getByText('No students match this filter')).toBeInTheDocument();
  });

  test('filters by status, shows the count and restores the full list', async () => {
    const user = userEvent.setup();
    render(<ReportStudentsTable students={students} studentsAverage={average} />);
    expect(shownNames()).toEqual(['Ana', 'Bruno', 'Carla', 'Daniel']);
    const select = screen.getByRole('combobox', { name: 'Show:' });
    await user.selectOptions(select, 'APPROVED_FINAL');
    expect(shownNames()).toEqual(['Daniel']);
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 4');
    await user.selectOptions(select, 'ALL');
    expect(shownNames()).toEqual(['Ana', 'Bruno', 'Carla', 'Daniel']);
  });

  test('uses the supplied class average, including when no student is below it', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ReportStudentsTable students={students} studentsAverage={average} />);
    await user.selectOptions(screen.getByRole('combobox'), 'BELOW_AVERAGE');
    expect(shownNames()).toEqual(['Ana', 'Carla']);
    expect(screen.getByText('5.5')).toBeInTheDocument();
    rerender(<ReportStudentsTable students={students} studentsAverage={3} />);
    expect(shownNames()).toEqual([]);
    expect(screen.getByText('Class Average')).toBeInTheDocument();
    expect(screen.getByText('No students below the class average')).toBeInTheDocument();
  });

  test('validates numeric bounds, clears the error and resets the threshold when switching filters', async () => {
    const user = userEvent.setup();
    render(<ReportStudentsTable students={students} studentsAverage={average} />);
    const select = screen.getByRole('combobox');
    await user.selectOptions(select, 'BELOW_THRESHOLD');
    const input = screen.getByRole('spinbutton', { name: 'Grade threshold' });
    expect(shownNames()).toHaveLength(4);
    await user.type(input, '5');
    expect(shownNames()).toEqual(['Ana']);
    await user.clear(input);
    await user.type(input, '11');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a grade between 0 and 10');
    expect(shownNames()).toHaveLength(4);
    await user.clear(input);
    await user.type(input, '-1');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(shownNames()).toHaveLength(4);
    await user.clear(input);
    await user.type(input, '0');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('No students match this filter')).toBeInTheDocument();
    await user.selectOptions(select, 'ALL');
    await user.selectOptions(select, 'BELOW_THRESHOLD');
    expect(screen.getByRole('spinbutton')).toHaveValue(null);
    expect(shownNames()).toHaveLength(4);
  });

  test('shows an empty message when there are no students', () => {
    render(<ReportStudentsTable students={[]} studentsAverage={0} />);
    expect(screen.getByText('No students enrolled in this class')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});
