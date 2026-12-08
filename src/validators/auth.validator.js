import { z } from 'zod';

const email = z
    .string({ required_error: 'Email is required' })
    .trim()
    .min(1, 'Email is required')
    .email('Please enter a valid email address')
    .max(255, 'Email must not exceed 255 characters')
    .transform((v) => v.toLowerCase());

const password = z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters long')
    .max(72, 'Password must not exceed 72 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character');

const phone = z
    .string({ required_error: 'Phone number is required' })
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/, 'Use international format, e.g. +971501234567');

const otp = z
    .string({ required_error: 'OTP is required' })
    .trim()
    .regex(/^\d{5}$/, 'OTP must be a 5-digit code');

const termsAccepted = z.literal(true, {
    errorMap: () => ({ message: 'You must accept the terms and conditions' }),
});

export const sendRegisterOtpSchema = z.object({
    email,
});

export const verifyRegisterOtpSchema = z.object({
    email,
    otp,
});

export const completeRegisterSchema = z.object({
    registrationToken: z
        .string({ required_error: 'Registration token is required' })
        .trim()
        .min(32, 'Registration token is required'),
    name: z
        .string()
        .trim()
        .min(2, 'Name must be at least 2 characters')
        .max(120, 'Name must not exceed 120 characters')
        .optional(),
    phone,
    password,
    termsAccepted,
});

export const registerSchema = z.object({
    name: z
        .string({ required_error: 'Name is required' })
        .trim()
        .min(2, 'Name must be at least 2 characters')
        .max(120, 'Name must not exceed 120 characters'),
    email,
    phone,
    password,
    termsAccepted,
});

export const loginSchema = z.object({
    email,
    password: z
        .string({ required_error: 'Password is required' })
        .min(1, 'Password is required')
        .max(72, 'Password must not exceed 72 characters'),
    rememberMe: z.boolean().optional().default(false),
});

export const forgotSchema = z.object({
    email,
});

export const verifyOtpSchema = z.object({
    email,
    otp,
});

export const resetSchema = z.object({
    resetToken: z
        .string({ required_error: 'Reset token is required' })
        .trim()
        .min(32, 'Reset token is required'),
    newPassword: password,
    confirmPassword: z.string({ required_error: 'Confirm password is required' }),
})
    .refine((v) => v.newPassword === v.confirmPassword, {
        path: ['confirmPassword'],
        message: 'Passwords do not match',
    });

// For Social media login
export const googleAuthSchema = z.object({
    idToken: z
        .string({ required_error: 'Google ID token is required' })
        .min(10, 'Google ID token is required'),
    rememberMe: z.boolean().optional().default(true),
});

// User flow reinstateRequestSchema
export const reinstateRequestSchema = z.object({
    email,
    message: z
        .string({ required_error: 'Message is required' })
        .trim()
        .min(10, 'Please provide at least 10 characters explaining your request')
        .max(1000, 'Message must not exceed 1000 characters'),
});