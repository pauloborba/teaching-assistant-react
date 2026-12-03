import React, { useState, useEffect, useRef, useId } from 'react';
import { Class } from '../types/Class';
import { ReportData } from '../types/Report';
import { classService } from '../services/ClassService';
import { useReportDialog } from '../hooks/useReportDialog';
import ReportStatusSection from './ReportStatusSection';
import ReportGoalPerformanceTable from './ReportGoalPerformanceTable';
import ReportStudentsTable from './ReportStudentsTable';

interface ReportModalProps {
    classObj: Class;
    onClose: () => void;
    onError: (errorMessage: string) => void;
}

const ReportModal: React.FC<ReportModalProps> = ({classObj, onClose, onError}) => {
    const [loadedReport, setLoadedReport] = useState<{ classId: string; data: ReportData } | null>(null);
    const report = loadedReport?.classId === classObj.id ? loadedReport.data : null;
    const dialogRef = useRef<HTMLDivElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const titleId = useId();

    useReportDialog(dialogRef, closeRef, onClose);

    useEffect(() => {
        let cancelled = false;
        setLoadedReport(null);

        const loadReport = async () => {
            try {
                const data = await classService.getClassReport(classObj.id);
                if (!cancelled)
                    setLoadedReport({ classId: classObj.id, data });
            } catch (error) {
                if (!cancelled) {
                    onError(error instanceof Error && error.message ? error.message : 'Failed to load class report');
                    onClose();
                }
            }
        };

        loadReport();

        return () => {
            cancelled = true;
        };
    }, [classObj.id, onClose, onError]);

    return (
        <div className="report-overlay">
            <div
                ref={dialogRef}
                className="report-modal"
                data-testid="report-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
            >
                <div className="report-modal-header">
                    <h3 id={titleId}>Report of {classObj.topic} ({classObj.year}.{classObj.semester})</h3>
                    <button
                        ref={closeRef}
                        type="button"
                        className="report-close-btn"
                        aria-label="Close report"
                        onClick={onClose}
                        title="Close"
                    >
                        ×
                    </button>
                </div>

                <div className="report-modal-content" role="region" aria-label="Report content" tabIndex={0}>
                    {report === null ? (
                        <p className="report-loading" role="status">Loading report...</p>
                    ) : (
                        <>
                            <div className="report-summary">
                                <p>Enrolled Students: {report.totalEnrolled}</p>
                            </div>

                            <ReportStatusSection
                                report={report}
                            />

                            <ReportGoalPerformanceTable
                                performances={report.evaluationPerformance}
                            />

                            <ReportStudentsTable
                                students={report.students}
                                studentsAverage={report.studentsAverage}
                            />
                        </>
                    )}
                </div>

                {/* Outside the scrollable content, so it stays at the bottom of the window */}
                {report !== null && (
                    <div className="report-footer">
                        Generated at {new Date(report.generatedAt).toLocaleString()}
                    </div>
                )}
            </div>
        </div>
    );
};

export default ReportModal;