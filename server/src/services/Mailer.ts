/** An email in plain text, addressed to one recipient. */
export interface Email {
  to: string;
  subject: string;
  body: string;
}

/**
 * Where the application sends its emails (service). The domain only asks for
 * an email to be sent: how it is delivered (SMTP, the console, kept in memory
 * by the tests) is decided by the composition root.
 *
 * Sending never blocks nor fails the operation that sends the email: an email
 * is a notification, so a delivery failure is the mailer's to report, and
 * does not undo what was done.
 */
export interface Mailer {
  send(email: Email): void;
}

/** Writes each email to the console instead of delivering it; used while no SMTP server is configured. */
export class ConsoleMailer implements Mailer {
  send(email: Email): void {
    console.log(`--- Email (not delivered: no SMTP server configured) ---\nTo: ${email.to}\nSubject: ${email.subject}\n\n${email.body}\n---`);
  }
}

/**
 * Keeps the emails it is asked to send, delivering none; used by the tests,
 * which check what would have been sent.
 */
export class RecordingMailer implements Mailer {
  private readonly emails: Email[] = [];

  /** @param next another mailer the emails are also given to (e.g. the console, to follow the acceptance tests) */
  constructor(private readonly next?: Mailer) {}

  send(email: Email): void {
    this.emails.push({ ...email });
    this.next?.send(email);
  }

  /** The emails sent since the last clear, in the order they were sent. */
  sent(): Email[] {
    return this.emails.map(email => ({ ...email }));
  }

  clear(): void {
    this.emails.length = 0;
  }
}
