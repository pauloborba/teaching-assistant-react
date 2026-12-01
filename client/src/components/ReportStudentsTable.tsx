import React, { useState } from 'react';
import { ReportFilter, StudentEntry, STATUS_LABELS } from '../types/Report';

interface ReportStudentsTableProps {
    students: StudentEntry[];
    studentsAverage: number; // average of the whole class (not affected by the filter)
}

const FILTER_OPTIONS: { type: ReportFilter['type']; label: string }[] = [
    { type: 'ALL', label: 'All students' },
    { type: 'APPROVED', label: STATUS_LABELS.APPROVED },
    { type: 'IN_FINAL', label: STATUS_LABELS.IN_FINAL },
    { type: 'APPROVED_FINAL', label: STATUS_LABELS.APPROVED_FINAL },
    { type: 'FAILED', label: STATUS_LABELS.FAILED },
    { type: 'BELOW_AVERAGE', label: 'Below class average' },
    { type: 'BELOW_THRESHOLD', label: 'Final grade below...' },
];

const isValidThreshold = (threshold: number): boolean =>
    Number.isFinite(threshold) && threshold >= 0 && threshold <= 10;

/**
 * Applies a report filter to the student list.
 * "Below" is strict: a student whose grade equals the average/threshold stays out.
 */
export const filterStudents = (
    students: StudentEntry[],
    filter: ReportFilter,
    classAverage: number
): StudentEntry[] => {
    switch (filter.type) {
        case 'ALL':
            return students;
        case 'BELOW_AVERAGE':
            return students.filter(student => student.finalGrade < classAverage);
        case 'BELOW_THRESHOLD': {
            const threshold = filter.threshold;
            // Empty or invalid thresholds do not hide anyone.
            return threshold === undefined || !isValidThreshold(threshold)
                ? students
                : students.filter(student => student.finalGrade < threshold);
        }
        default:
            // the remaining filter types are exactly the student statuses
            return students.filter(student => student.status === filter.type);
    }
};

/** "Students" section of the report: filter bar + table (the class average is always its first row). */
const ReportStudentsTable: React.FC<ReportStudentsTableProps> = ({ students, studentsAverage }) => {
    const [filterType, setFilterType] = useState<ReportFilter['type']>('ALL');
    const [thresholdInput, setThresholdInput] = useState('');
    const [badInput, setBadInput] = useState(false);

    const threshold = thresholdInput === '' ? undefined : Number(thresholdInput);
    const invalidThreshold = filterType === 'BELOW_THRESHOLD' &&
        (badInput || (threshold !== undefined && !isValidThreshold(threshold)));
    const filter: ReportFilter = {
        type: filterType,
        threshold: invalidThreshold ? undefined : threshold
    };
    const visibleStudents = filterStudents(students, filter, studentsAverage);

    return (
        <div className="report-section">
            <h4 className="report-section-title">Students</h4>

            {students.length === 0 ? (
                <p className="report-empty">No students enrolled in this class</p>
            ) : (
                <>
                    <div className="report-filter">
                        <label htmlFor="report-filter-select">Show:</label>
                        <select
                            id="report-filter-select"
                            className="report-filter-select"
                            value={filter.type}
                            // changing the type also clears any previous threshold
                            onChange={(e) => {
                                setFilterType(e.target.value as ReportFilter['type']);
                                setThresholdInput('');
                                setBadInput(false);
                            }}
                        >
                            {FILTER_OPTIONS.map(option => (
                                <option key={option.type} value={option.type}>{option.label}</option>
                            ))}
                        </select>

                        {filter.type === 'BELOW_THRESHOLD' && (
                            <input
                                type="number"
                                className="report-filter-input"
                                aria-label="Grade threshold"
                                placeholder="e.g. 5"
                                min={0}
                                max={10}
                                step="any"
                                value={thresholdInput}
                                aria-invalid={invalidThreshold}
                                aria-describedby={invalidThreshold ? 'report-threshold-error' : undefined}
                                onChange={(e) => {
                                    setThresholdInput(e.currentTarget.value);
                                    setBadInput(e.currentTarget.validity.badInput);
                                }}
                            />
                        )}

                        <span className="report-filter-count" role="status" aria-atomic="true">
                            Showing {visibleStudents.length} of {students.length}
                        </span>
                    </div>

                    {invalidThreshold && (
                        <p id="report-threshold-error" className="report-filter-error" role="alert">
                            Enter a grade between 0 and 10. No grade filter applied.
                        </p>
                    )}

                    <div className="report-table-container" role="region" aria-label="Students table" tabIndex={0}>
                        <table>
                            <thead>
                                <tr>
                                    <th scope="col">Student</th>
                                    <th scope="col" className="report-center">Final Grade</th>
                                    <th scope="col" className="report-center">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr className="report-average-row">
                                    <td>Class Average</td>
                                    <td className="report-center">{studentsAverage.toFixed(1)}</td>
                                    <td></td>
                                </tr>
                                {visibleStudents.map(student => (
                                    <tr key={student.studentId} data-testid="report-student-row">
                                        <td>{student.name}</td>
                                        <td className="report-center">{student.finalGrade.toFixed(1)}</td>
                                        <td className="report-center">
                                            <span className="report-student-status" data-status={student.status}>
                                                {STATUS_LABELS[student.status]}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                                {visibleStudents.length === 0 && (
                                    <tr>
                                        <td colSpan={3} className="report-center">
                                            {filter.type === 'BELOW_AVERAGE'
                                                ? 'No students below the class average'
                                                : 'No students match this filter'}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </div>
    );
};

export default ReportStudentsTable;