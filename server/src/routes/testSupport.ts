import { Router } from 'express';
import { SettableClock } from '../services/Clock';
import { RecordingMailer } from '../services/Mailer';
import { Classes } from '../models/Classes';
import { cleanCPF } from '../models/CPF';
import { isIsoDate } from '../models/Dates';
import { badRequest, notFound } from './HttpError';

/** What the acceptance tests control or inspect. */
export interface TestSupport {
  /** The clock whose date the tests fix */
  clock: SettableClock;
  /** The mailer that keeps, instead of delivering, the emails the server sends */
  mailer?: RecordingMailer;
  /** The classes, whose state some scenarios start from */
  classes?: Classes;
}

/**
 * Routes that exist only for the acceptance tests, mounted at /api/test when
 * the server is started for them (see index.ts). Never available otherwise.
 */
export function testSupportRoutes({ clock, mailer, classes }: TestSupport): Router {
  const router = Router();

  // PUT /api/test/clock - Fix the date the server takes as today ({ today: 'yyyy-mm-dd' }), or null for the real date
  router.put('/clock', (req, res) => {
    const { today } = req.body;
    if (today !== null && !isIsoDate(today)) {
      throw badRequest('Today must be a date in the format yyyy-mm-dd, or null');
    }
    clock.set(today);
    res.status(204).send();
  });

  if (mailer) {
    // GET /api/test/emails - The emails sent since they were last cleared: [{ to, subject, body }]
    router.get('/emails', (req, res) => {
      res.json(mailer.sent());
    });

    // DELETE /api/test/emails - Forget the emails sent so far
    router.delete('/emails', (req, res) => {
      mailer.clear();
      res.status(204).send();
    });
  }

  if (classes) {
    // PUT /api/test/classes/:classId/enrollments/:studentCPF/last-reminder - Set the date ({ date: 'yyyy-mm-dd' })
    // the student was last reminded of the self-assessment, a state no single request of the API creates
    router.put('/classes/:classId/enrollments/:studentCPF/last-reminder', (req, res) => {
      const { date } = req.body;
      if (!isIsoDate(date)) {
        throw badRequest('Date must be a date in the format yyyy-mm-dd');
      }
      const enrollment = classes.findClassById(req.params.classId)?.findEnrollmentByStudentCPF(cleanCPF(req.params.studentCPF));
      if (!enrollment) {
        throw notFound('Student not enrolled in this class');
      }
      enrollment.recordSelfAssessmentReminder(date);
      res.status(204).send();
    });
  }

  return router;
}
