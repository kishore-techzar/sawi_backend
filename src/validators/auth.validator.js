import { z } from 'zod';

const email = z.string().trim().email().max(255).transform(v => v.toLowerCase());
const password = z.string().min(8).max(72);

export const sendRegisterOtpSchema = z.object({
    email
});

export const verifyRegisterOtpSchema = z.object({
    email,
    otp: z.string().regex(/^\d{5}$/, 'OTP must be a 5-digit code')
});

export const completeRegisterSchema = z.object({
    registrationToken: z.string().trim().min(32, 'Registration token is required'),
    name: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().regex(/^\+[1-9]\d{7,14}$/, 'Use international format, e.g. +971501234567'),
    password,
    termsAccepted: z.literal(true)
});

export const registerSchema = z.object({
    name: z.string().trim().min(2).max(120), email,
    phone: z.string().trim().regex(/^\+[1-9]\d{7,14}$/, 'Use international format, e.g. +971501234567'),
    password, termsAccepted: z.literal(true)
});
export const loginSchema = z.object({ email, password: z.string().min(1).max(72), rememberMe: z.boolean().optional().default(false) });
export const forgotSchema = z.object({ email });
export const verifyOtpSchema = z.object({ email, otp: z.string().regex(/^\d{5}$/) });
export const resetSchema = z.object({
    resetToken: z.string().trim().min(32, 'Reset token is required'),
    newPassword: password,
    confirmPassword: z.string()
}).refine(v => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });


// For Social media login
export const googleAuthSchema = z.object({
    idToken: z.string().min(10, 'Google ID token is required'),
    rememberMe: z.boolean().optional().default(true)
});