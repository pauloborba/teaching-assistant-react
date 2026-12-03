import { RequestHandler, Router } from 'express';
import multer from 'multer';
import { Classes } from '../models/Classes';
import { importGrades } from '../models/GradeImport';
import { HttpError, badRequest, notFound } from './HttpError';

/** Largest spreadsheet accepted, in bytes. */
export const MAX_SPREADSHEET_BYTES = 1024 * 1024;

/** Name of the multipart field that carries the spreadsheet. */
export const SPREADSHEET_FIELD = 'file';

/**
 * Routes for importing grades from a spreadsheet. Mounted at /api/classes.
 *
 * POST /api/classes/gradeImport/:classId receives a .csv file (multipart/form-data,
 * field "file") and fills the grades of the class with it; see importGrades
 * for the format. The file is kept in memory and limited to 1 MB, so no
 * client can fill the server's disk.
 *
 * @param classes the class collection to operate on
 * @param onStateChanged called after every successful modification
 */
export function gradeImportRoutes(classes: Classes, onStateChanged: () => void): Router {
  const router = Router();

  router.post('/gradeImport/:classId', receiveSpreadsheet(), (req, res) => {
    const classObj = classes.findClassById(req.params.classId);
    if (!classObj) {
      throw notFound('Class not found');
    }
    if (!req.file) {
      throw badRequest('No spreadsheet was sent');
    }
    const result = importGrades(classObj, req.file.buffer.toString('utf8'));
    onStateChanged();
    res.json(result);
  });

  return router;
}

/**
 * The middleware built by multer, typed loosely. In this monorepo the types
 * of Express are installed twice (in server/node_modules and in the root
 * node_modules) and multer's types come from the root copy, so the two
 * Request types are not assignable to each other, although at run time they
 * are the same object.
 */
type SpreadsheetUpload = (req: unknown, res: unknown, done: (error?: unknown) => void) => void;

/** Reads the uploaded spreadsheet into req.file, turning upload problems into HTTP errors. */
function receiveSpreadsheet(): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_SPREADSHEET_BYTES, files: 1 },
    fileFilter: (req, file, accept) => {
      if (!/\.csv$/i.test(file.originalname)) {
        accept(badRequest('The spreadsheet could not be read: the file must be a .csv'));
        return;
      }
      accept(null, true);
    }
  }).single(SPREADSHEET_FIELD) as unknown as SpreadsheetUpload;

  return (req, res, next) => {
    upload(req, res, (error?: unknown) => {
      if (error instanceof multer.MulterError) {
        next(error.code === 'LIMIT_FILE_SIZE'
          ? new HttpError(413, 'The spreadsheet is too large (the limit is 1 MB)')
          : badRequest('The spreadsheet could not be read'));
        return;
      }
      next(error);
    });
  };
}
