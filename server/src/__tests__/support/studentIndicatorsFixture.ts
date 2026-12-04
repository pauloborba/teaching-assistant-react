import { createApp } from '../../app';
import { AverageCalculationSpecification } from '../../models/AverageCalculationSpecification';
import { Class } from '../../models/Class';
import { Classes } from '../../models/Classes';
import { EVALUATION_GOALS } from '../../models/Evaluation';
import { Student } from '../../models/Student';
import { StudentSet } from '../../models/StudentSet';
import { InMemoryOnlyRepository } from '../../persistence/AppStateRepository';

export const indicatorTopic = 'Software Engineering';
export const currentOfferingId = `${indicatorTopic}-2026-2`;
export const previousOfferingId = `${indicatorTopic}-2026-1`;

const simpleSpecification = () => AverageCalculationSpecification.forModel('simple', {
  minimumAverageToPass: 7,
  minimumAverageForFinalExam: 3
});

export function marinaIndicatorsApp(
  name: string,
  studentAverage: number | null,
  classAverage: number | null,
  priorEnrollments: number
) {
  const students = new StudentSet();
  const classes = new Classes();
  const topic = 'Engenharia de Software';
  const specification = simpleSpecification();
  const current = classes.addClass(new Class(topic, 2, 2026, specification));
  const marina = students.addStudent(new Student(name, '12345678901', 'marina@example.test'));

  const enrollWithAverage = (student: Student, average: number | null) => {
    const enrollment = current.addEnrollment(student);
    if (average === null) return;
    for (const goal of EVALUATION_GOALS) {
      enrollment.addOrUpdateEvaluation(goal, average);
    }
  };

  enrollWithAverage(marina, studentAverage);
  if (classAverage !== null) {
    const peer = students.addStudent(new Student('Colega', '12345678902', 'colega@example.test'));
    const peerAverage = studentAverage === null ? classAverage : 2 * classAverage - studentAverage;
    enrollWithAverage(peer, peerAverage);
  }

  for (let index = 0; index < priorEnrollments; index += 1) {
    const previous = classes.addClass(new Class(topic, 1, 2026 - index, specification));
    previous.addEnrollment(marina);
  }

  const app = createApp({ classes, students, repository: new InMemoryOnlyRepository() });
  return { app, classId: current.getClassId() };
}

export function studentIndicatorsApp() {
  const students = new StudentSet();
  const classes = new Classes();
  const specification = simpleSpecification();
  const offering = (topic: string, year: number, semester: number) =>
    classes.addClass(new Class(topic, semester, year, specification));

  const current = offering(indicatorTopic, 2026, 2);
  const previous = offering(indicatorTopic, 2026, 1);
  const older = offering(indicatorTopic, 2025, 2);
  const future = offering(indicatorTopic, 2027, 1);
  const otherDiscipline = offering('Databases', 2026, 2);
  const priorOtherDiscipline = offering('Databases', 2026, 1);

  const addStudent = (name: string, cpf: string, grade: number, goalCount: number = EVALUATION_GOALS.length) => {
    const student = students.addStudent(new Student(name, cpf, `${name.toLowerCase()}@example.test`));
    const enrollment = current.addEnrollment(student);
    for (const goal of EVALUATION_GOALS.slice(0, goalCount)) {
      enrollment.addOrUpdateEvaluation(goal, grade);
    }
    return student;
  };

  const ana = addStudent('Ana', '12345678901', 6);
  const bruno = addStudent('Bruno', '12345678902', 7);
  const clara = addStudent('Clara', '12345678903', 8);
  addStudent('Diego', '12345678904', 10, 1);

  previous.addEnrollment(bruno);
  previous.addEnrollment(clara);
  older.addEnrollment(clara);
  future.addEnrollment(ana);
  otherDiscipline.addEnrollment(ana);
  priorOtherDiscipline.addEnrollment(ana);

  return createApp({ classes, students, repository: new InMemoryOnlyRepository() });
}
