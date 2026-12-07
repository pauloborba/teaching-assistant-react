import { Classes } from '../models/Classes';
import { Class } from '../models/Class';
import { Enrollment } from '../models/Enrollment';
import { NotFoundError } from '../models/DomainError';
import { Services } from '../services/Services';
import { DiscrepancyAnalyzer } from '../services/DiscrepancyAnalyzer';
import { RequestOutcome, SelfAssessmentRequests, SelfAssessmentStatusReport } from '../services/SelfAssessmentRequests';

/**
 * Unit tests of the Services facade: its dependencies (the class collection,
 * the class, the clock and the self-assessment requests service) are
 * replaced by stubs, so that only the facade's own work is checked: finding
 * the class, cleaning the CPF and passing today's date along. The rules
 * themselves are tested in the domain classes and services.
 */

describe('Services (unit, with stubs)', () => {
  const enrollment = {} as Enrollment;
  const outcome = {} as RequestOutcome;
  const report = {} as SelfAssessmentStatusReport;
  let classStub: jest.Mocked<Pick<Class, 'cancelSelfAssessmentRequest' | 'submitSelfAssessment'>>;
  let classesStub: { findClassById: jest.Mock };
  let requestsStub: jest.Mocked<Pick<SelfAssessmentRequests, 'request' | 'remind' | 'status'>>;
  let services: Services;

  beforeEach(() => {
    classStub = {
      cancelSelfAssessmentRequest: jest.fn().mockReturnValue(true),
      submitSelfAssessment: jest.fn().mockReturnValue(enrollment)
    };
    classesStub = { findClassById: jest.fn(id => (id === 'ESS-2026-2' ? classStub : undefined)) };
    requestsStub = {
      request: jest.fn().mockReturnValue(outcome),
      remind: jest.fn().mockReturnValue({ remindedStudents: 2 }),
      status: jest.fn().mockReturnValue(report)
    };
    services = new Services(
      classesStub as unknown as Classes,
      { today: () => '2026-10-15' },
      new DiscrepancyAnalyzer(),
      requestsStub as unknown as SelfAssessmentRequests
    );
  });

  test('requestSelfAssessment asks the requests service, for the class, with today as the sending date', () => {
    expect(services.requestSelfAssessment('ESS-2026-2', '2026-10-20')).toBe(outcome);
    expect(requestsStub.request).toHaveBeenCalledWith(classStub, '2026-10-20', '2026-10-15');
  });

  test('remindPendingStudents asks the requests service, for the class, with today as the reminder date', () => {
    expect(services.remindPendingStudents('ESS-2026-2')).toEqual({ remindedStudents: 2 });
    expect(requestsStub.remind).toHaveBeenCalledWith(classStub, '2026-10-15');
  });

  test('selfAssessmentStatus asks the requests service for the status of the class, as of today', () => {
    expect(services.selfAssessmentStatus('ESS-2026-2')).toBe(report);
    expect(requestsStub.status).toHaveBeenCalledWith(classStub, '2026-10-15');
  });

  test('cancelSelfAssessmentRequest asks the class', () => {
    services.cancelSelfAssessmentRequest('ESS-2026-2');
    expect(classStub.cancelSelfAssessmentRequest).toHaveBeenCalled();
  });

  test('submitSelfAssessment passes the clean CPF, the grades as given and today', () => {
    const grades = { Tests: 'MA', Design: '' };
    expect(services.submitSelfAssessment('123.456.789-01', 'ESS-2026-2', grades)).toBe(enrollment);
    expect(classStub.submitSelfAssessment).toHaveBeenCalledWith('12345678901', grades, '2026-10-15');
  });

  test('an unknown class is not found, and neither the class nor the requests service is asked', () => {
    for (const operation of [
      () => services.submitSelfAssessment('12345678901', 'Nope-2026-2', { Tests: 'MA' }),
      () => services.requestSelfAssessment('Nope-2026-2', '2026-10-20'),
      () => services.remindPendingStudents('Nope-2026-2'),
      () => services.selfAssessmentStatus('Nope-2026-2')
    ]) {
      expect(operation).toThrow(new NotFoundError('Class not found'));
    }
    expect(classStub.submitSelfAssessment).not.toHaveBeenCalled();
    expect(requestsStub.request).not.toHaveBeenCalled();
    expect(requestsStub.remind).not.toHaveBeenCalled();
    expect(requestsStub.status).not.toHaveBeenCalled();
  });
});
