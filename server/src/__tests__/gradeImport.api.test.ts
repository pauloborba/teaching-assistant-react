import request from 'supertest';
import { createApp } from '../app';
import { Class } from '../models/Class';
import { Classes } from '../models/Classes';
import { Student } from '../models/Student';
import { StudentSet } from '../models/StudentSet';
import { AverageCalculationSpecification } from '../models/AverageCalculationSpecification';
import { AppStateRepository } from '../persistence/AppStateRepository';
import { MAX_SPREADSHEET_BYTES } from '../routes/gradeImport';

const CLASS_ID = 'ESS-2026-1';
const ROBERTO_CPF = '12345678900';
const URL = `/api/classes/gradeImport/${CLASS_ID}`;

let classObj: Class;
let repository: { load: jest.Mock; save: jest.Mock };
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  const specification = AverageCalculationSpecification.forModel('concepts', {
    minimumAverageToPass: 7,
    minimumAverageForFinalExam: 3
  });
  classObj = new Class('ESS', 1, 2026, specification);
  classObj.addEnrollment(new Student('Roberto', ROBERTO_CPF, 'roberto@example.com'));
  const classes = new Classes();
  classes.addClass(classObj);
  repository = { load: jest.fn(), save: jest.fn() };
  app = createApp({
    students: new StudentSet(),
    classes,
    repository: repository as unknown as AppStateRepository
  });
});

const robertoGrade = (goal: string) =>
  classObj.findEnrollmentByStudentCPF(ROBERTO_CPF)!.getEvaluations().find(e => e.getGoal() === goal)?.getGrade();

const sendSpreadsheet = (content: Buffer | string, filename = 'notas.csv', url = URL) =>
  request(app).post(url).attach('file', Buffer.from(content), filename);

describe('POST /api/classes/gradeImport/:classId', () => {
  it('imports the grades and answers what changed', async () => {
    const response = await sendSpreadsheet('cpf;Requirements;Design\n123.456.789-00;MA;mpa');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ gradesImported: 2, studentsUpdated: 1 });
    expect(robertoGrade('Requirements')).toBe('MA');
    expect(robertoGrade('Design')).toBe('MPA');
  });

  it('persists the state after a successful import', async () => {
    await sendSpreadsheet('cpf,Design\n123.456.789-00,MA');
    await new Promise(resolve => setImmediate(resolve));
    expect(repository.save).toHaveBeenCalledTimes(1);
  });

  it('refuses a file that is not a .csv', async () => {
    const response = await sendSpreadsheet('cpf,Design\n123.456.789-00,MA', 'notas.xlsx');

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('must be a .csv');
    expect(robertoGrade('Design')).toBeUndefined();
  });

  it('refuses a spreadsheet larger than the limit', async () => {
    const response = await sendSpreadsheet(Buffer.alloc(MAX_SPREADSHEET_BYTES + 1, 'a'));

    expect(response.status).toBe(413);
    expect(response.body.error).toContain('too large');
  });

  it('refuses an empty spreadsheet', async () => {
    const response = await sendSpreadsheet('');

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('The spreadsheet is empty');
  });

  it('refuses a request without a file', async () => {
    const response = await request(app).post(URL).field('other', 'value');

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('No spreadsheet was sent');
  });

  it('refuses invalid grades and records nothing', async () => {
    const response = await sendSpreadsheet('cpf,Design,Tests\n123.456.789-00,MA,XYZ');

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('invalid grade "XYZ"');
    expect(robertoGrade('Design')).toBeUndefined();
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('refuses a number in a class that grades with concepts', async () => {
    const response = await sendSpreadsheet('cpf,Design\n123.456.789-00,8');

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('does not match the average calculation model');
    expect(robertoGrade('Design')).toBeUndefined();
  });

  it('refuses a CPF that is not enrolled in the class', async () => {
    const response = await sendSpreadsheet('cpf,Design\n390.533.447-05,MA');

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('was not found in the class');
  });

  it('answers 404 for an unknown class', async () => {
    const response = await sendSpreadsheet('cpf,Design\n123.456.789-00,MA', 'notas.csv', '/api/classes/gradeImport/unknown');

    expect(response.status).toBe(404);
  });
});
