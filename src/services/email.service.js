import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: String(process.env.SMTP_SECURE) === 'true',
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD
    },
    tls: {
        rejectUnauthorized: false
    }
});

// Local logo path inside D:\SAWI\sawi_backend\uploads
const LOGO_FILE_PATH = path.join(process.cwd(), 'uploads', 'branding/Sawi_logo.png');

const OTP_TEMPLATES = {
    register: {
        subject: 'SAWI - Verify Your Email OTP',
        heading: 'Verify Your Email Address',
        intro: 'Welcome to SAWI! Use the verification code below to complete your registration:'
    },
    reset: {
        subject: 'SAWI - Password Reset OTP',
        heading: 'Reset Your Password',
        intro: 'We received a request to reset your SAWI account password. Use the verification code below:'
    }
};

export async function sendOtpEmail(to, otp, purpose = 'reset') {
    try {
        if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
            throw new Error('SMTP configuration is missing');
        }

        const tpl = OTP_TEMPLATES[purpose] || OTP_TEMPLATES.reset;
        const hasLogoFile = fs.existsSync(LOGO_FILE_PATH);
        const year = new Date().getFullYear();

        const headerLogo = hasLogoFile
            ? `<img src="cid:sawi-logo" alt="SAWI" width="136" style="display:block;width:136px;height:auto;border:0;outline:none;text-decoration:none;" />`
            : `<span style="font-size:20px;font-weight:800;letter-spacing:2px;color:#FACC15;">SAWI</span>`;

        const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${tpl.subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F6F8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F4F6F8;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;">
          
          <!-- Compact Header for Yellow Logo -->
          <tr>
            <td style="padding:14px 24px;background-color:#46050D;border-bottom:1px solid #1F2937;">
              ${headerLogo}
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:28px 32px;">
              <h2 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#111827;">
                ${tpl.heading}
              </h2>
              <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#4B5563;">
                ${tpl.intro}
              </p>

              <!-- OTP Box -->
              <div style="margin:0 0 22px;padding:16px;background-color:#F8FAFC;border:1px dashed #46050D;border-radius:8px;text-align:center;">
                <span style="font-size:32px;font-weight:700;letter-spacing:8px;color:#46050D;font-family:'Courier New',monospace;">
                  ${otp}
                </span>
              </div>

              <p style="margin:0 0 8px;font-size:14px;color:#374151;">
                This code will expire in <strong>5 minutes</strong>.
              </p>
              <p style="margin:0;font-size:13px;line-height:1.5;color:#6B7280;">
                If you did not request this code, please ignore this email or contact our support team. Never share this OTP with anyone.
              </p>
            </td>
          </tr>

          <!-- Professional Footer -->
          <tr>
            <td style="padding:18px 32px;background-color:#F9FAFB;border-top:1px solid #E5E7EB;">
              <p style="margin:0 0 6px;font-size:13px;font-weight:600;color:#111827;">
                From Team SAWI
              </p>
              <p style="margin:0 0 12px;font-size:12px;color:#6B7280;">
                SAWI UAE Marketplace • Buy &amp; Sell Locally with Confidence
              </p>
              <p style="margin:0;font-size:11px;color:#9CA3AF;">
                &copy; ${year} SAWI. All rights reserved. This is an automated message, please do not reply directly.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

        const mailOptions = {
            from: process.env.MAIL_FROM || `"SAWI" <${process.env.SMTP_USER}>`,
            to,
            subject: tpl.subject,
            text: `${tpl.heading}: Your SAWI verification code is ${otp}. It expires in 5 minutes.\n\nFrom Team SAWI`,
            html
        };

        if (hasLogoFile) {
            mailOptions.attachments = [
                {
                    filename: 'sawi-logo.png',
                    path: LOGO_FILE_PATH,
                    cid: 'sawi-logo'
                }
            ];
        }

        return await transporter.sendMail(mailOptions);
    } catch (error) {
        console.error('[EMAIL ERROR]', {
            message: error.message,
            code: error.code,
            response: error.response
        });

        throw error;
    }
}
const escapeHtml = (value = '') =>
    String(value).replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    }[char]));

