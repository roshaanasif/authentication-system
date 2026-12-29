const express = require("express");
// const router = express.Router();

const authRouter=express.Router();
const authControllers=require('../controllers/auth.controllers')
const rateLimitter =require("../middleware/otpRateLimiter")
const { validate } = require("../middleware/validate.middleware");
const {
    registerSchema,
    loginSchema,
    verifyEmailSchema,
    resendOTPSchema
} = require("../validation/auth-validation");

const swaggerUi = require("swagger-ui-express");
const swaggerSpec = require("../config/swagger/swagger");

authRouter.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Log in and create an authentication session
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: ali@example.com
 *               password:
 *                 type: string
 *                 format: password
 *                 example: Password123
 *     responses:
 *       200:
 *         description: Login successful; sets the refreshToken HTTP-only cookie
 *       400:
 *         description: Request validation failed
 *       401:
 *         description: Invalid credentials or email is not verified
 *       500:
 *         description: Internal server error
 */
authRouter.post('/login', validate(loginSchema), authControllers.login);

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Register a new user and queue an email verification OTP
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username, email, password]
 *             properties:
 *               username:
 *                 type: string
 *                 minLength: 3
 *                 maxLength: 20
 *                 pattern: '^[a-zA-Z0-9_]+$'
 *                 example: ali_123
 *               email:
 *                 type: string
 *                 format: email
 *                 example: ali@example.com
 *               password:
 *                 type: string
 *                 format: password
 *                 minLength: 8
 *                 maxLength: 128
 *                 example: Password123
 *     responses:
 *       201:
 *         description: User registered and verification email queued
 *       400:
 *         description: Request validation failed
 *       409:
 *         description: Username or email already exists
 *       500:
 *         description: Internal server error
 */
authRouter.post('/register', validate(registerSchema), authControllers.register);

/**
 * @swagger
 * /api/auth/get-me:
 *   get:
 *     summary: Get the currently authenticated user
 *     tags: [Authentication]
 *     parameters:
 *       - in: header
 *         name: Authorization
 *         required: true
 *         schema:
 *           type: string
 *         description: Bearer access token
 *         example: Bearer <access_token>
 *     responses:
 *       200:
 *         description: Authenticated user details
 *       401:
 *         description: Access token missing or session expired/revoked
 *       404:
 *         description: User not found
 */
authRouter.get('/get-me', authControllers.getMe);

/**
 * @swagger
 * /api/auth/refresh-token:
 *   get:
 *     summary: Rotate the refresh token and issue a new access token
 *     tags: [Authentication]
 *     parameters:
 *       - in: cookie
 *         name: refreshToken
 *         required: true
 *         schema:
 *           type: string
 *         description: Refresh token set by the login endpoint
 *     responses:
 *       200:
 *         description: New access token returned and refreshToken cookie rotated
 *       400:
 *         description: Refresh token cookie is missing
 *       401:
 *         description: User, session, or refresh token is invalid
 */
authRouter.get('/refresh-token',authControllers.refreshToken);

/**
 * @swagger
 * /api/auth/logout:
 *   get:
 *     summary: Revoke the current login session
 *     tags: [Authentication]
 *     parameters:
 *       - in: cookie
 *         name: refreshToken
 *         required: true
 *         schema:
 *           type: string
 *         description: Refresh token for the session to revoke
 *     responses:
 *       200:
 *         description: Session revoked and refreshToken cookie cleared
 *       400:
 *         description: Refresh token cookie is missing
 *       401:
 *         description: User, session, or refresh token is invalid
 */
authRouter.get('/logout',authControllers.logOut);

/**
 * @swagger
 * /api/auth/logout-all:
 *   get:
 *     summary: Revoke all login sessions for the current user
 *     tags: [Authentication]
 *     parameters:
 *       - in: cookie
 *         name: refreshToken
 *         required: true
 *         schema:
 *           type: string
 *         description: Refresh token for a session belonging to the user
 *     responses:
 *       200:
 *         description: All sessions revoked and refreshToken cookie cleared
 *       400:
 *         description: Refresh token cookie is missing
 *       401:
 *         description: User, session, or refresh token is invalid
 */
authRouter.get('/logout-all',authControllers.logOutAll);

/**
 * @swagger
 * /api/auth/verify-email:
 *   get:
 *     summary: Verify a user's email address with an OTP
 *     description: This existing GET endpoint reads email and otp from a JSON request body.
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, otp]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: ali@example.com
 *               otp:
 *                 type: string
 *                 pattern: '^\\d{6}$'
 *                 example: '123456'
 *     responses:
 *       200:
 *         description: Email verified successfully
 *       400:
 *         description: Request validation failed or OTP expired
 *       401:
 *         description: OTP is invalid
 *       404:
 *         description: User not found
 *       429:
 *         description: Maximum OTP verification attempts exceeded
 */
authRouter.get('/verify-email',validate(verifyEmailSchema),rateLimitter, authControllers.verifyEmail);

/**
 * @swagger
 * /api/auth/resend-otp:
 *   get:
 *     summary: Request a new email verification OTP
 *     description: This existing GET endpoint reads email from a JSON request body. A new OTP is only issued after the previous OTP expires.
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: ali@example.com
 *     responses:
 *       200:
 *         description: New OTP queued for delivery
 *       400:
 *         description: Request validation failed, user already verified, or OTP is still active
 *       404:
 *         description: User not found
 */
authRouter.get('/resend-otp',validate(resendOTPSchema), authControllers.resendOTP);

module.exports=authRouter

