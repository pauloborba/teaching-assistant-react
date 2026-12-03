import { gradeImportService } from '../services/GradeImportService';

const originalFetch = (globalThis as any).fetch;
const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  (globalThis as any).fetch = fetchMock;
});

afterEach(() => {
  (globalThis as any).fetch = originalFetch;
});

const spreadsheet = () => new File(['cpf,Design\n123,8'], 'notas.csv', { type: 'text/csv' });

describe('gradeImportService.importGrades', () => {
  it('posts the file as multipart form data to the import endpoint of the class', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ gradesImported: 1, studentsUpdated: 1 }) });
    const file = spreadsheet();

    const result = await gradeImportService.importGrades('Software Engineering-2025-1', file);

    expect(result).toEqual({ gradesImported: 1, studentsUpdated: 1 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:3005/api/classes/gradeImport/Software%20Engineering-2025-1');
    expect(init.method).toBe('POST');
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.body as FormData).get('file')).toBe(file);
    expect(init.headers).toBeUndefined();
  });

  it('fails with the message sent by the server', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      json: async () => ({ error: 'The spreadsheet is empty' })
    });

    await expect(gradeImportService.importGrades('ESS-2026-1', spreadsheet()))
      .rejects.toThrow('The spreadsheet is empty');
  });
});