//  Sends the reinstatement notice after an admin approves an appeal ticket.

export async function sendReinstatementEmail({ to, userName, ticketReference }) {
    try {
        if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
            throw new Error('SMTP configuration is missing');
        }

        const safeName = escapeHtml(userName || 'there');
        const safeReference = escapeHtml(ticketReference || '');
        const year = new Date().getFullYear();
        const hasLogoFile = fs.existsSync(LOGO_FILE_PATH);
        const headerLogo = hasLogoFile
            ? `<img src="cid:sawi-logo" alt="SAWI" width="136" style="display:block;width:136px;height:auto;border:0;outline:none;text-decoration:none;" />`
            : `<span style="font-size:20px;font-weight:800;letter-spacing:2px;color:#FACC15;">SAWI</span>`;

        const subject = 'SAWI - Your account has been reinstated';
        const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F6F8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F4F6F8;padding:20px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;">
          <tr>
            <td style="padding:12px 20px;background-color:#46050D;border-bottom:1px solid #1F2937;">
              ${headerLogo}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 20px 0;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#ECFDF5;border:1px solid #A7F3D0;border-radius:8px;">
                <tr>
                  <td style="padding:10px 14px 6px;">
                    <span style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#047857;">Ticket ID</span><br />
                    <strong style="font-size:15px;color:#065F46;word-break:break-word;">${safeReference || 'N/A'}</strong>
                  </td>
                </tr>
                <tr>
                  <td style="padding:8px 14px 10px;border-top:1px solid #A7F3D0;">
                    <span style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#047857;">Response</span><br />
                    <strong style="font-size:14px;color:#065F46;">Appeal approved &mdash; Account reinstated</strong>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 20px 24px;">
              <h2 style="margin:0 0 12px;font-size:18px;font-weight:700;color:#111827;">Your SAWI account is active again</h2>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#4B5563;">Hi ${safeName},</p>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#4B5563;">
                We have reviewed your reinstatement request and reinstated your SAWI account. You can sign in again, and your listings are visible on the marketplace.
              </p>
              <p style="margin:0;font-size:13px;line-height:1.6;color:#6B7280;">
                Please continue to follow our community guidelines. If you have any questions, reply to this email or contact our support team.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 20px;background-color:#F9FAFB;border-top:1px solid #E5E7EB;">
              <p style="margin:0 0 4px;font-size:13px;font-weight:600;color:#111827;">From Team SAWI</p>
              <p style="margin:0 0 8px;font-size:12px;color:#6B7280;">SAWI UAE Marketplace - Buy &amp; Sell Locally with Confidence</p>
              <p style="margin:0;font-size:11px;color:#9CA3AF;">&copy; ${year} SAWI. All rights reserved. This is an automated message, please do not reply directly.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

        const mailOptions = {
            from: process.env.MAIL_FROM || `"SAWI" <${process.env.SMTP_USER}>`,
            to,
            subject,
            text: `Hi ${userName || 'there'}, your SAWI account has been reinstated. Your listings are visible again. Support ticket reference: ${ticketReference || ''}. From Team SAWI`,
            html,
        };

        if (hasLogoFile) {
            mailOptions.attachments = [
                {
                    filename: 'sawi-logo.png',
                    path: LOGO_FILE_PATH,
                    cid: 'sawi-logo',
                },
            ];
        }

        return await transporter.sendMail(mailOptions);
    } catch (error) {
        console.error('[REINSTATEMENT EMAIL ERROR]', {
            message: error.message,
            code: error.code,
            response: error.response,
        });
        throw error;
    }
}

//  Sends the decision notice when an admin keeps an account suspended afterreviewing an appeal ticket. The admin-provided reason is included in the email.

