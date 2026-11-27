import nodemailer from 'nodemailer';
import { ConsoleMailer, Email, Mailer } from './Mailer';

/** The message a mail transport delivers. */
export interface TransportMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
}

/** The part of a nodemailer transporter the mailer uses, so that tests can give a fake one. */
export interface MailTransport {
  sendMail(message: TransportMessage): Promise<unknown>;
}

/**
 * Delivers the emails through an SMTP server. Each email is handed to the
 * transport without waiting for its delivery; a failure is reported on the
 * console and does not reach the operation that sent the email.
 */
export class SmtpMailer implements Mailer {
  constructor(private readonly transport: MailTransport, private readonly from: string) {}

  send(email: Email): void {
    this.transport
      .sendMail({ from: this.from, to: email.to, subject: email.subject, text: email.body })
      .catch(error => console.error(`Failed to send the email "${email.subject}" to ${email.to}:`, error));
  }
}

/** How to reach the SMTP server and who the emails come from. */
export interface SmtpSettings {
  host: string;
  port: number;
  /** Whether the connection uses TLS from the start (port 465); otherwise STARTTLS is used when offered. */
  secure: boolean;
  auth?: { user: string; pass: string };
  from: string;
}

const DEFAULT_SMTP_PORT = 587;
const IMPLICIT_TLS_PORT = 465;

/**
 * The SMTP settings given by the environment variables, or null when
 * SMTP_HOST is not set. SMTP_PORT (587 by default), SMTP_SECURE (true by
 * default only for port 465), SMTP_USER and SMTP_PASS (both or none) and
 * MAIL_FROM (SMTP_USER by default) complete them.
 */
export function smtpSettingsFromEnv(env: NodeJS.ProcessEnv): SmtpSettings | null {
  const host = env.SMTP_HOST?.trim();
  if (!host) {
    return null;
  }
  const port = env.SMTP_PORT?.trim() ? Number(env.SMTP_PORT) : DEFAULT_SMTP_PORT;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`SMTP_PORT must be a port number, not "${env.SMTP_PORT}"`);
  }
  const secure = env.SMTP_SECURE?.trim() ? env.SMTP_SECURE.trim().toLowerCase() === 'true' : port === IMPLICIT_TLS_PORT;
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  if (Boolean(user) !== Boolean(pass)) {
    throw new Error('SMTP_USER and SMTP_PASS must be given together');
  }
  const from = env.MAIL_FROM?.trim() || user;
  if (!from) {
    throw new Error('MAIL_FROM must be given when SMTP_USER is not');
  }
  return { host, port, secure, auth: user && pass ? { user, pass } : undefined, from };
}

/** The mailer the server uses: SMTP when the environment configures it, the console otherwise. */
export function createMailer(env: NodeJS.ProcessEnv): Mailer {
  const settings = smtpSettingsFromEnv(env);
  if (!settings) {
    return new ConsoleMailer();
  }
  const { from, ...connection } = settings;
  const transport = nodemailer.createTransport(connection);
  // Reports a wrong configuration when the server starts, instead of at the first email
  transport.verify()
    .then(() => console.log(`SMTP connection verified: emails are sent through ${settings.host}:${settings.port}`))
    .catch(error => console.error(`SMTP connection to ${settings.host}:${settings.port} failed; emails will not be delivered:`, error));
  return new SmtpMailer(transport, from);
}
