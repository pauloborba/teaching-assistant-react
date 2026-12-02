import React, { useCallback, useEffect, useState } from 'react';
import { Class } from '../types/Class';
import { EVALUATION_GOALS } from '../types/Evaluation';
import { NOT_SUBMITTED, SelfAssessmentStatusName, SelfAssessmentStatusReport } from '../types/SelfAssessmentStatus';
import { formatDate, parseDate } from '../types/Dates';
import { classService } from '../services/ClassService';
import { selfAssessmentRequestService } from '../services/SelfAssessmentRequestService';

interface Message {
  kind: 'confirmation' | 'error' | 'info';
  text: string;
}

/** The statuses the students can be filtered by; '' shows every student. */
const STATUS_FILTERS: SelfAssessmentStatusName[] = ['Completed', 'Pending', NOT_SUBMITTED];

const students = (count: number) => `${count} ${count === 1 ? 'student' : 'students'}`;

/**
 * The "Self-assessment requests" page: the professor requests the
 * self-assessment of a class, with a deadline, and reminds the students who
 * have not completed it; both are sent by email only to those students. The
 * page shows the deadline and, for each student, whether the self-assessment
 * is completed, how many goals have a grade and when the last reminder was sent.
 * The students can be filtered by status; the summary always counts the whole class.
 */
const SelfAssessmentRequests: React.FC = () => {
  const [classes, setClasses] = useState<Class[]>([]);
  const [classId, setClassId] = useState('');
  const [report, setReport] = useState<SelfAssessmentStatusReport | null>(null);
  const [deadline, setDeadline] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState<SelfAssessmentStatusName | ''>('');

  useEffect(() => {
    classService.getAllClasses()
      .then(setClasses)
      .catch(error => setMessage({ kind: 'error', text: `Failed to load classes: ${(error as Error).message}` }));
  }, []);

  const loadStatus = useCallback(async (id: string) => {
    try {
      setReport(await selfAssessmentRequestService.getStatus(id));
    } catch (error) {
      setReport(null);
      setMessage({ kind: 'error', text: (error as Error).message });
    }
  }, []);

  const selectClass = (id: string) => {
    setClassId(id);
    setReport(null);
    setMessage(null);
    setDeadline('');
    setStatusFilter('');
    if (id) {
      loadStatus(id);
    }
  };

  /** Runs an action of the professor, then shows its outcome and what the server keeps. */
  const act = async (action: () => Promise<Message>) => {
    setBusy(true);
    let outcome: Message;
    try {
      outcome = await action();
    } catch (error) {
      outcome = { kind: 'error', text: (error as Error).message };
    }
    await loadStatus(classId);
    setMessage(outcome);
    setBusy(false);
  };

  const requestSelfAssessment = () => act(async () => {
    const isoDeadline = parseDate(deadline);
    if (!isoDeadline) {
      return { kind: 'error', text: 'The deadline must be a date in the format dd/mm/yyyy' };
    }
    const { notifiedStudents } = await selfAssessmentRequestService.request(classId, isoDeadline);
    setDeadline('');
    return { kind: 'confirmation', text: `Self-assessment requested from ${students(notifiedStudents)}` };
  });

  const sendReminder = () => act(async () => {
    const { remindedStudents } = await selfAssessmentRequestService.remind(classId);
    return remindedStudents === 0
      ? { kind: 'info', text: 'No student has a pending self-assessment' }
      : { kind: 'confirmation', text: `Reminder sent to ${students(remindedStudents)}` };
  });

  const completed = report?.students.filter(s => s.status === 'Completed').length ?? 0;
  const shownStudents = report?.students.filter(s => !statusFilter || s.status === statusFilter) ?? [];

  return (
    <div className="self-assessment-requests-section">
      <h3>Self-assessment requests</h3>

      <div className="class-selection-container">
        <label htmlFor="selfAssessmentRequestsClass">Class:</label>
        <select
          id="selfAssessmentRequestsClass"
          data-testid="self-assessment-requests-class-select"
          value={classId}
          onChange={e => selectClass(e.target.value)}
          className="class-select"
        >
          <option value="">-- Select a class --</option>
          {classes.map(c => (
            <option key={c.id} value={c.id}>{c.topic} ({c.year}/{c.semester})</option>
          ))}
        </select>
      </div>

      {message && (
        <div
          className={`${message.kind}-message`}
          data-testid={`${message.kind}-message`}
          role={message.kind === 'error' ? 'alert' : 'status'}
        >
          {message.text}
        </div>
      )}

      {report && (
        <>
          {report.request ? (
            <p className="self-assessment-deadline">
              Deadline: <span data-testid="self-assessment-deadline">{formatDate(report.request.deadline)}</span>
              {' '}(requested on {formatDate(report.request.sentDate)})
            </p>
          ) : (
            message?.kind !== 'info' && (
              <div className="info-message" data-testid="info-message">The self-assessment of the class was not requested yet</div>
            )
          )}

          <div className="self-assessment-request-actions">
            <label htmlFor="selfAssessmentDeadline">Deadline:</label>
            <input
              id="selfAssessmentDeadline"
              data-testid="self-assessment-deadline-input"
              type="text"
              placeholder="dd/mm/yyyy"
              value={deadline}
              onChange={e => setDeadline(e.target.value)}
            />
            <button data-testid="request-self-assessment" onClick={requestSelfAssessment} disabled={busy}>
              Request self-assessment
            </button>
            <button data-testid="send-self-assessment-reminder" onClick={sendReminder} disabled={busy || !report.request}>
              Send reminder to pending students
            </button>
          </div>

          <p className="self-assessment-summary" data-testid="self-assessment-summary">
            <span data-testid="completed-count">{completed}</span> of{' '}
            <span data-testid="student-count">{report.students.length}</span> students with the self-assessment completed
          </p>

          <div className="self-assessment-status-filter">
            <label htmlFor="selfAssessmentStatusFilter">Status:</label>
            <select
              id="selfAssessmentStatusFilter"
              data-testid="self-assessment-status-filter"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as SelfAssessmentStatusName | '')}
              className="class-select"
            >
              <option value="">All</option>
              {STATUS_FILTERS.map(name => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>

          <div className="table-container">
            <table className="evaluation-table" data-testid="self-assessment-status">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Status</th>
                  <th>Goals graded</th>
                  <th>Last reminder</th>
                </tr>
              </thead>
              <tbody>
                {shownStudents.map(({ student, status, goalsGraded, lastReminder }) => (
                  <tr key={student.cpf} data-testid={`self-assessment-status-row-${student.cpf}`}>
                    <td data-testid="student">{student.name}</td>
                    <td data-testid="status">{status}</td>
                    <td data-testid="goals-graded">{goalsGraded} of {EVALUATION_GOALS.length}</td>
                    <td data-testid="last-reminder">{lastReminder ? formatDate(lastReminder) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

export default SelfAssessmentRequests;
