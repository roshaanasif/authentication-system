
const { z } = require("zod");

// Registration validation
exports.registerSchema = z.object({
    body: z.object({
        username: z.string()
            .trim()
            .min(3, "Username must be at least 3 characters")
            .max(20, "Username cannot exceed 20 characters")
            .regex(
                /^[a-zA-Z0-9_]+$/,
                "Username can only contain letters, numbers and underscores"
            ),

        email: z.string()
            .trim()
            .email("Invalid email address")
            .transform(value => value.toLowerCase()),

        password: z.string()
            .min(8, "Password must contain at least 8 characters")
            .max(128, "Password cannot exceed 128 characters")
    }).strict()
});

// Login validation
exports.loginSchema = z.object({
    body: z.object({
        email: z.string()
            .trim()
            .email("Invalid email address")
            .transform(value => value.toLowerCase()),

        password: z.string()
            .min(1, "Password is required")
            .max(128, "Password is too long")
    }).strict()
});

// Email verification validation
exports.verifyEmailSchema = z.object({
    body: z.object({
        email: z.string()
            .trim()
            .email("Invalid email address")
            .transform(value => value.toLowerCase()),

        otp: z.string()
            .regex(/^\d{6}$/, "OTP must contain exactly 6 digits")
    }).strict()
});

// Resend OTP validation
exports.resendOTPSchema = z.object({
    body: z.object({
        email: z.string()
            .trim()
            .email("Invalid email address")
            .transform(value => value.toLowerCase())
    }).strict()
});
