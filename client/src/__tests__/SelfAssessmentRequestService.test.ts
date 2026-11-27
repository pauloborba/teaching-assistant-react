import { selfAssessmentRequestService } from '../services/SelfAssessmentRequestService';
import { formatDate, parseDate } from '../types/Dates';

/** Records the HTTP contract the self-assessment request service relies on. */
describe('SelfAssessmentRequestService', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as any;
  });

  const respond = (status: number, body: unknown) =>
    fetchMock.mockResolvedValue({ ok: status < 400, status, json: async () => body });
  const classUrl = 'http://localhost:3005/api/classes/ESS-2026-2';

  test('request POSTs the deadline and returns how many students were notified', async () => {
    respond(201, { deadline: '2026-10-20', sentDate: '2026-10-19', notifiedStudents: 3 });
    await expect(selfAssessmentRequestService.request('ESS-2026-2', '2026-10-20'))
      .resolves.toEqual({ deadline: '2026-10-20', sentDate: '2026-10-19', notifiedStudents: 3 });
    expect(fetchMock).toHaveBeenCalledWith(`${classUrl}/self-assessment-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deadline: '2026-10-20' })
    });
  });

  test('remind POSTs to the reminders of the class', async () => {
    respond(200, { remindedStudents: 2 });
    await expect(selfAssessmentRequestService.remind('ESS-2026-2')).resolves.toEqual({ remindedStudents: 2 });
    expect(fetchMock).toHaveBeenCalledWith(`${classUrl}/self-assessment-reminders`, { method: 'POST' });
  });

  test('getStatus GETs the status of the class', async () => {
    respond(200, { request: null, students: [] });
    await expect(selfAssessmentRequestService.getStatus('ESS-2026-2')).resolves.toEqual({ request: null, students: [] });
    expect(fetchMock).toHaveBeenCalledWith(`${classUrl}/self-assessment-status`, undefined);
  });

  test('rejects with the message the server sends', async () => {
    respond(400, { error: 'The self-assessment deadline 20/10/2026 has passed' });
    await expect(selfAssessmentRequestService.remind('ESS-2026-2')).rejects.toThrow('The self-assessment deadline 20/10/2026 has passed');
    respond(400, { error: 'The deadline must be after today' });
    await expect(selfAssessmentRequestService.request('ESS-2026-2', '2026-10-01')).rejects.toThrow('The deadline must be after today');
  });
});

describe('Dates', () => {
  test('formats ISO dates as dd/mm/yyyy', () => {
    expect(formatDate('2026-10-20')).toBe('20/10/2026');
  });

  test('parses dates typed dd/mm/yyyy, ignoring surrounding spaces', () => {
    expect(parseDate('20/10/2026')).toBe('2026-10-20');
    expect(parseDate(' 29/02/2024 ')).toBe('2024-02-29');
  });

  test('rejects other formats and impossible dates', () => {
    for (const typed of ['', '2026-10-20', '20/10/26', '1/10/2026', '30/02/2026', '32/01/2026', '20/13/2026']) {
      expect(parseDate(typed)).toBeNull();
    }
  });
});
