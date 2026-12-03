import React from 'react';
import { EvaluationPerformance } from '../types/Report';
import { GRADES } from '../types/Evaluation';

interface ReportGoalPerformanceTableProps {
    performances: EvaluationPerformance[];
}

/** Performance of the class in each learning goal. */
const ReportGoalPerformanceTable: React.FC<ReportGoalPerformanceTableProps> = ({ performances }) => {
    return (
        <div className="report-section">
            <h4 className="report-section-title">Performance by Goal</h4>
            {performances.length === 0 ? (
                <p className="report-empty">No evaluations recorded for this class</p>
            ) : (
                <div className="report-table-container" role="region" aria-label="Performance by goal table" tabIndex={0}>
                    <table>
                        <thead>
                            <tr>
                                <th scope="col" rowSpan={2}>Goal</th>
                                <th scope="col" rowSpan={2} className="report-center">Average</th>
                                <th colSpan={GRADES.length} className="report-group-header">
                                    Grade Distribution
                                </th>
                                <th scope="col" rowSpan={2} className="report-center">Evaluated Students</th>
                            </tr>
                            <tr>
                                {GRADES.map(grade => (
                                    <th scope="col" key={grade} className="report-center">{grade}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {performances.map(performance => (
                                <tr key={performance.goal}>
                                    <td>{performance.goal}</td>
                                    <td className="report-center">{performance.averageGrade.toFixed(1)}</td>
                                    {GRADES.map(grade => (
                                        <td key={grade} className="report-center">
                                            {performance.gradeDistribution[grade]}
                                        </td>
                                    ))}
                                    <td className="report-center">{performance.evaluatedStudents}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

export default ReportGoalPerformanceTable;