export async function sendKeepSuspendedEmail({ to, userName, ticketReference, reason }) {
    try {
        if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
            throw new Error('SMTP configuration is missing');
        }

        const safeName = escapeHtml(userName || 'there');
        const safeReference = escapeHtml(ticketReference || '');
        const safeReason = escapeHtml(reason || '').replace(/\r?\n/g, '<br />');
        const year = new Date().getFullYear();
        const hasLogoFile = fs.existsSync(LOGO_FILE_PATH);
        const headerLogo = hasLogoFile
            ? `<img src="cid:sawi-logo" alt="SAWI" width="136" style="display:block;width:136px;height:auto;border:0;outline:none;text-decoration:none;" />`
            : `<span style="font-size:20px;font-weight:800;letter-spacing:2px;color:#FACC15;">SAWI</span>`;

        const subject = 'SAWI - Update on your reinstatement request';
        const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F6F8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F4F6F8;padding:20px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;">
          <tr>
            <td style="padding:12px 20px;background-color:#46050D;border-bottom:1px solid #1F2937;">
              ${headerLogo}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 20px 0;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FEF2F2;border:1px solid #FECACA;border-radius:8px;">
                <tr>
                  <td style="padding:10px 14px 6px;">
                    <span style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#B91C1C;">Ticket ID</span><br />
                    <strong style="font-size:15px;color:#991B1B;word-break:break-word;">${safeReference || 'N/A'}</strong>
                  </td>
                </tr>
                <tr>
                  <td style="padding:8px 14px 10px;border-top:1px solid #FECACA;">
                    <span style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#B91C1C;">Response</span><br />
                    <strong style="font-size:14px;color:#991B1B;">Appeal reviewed &mdash; Account remains suspended</strong>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 20px 24px;">
              <h2 style="margin:0 0 12px;font-size:18px;font-weight:700;color:#111827;">Your account remains suspended</h2>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#4B5563;">Hi ${safeName},</p>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#4B5563;">
                We have reviewed your reinstatement request. After review, your SAWI account will remain suspended.
              </p>
              <div style="margin:0 0 16px;padding:12px 14px;background-color:#F8FAFC;border:1px dashed #46050D;border-radius:8px;">
                <span style="font-size:12px;color:#6B7280;">Reason</span><br />
                <span style="font-size:14px;line-height:1.6;color:#111827;white-space:pre-line;word-break:break-word;">${safeReason}</span>
              </div>
              <p style="margin:0;font-size:13px;line-height:1.6;color:#6B7280;">
                If you have any questions, reply to this email or contact our support team.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 20px;background-color:#F9FAFB;border-top:1px solid #E5E7EB;">
              <p style="margin:0 0 4px;font-size:13px;font-weight:600;color:#111827;">From Team SAWI</p>
              <p style="margin:0 0 8px;font-size:12px;color:#6B7280;">SAWI UAE Marketplace - Buy &amp; Sell Locally with Confidence</p>
              <p style="margin:0;font-size:11px;color:#9CA3AF;">&copy; ${year} SAWI. All rights reserved. This is an automated message, please do not reply directly.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

        const mailOptions = {
            from: process.env.MAIL_FROM || `"SAWI" <${process.env.SMTP_USER}>`,
            to,
            subject,
            text: `Hi ${userName || 'there'}, we reviewed your reinstatement request and your SAWI account will remain suspended.\n\nReason: ${reason || ''}\n\nSupport ticket reference: ${ticketReference || ''}\n\nFrom Team SAWI`,
            html,
        };

        if (hasLogoFile) {
            mailOptions.attachments = [
                {
                    filename: 'sawi-logo.png',
                    path: LOGO_FILE_PATH,
                    cid: 'sawi-logo',
                },
            ];
        }

        return await transporter.sendMail(mailOptions);
    } catch (error) {
        console.error('[KEEP SUSPENDED EMAIL ERROR]', {
            message: error.message,
            code: error.code,
            response: error.response,
        });
        throw error;
    }
}

//  Sends the initial notice when an admin suspends a user account, including the suspension reason and the ticket reference when one is available.

