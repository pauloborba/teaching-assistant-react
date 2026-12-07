/**
 * Dates as the server keeps them (ISO, yyyy-mm-dd) and as people read and
 * type them (dd/mm/yyyy).
 */

/** Formats an ISO date as dd/mm/yyyy. */
export const formatDate = (isoDate: string): string => isoDate.split('-').reverse().join('/');

/** The ISO date of an existing calendar date typed dd/mm/yyyy, or null when it is not one. */
export function parseDate(typed: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(typed.trim());
  if (!match) {
    return null;
  }
  const [, day, month, year] = match;
  const iso = `${year}-${month}-${day}`;
  // Impossible dates (e.g. 30/02/2026) roll over to another day
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}
