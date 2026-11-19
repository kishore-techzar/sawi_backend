// import nodemailer from 'nodemailer';

// const transporter = nodemailer.createTransport({
//     host: process.env.SMTP_HOST,
//     port: Number(process.env.SMTP_PORT || 587),
//     secure: String(process.env.SMTP_SECURE) === 'true',
//     auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
// });

// export async function sendPasswordResetOtp(to, otp) {
//     if (!process.env.SMTP_HOST || !process.env.SMTP_USER) throw new Error('SMTP is not configured');
//     await transporter.sendMail({
//         from: process.env.MAIL_FROM || process.env.SMTP_USER,
//         to,
//         subject: 'SAWI password reset code',
//         text: `Your SAWI password reset code is ${otp}. It expires in 5 minutes. If you did not request this, ignore this email.`,
//         html: `<p>Your SAWI password reset code is:</p><h2>${otp}</h2><p>This code expires in 5 minutes.</p><p>If you did not request this, ignore this email.</p>`
//     });
// }


import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE) === 'true',
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD
    }
});

export async function sendPasswordResetOtp(to, otp) {
    try {
        if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
            throw new Error('SMTP configuration is missing');
        }

        return await transporter.sendMail({
            from: process.env.MAIL_FROM || process.env.SMTP_USER,
            to,
            subject: 'SAWI - Password Reset OTP',
            text: `Your SAWI verification code is ${otp}. It expires in 5 minutes.`,
            html: `
                <h2>SAWI Password Reset</h2>
                <h1>${otp}</h1>
                <p>Your verification code expires in 5 minutes.</p>
            `
        });

    } catch (error) {
        console.error('[EMAIL ERROR]', {
            message: error.message,
            code: error.code,
            response: error.response
        });

        throw error;
    }
}