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

const OTP_TEMPLATES = {
    register: {
        subject: 'SAWI - Verify Your Email OTP',
        heading: 'SAWI Account Verification',
        intro: 'Use the verification code below to verify your email and complete your SAWI registration:'
    },
    reset: {
        subject: 'SAWI - Password Reset OTP',
        heading: 'SAWI Password Reset',
        intro: 'Use the verification code below to reset your SAWI password:'
    }
};

export async function sendOtpEmail(to, otp, purpose = 'reset') {
    try {
        if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
            throw new Error('SMTP configuration is missing');
        }

        const tpl = OTP_TEMPLATES[purpose] || OTP_TEMPLATES.reset;

        return await transporter.sendMail({
            from: process.env.MAIL_FROM || process.env.SMTP_USER,
            to,
            subject: tpl.subject,
            text: `${tpl.heading}: Your SAWI verification code is ${otp}. It expires in 5 minutes.`,
            html: `
                <h2>${tpl.heading}</h2>
                <p>${tpl.intro}</p>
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

// export async function sendPasswordResetOtp(to, otp) {
//     return sendOtpEmail(to, otp, 'reset');
// }