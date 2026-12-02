import request from 'supertest';
import express from 'express';
import { Server } from 'http';
import { AddressInfo } from 'net';
import { existsSync } from 'fs';
import { join } from 'path';
import { createApp } from '../../app';
import { Class } from '../../models/Class';
import { Classes } from '../../models/Classes';
import { Student } from '../../models/Student';
import { StudentSet } from '../../models/StudentSet';
import { EVALUATION_GOALS, GRADES, Grade, isGrade } from '../../models/Evaluation';
import {
  AverageCalculationSpecification, DEFAULT_AVERAGE_CALCULATION_SPECIFICATION
} from '../../models/AverageCalculationSpecification';
import { InMemoryOnlyRepository } from '../../persistence/AppStateRepository';

type Row = Record<string, string>;

function numberOf(value: string): number {
  if (value === undefined || value.trim() === '' || !Number.isFinite(Number(value)))
    throw new Error(`Expected a numeric fixture value, got ${value}`);
  return Number(value);
}

const averageOf = (value: string): number | null => value === '-' ? null : numberOf(value);

function absenceOf(value: string): boolean {
  if (value !== 'true' && value !== 'false') throw new Error(`Invalid attendance flag: ${value}`);
  return value === 'true';
}

function gradeOf(value: string): Grade {
  if (!isGrade(value)) throw new Error(`Unknown concept: ${value}`);
  return value;
}

function goalOf(value: string): string {
  if (!(EVALUATION_GOALS as readonly string[]).includes(value)) throw new Error(`Unknown goal: ${value}`);
  return value;
}

/** Real HTTP application and domain state, isolated for one service scenario. */
export class ReportServiceSession {
  private readonly students = new StudentSet();
  private readonly classes = new Classes();
  private readonly repository = new InMemoryOnlyRepository();
  private readonly app = createApp({ students: this.students, classes: this.classes, repository: this.repository });

  private classFor(id: string): Class {
    const found = this.classes.findClassById(id);
    if (!found) throw new Error(`Missing fixture class: ${id}`);
    return found;
  }

  addClass(id: string, rows: Row[] = []): void {
    const match = /^(.+)-(\d{4})-([12])$/.exec(id);
    if (!match) throw new Error(`Invalid fixture class id: ${id}`);
    const [, topic, year, semester] = match;
    const classObj = this.classes.addClass(new Class(topic, Number(semester), Number(year), DEFAULT_AVERAGE_CALCULATION_SPECIFICATION));
    for (const row of rows) {
      let student = this.students.findStudentByCPF(row.studentId);
      if (!student) {
        student = this.students.addStudent(new Student(row.name, row.studentId, `student${row.studentId}@example.test`));
      } else if (student.getName() !== row.name) {
        throw new Error(`Conflicting fixture names for ${row.studentId}`);
      }
      const enrollment = classObj.addEnrollment(student);
      enrollment.setAverageBeforeFinalExam(averageOf(row.beforeFinal));
      enrollment.setAverageAfterFinalExam(averageOf(row.afterFinal));
      enrollment.setFailedByAbsence(absenceOf(row.failedByAbsence));
    }
  }

  hasClass(id: string): boolean {
    return this.classes.findClassById(id) !== undefined;
  }

  setGrades(id: string, rows: Row[]): void {
    const classObj = this.classFor(id);
    for (const row of rows) {
      const enrollment = classObj.findEnrollmentByStudentCPF(row.studentId);
      if (!enrollment) throw new Error(`Missing fixture enrollment: ${id}/${row.studentId}`);
      enrollment.addOrUpdateEvaluation(goalOf(row.goal), gradeOf(row.grade));
    }
  }

  setConceptPoints(id: string, rows: Row[]): void {
    const classObj = this.classFor(id);
    const current = classObj.getAverageCalculationSpecification().toJSON();
    this.replaceSpecification(classObj, new AverageCalculationSpecification(
      new Map(rows.map(row => [gradeOf(row.grade), numberOf(row.points)])),
      new Map<string, number>(Object.entries(current.goalWeights).map(([goal, weight]) => [goal, Number(weight)]))
    ));
  }

  setGoalWeights(id: string, rows: Row[]): void {
    const classObj = this.classFor(id);
    const current = classObj.getAverageCalculationSpecification();
    this.replaceSpecification(classObj, new AverageCalculationSpecification(
      new Map<Grade, number>(GRADES.map(grade => [grade, current.getGradeWeight(grade)])),
      new Map(rows.map(row => [goalOf(row.goal), numberOf(row.weight)]))
    ));
  }

  // The production specification is immutable. Replace the fixture class during
  // setup, preserving its identity and enrollments, rather than changing it in place.
  private replaceSpecification(classObj: Class, spec: AverageCalculationSpecification): void {
    this.classes.removeClass(classObj.getClassId());
    this.classes.addClass(new Class(classObj.getTopic(), classObj.getSemester(), classObj.getYear(), spec, classObj.getEnrollments()));
  }

  snapshot(): string {
    return JSON.stringify({
      students: this.students.getAllStudents().map(student => student.toJSON()),
      classes: this.classes.getAllClasses().map(classObj => classObj.toJSON())
    });
  }

  /** Serve a real, same-origin React build and API on an isolated loopback port. */
  async startBrowserServer(buildDirectory: string, port = 0): Promise<{ server: Server; url: string }> {
    if (!existsSync(join(buildDirectory, 'index.html'))) {
      throw new Error('Missing report E2E build. See client/REPORT_E2E_TESTING.md.');
    }
    // Only the test application gets this static host. connect-src prevents a
    // wrongly configured build from accessing a real development API.
    this.app.use((_req, res, next) => {
      res.setHeader('Content-Security-Policy', "connect-src 'self'");
      next();
    });
    this.app.use(express.static(buildDirectory));
    return this.startApiServer(port);
  }

  /** Start the real API on loopback; port 0 lets the OS choose a free port. */
  async startApiServer(port = 0): Promise<{ server: Server; url: string }> {
    const server = await new Promise<Server>((resolve, reject) => {
      const listening = this.app.listen(port, '127.0.0.1');
      listening.once('error', reject);
      listening.once('listening', () => {
        listening.removeListener('error', reject);
        resolve(listening);
      });
    });
    const address = server.address() as AddressInfo;
    return { server, url: `http://127.0.0.1:${address.port}` };
  }

  async getReport(path: string) {
    const beforeState = this.snapshot();
    const startedAt = Date.now();
    const response = await request(this.app).get(path).set('Accept', 'application/json')
      .timeout({ response: 5000, deadline: 10000 });
    return {
      status: response.status,
      contentType: response.headers['content-type'] as string | undefined,
      body: response.body as unknown,
      startedAt,
      finishedAt: Date.now(),
      beforeState
    };
  }
}