export async function sendAccountSuspendedEmail({ to, userName, reason, ticketReference = '' }) {
    try {
        if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
            throw new Error('SMTP configuration is missing');
        }

        const safeName = escapeHtml(userName || 'there');
        const safeReason = escapeHtml(reason || '').replace(/\r?\n/g, '<br />');
        const safeReference = escapeHtml(ticketReference || '');
        const year = new Date().getFullYear();
        const hasLogoFile = fs.existsSync(LOGO_FILE_PATH);
        const headerLogo = hasLogoFile
            ? `<img src="cid:sawi-logo" alt="SAWI" width="136" style="display:block;width:136px;height:auto;border:0;outline:none;text-decoration:none;" />`
            : `<span style="font-size:20px;font-weight:800;letter-spacing:2px;color:#FACC15;">SAWI</span>`;

        const subject = 'SAWI - Your account has been suspended';
        const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F6F8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F4F6F8;padding:20px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;">
          <tr>
            <td style="padding:12px 20px;background-color:#46050D;border-bottom:1px solid #1F2937;">
              ${headerLogo}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 20px 0;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FEF2F2;border:1px solid #FECACA;border-radius:8px;">
                <tr>
                  <td style="padding:10px 14px 6px;">
                    <span style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#B91C1C;">${safeReference ? 'Ticket ID' : 'Account Status'}</span><br />
                    <strong style="font-size:15px;color:#991B1B;word-break:break-word;">${safeReference || 'Suspended'}</strong>
                  </td>
                </tr>
                <tr>
                  <td style="padding:8px 14px 10px;border-top:1px solid #FECACA;">
                    ${safeReference ? '<span style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#B91C1C;">Response</span><br />' : ''}
                    <strong style="font-size:14px;color:#991B1B;">Account suspended</strong>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 20px 24px;">
              <h2 style="margin:0 0 12px;font-size:18px;font-weight:700;color:#111827;">Your SAWI account has been suspended</h2>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#4B5563;">Hi ${safeName},</p>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#4B5563;">
                Your SAWI account has been suspended and you have been signed out. You will not be able to post, comment or message while the account is suspended.
              </p>
              <div style="margin:0 0 16px;padding:12px 14px;background-color:#F8FAFC;border:1px dashed #46050D;border-radius:8px;">
                <span style="font-size:12px;color:#6B7280;">Reason</span><br />
                <span style="font-size:14px;line-height:1.6;color:#111827;white-space:pre-line;word-break:break-word;">${safeReason}</span>
              </div>
              <p style="margin:0;font-size:13px;line-height:1.6;color:#6B7280;">
                If you believe this was a mistake or want to appeal, you can submit a reinstatement request from the sign-in screen. If you have any questions, reply to this email or contact our support team.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 20px;background-color:#F9FAFB;border-top:1px solid #E5E7EB;">
              <p style="margin:0 0 4px;font-size:13px;font-weight:600;color:#111827;">From Team SAWI</p>
              <p style="margin:0 0 8px;font-size:12px;color:#6B7280;">SAWI UAE Marketplace - Buy &amp; Sell Locally with Confidence</p>
              <p style="margin:0;font-size:11px;color:#9CA3AF;">&copy; ${year} SAWI. All rights reserved. This is an automated message, please do not reply directly.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

        const mailOptions = {
            from: process.env.MAIL_FROM || `"SAWI" <${process.env.SMTP_USER}>`,
            to,
            subject,
            text: `Hi ${userName || 'there'}, your SAWI account has been suspended.\n\nReason: ${reason || ''}${ticketReference ? `\n\nSupport ticket reference: ${ticketReference}` : ''}\n\nIf you want to appeal, submit a reinstatement request from the sign-in screen.\n\nFrom Team SAWI`,
            html,
        };

        if (hasLogoFile) {
            mailOptions.attachments = [
                {
                    filename: 'sawi-logo.png',
                    path: LOGO_FILE_PATH,
                    cid: 'sawi-logo',
                },
            ];
        }

        return await transporter.sendMail(mailOptions);
    } catch (error) {
        console.error('[ACCOUNT SUSPENDED EMAIL ERROR]', {
            message: error.message,
            code: error.code,
            response: error.response,
        });
        throw error;
    }
}
