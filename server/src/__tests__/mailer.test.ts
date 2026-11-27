import { ConsoleMailer, Email, RecordingMailer } from '../services/Mailer';
import { MailTransport, SmtpMailer, createMailer, smtpSettingsFromEnv } from '../services/SmtpMailer';

/**
 * Class (unit) tests of the mailers. The SMTP mailer is tested with a fake
 * transport: no test opens a connection or delivers an email.
 */

const email: Email = { to: 'henrique@cin.ufpe.br', subject: 'Self-assessment request', body: 'Hello' };

/** Lets the promises already settled run their callbacks. */
const flushPromises = () => new Promise(resolve => setImmediate(resolve));

afterEach(() => jest.restoreAllMocks());

describe('RecordingMailer', () => {
  test('keeps the emails in the order they were sent, until cleared', () => {
    const mailer = new RecordingMailer();
    mailer.send(email);
    mailer.send({ ...email, to: 'matheus@cin.ufpe.br' });
    expect(mailer.sent().map(e => e.to)).toEqual(['henrique@cin.ufpe.br', 'matheus@cin.ufpe.br']);
    mailer.clear();
    expect(mailer.sent()).toEqual([]);
  });

  test('keeps copies, which the callers cannot change', () => {
    const mailer = new RecordingMailer();
    const sent = { ...email };
    mailer.send(sent);
    sent.to = 'other@cin.ufpe.br';
    mailer.sent()[0].subject = 'changed';
    expect(mailer.sent()).toEqual([email]);
  });

  test('also gives the emails to the next mailer, when there is one', () => {
    const next = { send: jest.fn() };
    new RecordingMailer(next).send(email);
    expect(next.send).toHaveBeenCalledWith(email);
  });
});

describe('ConsoleMailer', () => {
  test('writes the recipient, the subject and the body to the console', () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    new ConsoleMailer().send(email);
    const written = log.mock.calls[0][0] as string;
    expect(written).toContain('To: henrique@cin.ufpe.br');
    expect(written).toContain('Subject: Self-assessment request');
    expect(written).toContain('Hello');
  });
});

describe('SmtpMailer', () => {
  test('hands the email to the transport, from the configured sender, as plain text', () => {
    const transport: MailTransport = { sendMail: jest.fn().mockResolvedValue({}) };
    new SmtpMailer(transport, 'Teaching Assistant <prof@cin.ufpe.br>').send(email);
    expect(transport.sendMail).toHaveBeenCalledWith({
      from: 'Teaching Assistant <prof@cin.ufpe.br>',
      to: 'henrique@cin.ufpe.br',
      subject: 'Self-assessment request',
      text: 'Hello'
    });
  });

  test('does not wait for the delivery', () => {
    const transport: MailTransport = { sendMail: jest.fn(() => new Promise(() => undefined)) };
    expect(new SmtpMailer(transport, 'prof@cin.ufpe.br').send(email)).toBeUndefined();
  });

  test('reports a failed delivery on the console instead of failing the caller', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const transport: MailTransport = { sendMail: jest.fn().mockRejectedValue(new Error('connection refused')) };
    expect(() => new SmtpMailer(transport, 'prof@cin.ufpe.br').send(email)).not.toThrow();
    await flushPromises();
    expect(error).toHaveBeenCalledWith('Failed to send the email "Self-assessment request" to henrique@cin.ufpe.br:', expect.any(Error));
  });
});

describe('smtpSettingsFromEnv', () => {
  test('is null while SMTP_HOST is not set', () => {
    expect(smtpSettingsFromEnv({})).toBeNull();
    expect(smtpSettingsFromEnv({ SMTP_HOST: '  ', SMTP_USER: 'prof@cin.ufpe.br' })).toBeNull();
  });

  test('uses port 587 with STARTTLS by default, and the user as sender', () => {
    expect(smtpSettingsFromEnv({ SMTP_HOST: 'smtp.cin.ufpe.br', SMTP_USER: 'prof@cin.ufpe.br', SMTP_PASS: 'secret' })).toEqual({
      host: 'smtp.cin.ufpe.br',
      port: 587,
      secure: false,
      auth: { user: 'prof@cin.ufpe.br', pass: 'secret' },
      from: 'prof@cin.ufpe.br'
    });
  });

  test('uses TLS from the start on port 465 unless SMTP_SECURE says otherwise', () => {
    const env = { SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: '465', SMTP_USER: 'prof@gmail.com', SMTP_PASS: 'app-password' };
    expect(smtpSettingsFromEnv(env)?.secure).toBe(true);
    expect(smtpSettingsFromEnv({ ...env, SMTP_SECURE: 'false' })?.secure).toBe(false);
    expect(smtpSettingsFromEnv({ ...env, SMTP_PORT: '2525', SMTP_SECURE: 'TRUE' })?.secure).toBe(true);
  });

  test('takes MAIL_FROM as sender, and needs no authentication when no user is given', () => {
    const settings = smtpSettingsFromEnv({ SMTP_HOST: 'localhost', SMTP_PORT: '1025', MAIL_FROM: 'Teaching Assistant <ta@localhost>' });
    expect(settings).toEqual({ host: 'localhost', port: 1025, secure: false, auth: undefined, from: 'Teaching Assistant <ta@localhost>' });
  });

  test('rejects an invalid port, a user without password and a missing sender', () => {
    for (const port of ['abc', '0', '70000', '25.5']) {
      expect(() => smtpSettingsFromEnv({ SMTP_HOST: 'localhost', SMTP_PORT: port, MAIL_FROM: 'ta@localhost' })).toThrow('SMTP_PORT');
    }
    expect(() => smtpSettingsFromEnv({ SMTP_HOST: 'localhost', SMTP_USER: 'prof@cin.ufpe.br' })).toThrow('SMTP_USER and SMTP_PASS');
    expect(() => smtpSettingsFromEnv({ SMTP_HOST: 'localhost' })).toThrow('MAIL_FROM');
  });
});

describe('createMailer', () => {
  test('writes to the console while no SMTP server is configured', () => {
    expect(createMailer({})).toBeInstanceOf(ConsoleMailer);
  });

  test('delivers through SMTP when the environment configures it', async () => {
    // The connection check fails (nothing listens on the port) and is only reported
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const mailer = createMailer({ SMTP_HOST: '127.0.0.1', SMTP_PORT: '1', MAIL_FROM: 'ta@localhost' });
    expect(mailer).toBeInstanceOf(SmtpMailer);
    await new Promise(resolve => setTimeout(resolve, 200));
    expect(error).toHaveBeenCalledWith(expect.stringContaining('SMTP connection to 127.0.0.1:1 failed'), expect.anything());
  });
});
