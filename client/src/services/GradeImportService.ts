import { request } from './apiClient';

/** What an import changed, as answered by the server. */
export interface GradeImportResult {
  gradesImported: number;
  studentsUpdated: number;
}

/** Access to the import of grades from a spreadsheet. */
export const gradeImportService = {
  /**
   * Sends a .csv spreadsheet to fill the grades of a class. The server checks
   * the whole file and either imports it all or refuses it with a message.
   */
  importGrades: (classId: string, file: File): Promise<GradeImportResult> => {
    const body = new FormData();
    body.append('file', file);
    // no Content-Type header: the browser sets it, with the boundary of the multipart body
    return request(`/api/classes/gradeImport/${encodeURIComponent(classId)}`, 'Failed to import grades', {
      method: 'POST',
      body
    });
  }
};
