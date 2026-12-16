import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private resendClient: Resend | null = null;

  constructor(private readonly configService: ConfigService) {
    this.initClient();
  }

  private initClient(): void {
    const apiKey =
      this.configService.get<string>('app.resend.apiKey') ||
      this.configService.get<string>('RESEND_API_KEY') ||
      process.env.RESEND_API_KEY;

    if (apiKey && apiKey.trim() !== '') {
      this.resendClient = new Resend(apiKey.trim());
    }
  }

  /**
   * Internal client getter for lazy initialization / dynamic configuration.
   */
  public getClient(): Resend | null {
    if (!this.resendClient) {
      this.initClient();
    }
    return this.resendClient;
  }

  /**
   * Allows setting a custom/mock Resend client instance (primarily for automated testing).
   */
  public setClient(client: Resend | null): void {
    this.resendClient = client;
  }

  /**
   * Retrieves the configured sender email address.
   */
  public getFromEmail(): string {
    return (
      this.configService.get<string>('app.resend.fromEmail') ||
      this.configService.get<string>('RESEND_FROM_EMAIL') ||
      process.env.RESEND_FROM_EMAIL ||
      'onboarding@resend.dev'
    );
  }

  /**
   * Generic email dispatch method using Resend with environment safety and error shielding.
   */
  async sendEmail(options: SendEmailOptions): Promise<void> {
    const normalizedTo = options.to.trim().toLowerCase();
    const nodeEnv =
      this.configService.get<string>('app.env') ||
      this.configService.get<string>('NODE_ENV') ||
      process.env.NODE_ENV;
    const isProduction = nodeEnv === 'production';

    const client = this.getClient();

    if (!client) {
      if (isProduction) {
        this.logger.error('RESEND_API_KEY is not configured in production environment.');
        throw new InternalServerErrorException('Failed to deliver verification email. Please try again later.');
      } else {
        this.logger.warn(`[DEV ONLY] RESEND_API_KEY is not configured. Skipped email delivery to ${normalizedTo}.`);
        return;
      }
    }

    try {
      const from = this.getFromEmail();
      const response = await client.emails.send({
        from,
        to: [normalizedTo],
        subject: options.subject,
        html: options.html,
        text: options.text,
      });

      if (response.error) {
        // Log provider error without leaking secrets or raw OTPs
        this.logger.error(`Resend API error sending email to ${normalizedTo}: ${response.error.name} - ${response.error.message}`);
        throw new InternalServerErrorException('Failed to deliver verification email. Please try requesting a new code.');
      }

      this.logger.log(`Email successfully dispatched via Resend to ${normalizedTo} (ID: ${response.data?.id})`);
    } catch (error: any) {
      if (error instanceof InternalServerErrorException) {
        throw error;
      }
      this.logger.error(`Unexpected failure while dispatching email via Resend to ${normalizedTo}: ${error.message}`);
      throw new InternalServerErrorException('Failed to deliver verification email. Please try requesting a new code.');
    }
  }

  /**
   * Dispatches the 6-digit registration OTP verification email.
   */
  async sendRegistrationOtp(email: string, otp: string): Promise<void> {
    const subject = 'BracTrac - Verification Code';

    const text = [
      'Welcome to BracTrac!',
      '',
      `Your verification code is: ${otp}`,
      '',
      'This code is valid for 10 minutes. For security reasons, please do not share this code with anyone.',
      '',
      'If you did not request this verification code, please ignore this email.',
      '',
      '— The BracTrac Team',
    ].join('\n');

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>BracTrac Verification Code</title>
</head>
<body style="margin: 0; padding: 0; background-color: #09090b; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f4f4f5;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #09090b; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 520px; background-color: #18181b; border: 1px solid #27272a; border-radius: 12px; padding: 36px; text-align: left;">
          <tr>
            <td style="padding-bottom: 24px;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #ffffff; letter-spacing: -0.5px;">BracTrac</h1>
            </td>
          </tr>
          <tr>
            <td style="padding-bottom: 16px; font-size: 16px; line-height: 24px; color: #e4e4e7;">
              Welcome to <strong>BracTrac</strong>!
            </td>
          </tr>
          <tr>
            <td style="padding-bottom: 24px; font-size: 15px; line-height: 22px; color: #a1a1aa;">
              Please use the verification code below to verify your email address and activate your account:
            </td>
          </tr>
          <tr>
            <td align="center" style="padding-bottom: 24px;">
              <div style="display: inline-block; background-color: #27272a; border: 1px solid #3f3f46; border-radius: 8px; padding: 16px 32px; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #38bdf8; font-family: monospace;">
                ${otp}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding-bottom: 12px; font-size: 14px; line-height: 20px; color: #a1a1aa;">
              ⏱ This code is valid for <strong>10 minutes</strong>.
            </td>
          </tr>
          <tr>
            <td style="padding-bottom: 24px; font-size: 14px; line-height: 20px; color: #ef4444;">
              🔒 For your security, never share this verification code with anyone.
            </td>
          </tr>
          <tr>
            <td style="border-top: 1px solid #27272a; padding-top: 20px; font-size: 13px; line-height: 18px; color: #71717a;">
              If you did not create an account on BracTrac, you can safely ignore this email.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim();

    await this.sendEmail({
      to: email,
      subject,
      text,
      html,
    });
  }

  /**
   * Dispatches the 6-digit password reset OTP verification email.
   */
  async sendPasswordResetOtp(email: string, otp: string): Promise<void> {
    const subject = 'BracTrac - Password Reset Verification Code';

    const text = [
      'BracTrac Password Reset',
      '',
      `Your password reset verification code is: ${otp}`,
      '',
      'This code is valid for 10 minutes. For security reasons, please do not share this code with anyone.',
      '',
      'If you did not request a password reset, please ignore this email and your password will remain unchanged.',
      '',
      '— The BracTrac Team',
    ].join('\n');

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>BracTrac Password Reset Code</title>
</head>
<body style="margin: 0; padding: 0; background-color: #09090b; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f4f4f5;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #09090b; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 520px; background-color: #18181b; border: 1px solid #27272a; border-radius: 12px; padding: 36px; text-align: left;">
          <tr>
            <td style="padding-bottom: 24px;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #ffffff; letter-spacing: -0.5px;">BracTrac</h1>
            </td>
          </tr>
          <tr>
            <td style="padding-bottom: 16px; font-size: 16px; line-height: 24px; color: #e4e4e7;">
              Password Reset Request
            </td>
          </tr>
          <tr>
            <td style="padding-bottom: 24px; font-size: 15px; line-height: 22px; color: #a1a1aa;">
              Use the password reset verification code below to reset your <strong>BracTrac</strong> account password:
            </td>
          </tr>
          <tr>
            <td align="center" style="padding-bottom: 24px;">
              <div style="display: inline-block; background-color: #27272a; border: 1px solid #3f3f46; border-radius: 8px; padding: 16px 32px; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #f59e0b; font-family: monospace;">
                ${otp}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding-bottom: 12px; font-size: 14px; line-height: 20px; color: #a1a1aa;">
              ⏱ This code is valid for <strong>10 minutes</strong>.
            </td>
          </tr>
          <tr>
            <td style="padding-bottom: 24px; font-size: 14px; line-height: 20px; color: #ef4444;">
              🔒 For your security, never share this verification code with anyone.
            </td>
          </tr>
          <tr>
            <td style="border-top: 1px solid #27272a; padding-top: 20px; font-size: 13px; line-height: 18px; color: #71717a;">
              If you did not request a password reset, you can safely ignore this email and your password will remain unchanged.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim();

    await this.sendEmail({
      to: email,
      subject,
      text,
      html,
    });
  }
}
