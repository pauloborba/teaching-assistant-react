import request from 'supertest';
import { createApp } from '../app';
import { Classes } from '../models/Classes';
import { Class } from '../models/Class';
import { Student } from '../models/Student';
import { StudentSet } from '../models/StudentSet';
import { DEFAULT_AVERAGE_CALCULATION_SPECIFICATION } from '../models/AverageCalculationSpecification';
import { InMemoryOnlyRepository } from '../persistence/AppStateRepository';

/** Checks coexistence of both routes without redefining comparison-specific metrics. */
test('individual report and comparison share statistics while applying distinct no-grades policies', async () => {
  const students = new StudentSet();
  const classes = new Classes();
  const student = students.addStudent(new Student('Ana Souza', '90000000001', 'ana@example.test'));
  const graded = classes.addClass(new Class('ESS', 2, 2026, DEFAULT_AVERAGE_CALCULATION_SPECIFICATION));
  const empty = classes.addClass(new Class('ESS', 1, 2026, DEFAULT_AVERAGE_CALCULATION_SPECIFICATION));
  graded.addEnrollment(student).setAverageBeforeFinalExam(8);
  empty.addEnrollment(student);
  const app = createApp({ students, classes, repository: new InMemoryOnlyRepository() });
  const gradedId = graded.getClassId();
  const emptyId = empty.getClassId();

  const report = await request(app).get(`/api/classes/${gradedId}/report`).expect(200);
  expect(report.body).toMatchObject({ studentsAverage: 8, approvedCount: 1, inFinalCount: 0, evaluatedStudentsCount: 1 });
  await request(app).get(`/api/classes/${emptyId}/report`).expect(400);

  const comparison = await request(app).post('/api/classes/comparison').send({
    topic: 'ESS', classIds: [gradedId, emptyId], metrics: ['Média', 'Número de alunos aprovados']
  }).expect(200);
  expect(comparison.body.metrics).toEqual({
    'Média': { [gradedId]: 8, [emptyId]: 'N/A' },
    'Número de alunos aprovados': { [gradedId]: 1, [emptyId]: 'N/A' }
  });
  expect(comparison.body.warnings).toContain(`A turma "${emptyId}" não possui dados cadastradas`);
});
