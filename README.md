# Authentication System

A Node.js authentication API built with Express, MongoDB, Redis, JWT, Zod, and BullMQ. It supports account registration, email OTP verification, login sessions, access-token refresh, and session revocation.

## Features

- Zod validation for registration, login, and OTP requests
- Unique usernames and email addresses
- SHA-256 password hashing
- Six-digit email OTP verification
- OTP expiration and verification attempt limits
- Gmail OAuth 2.0 email delivery through BullMQ
- 15-minute JWT access tokens
- Seven-day refresh tokens
- Redis-backed sessions
- Logout from one device or all devices

## Technology

| Area | Package |
|---|---|
| HTTP server | Express 5 |
| Database | MongoDB with Mongoose |
| Session and OTP storage | Redis with ioredis |
| Background jobs | BullMQ |
| Authentication | JSON Web Tokens |
| Validation | Zod |
| Email | Nodemailer |
| Development reload | Nodemon |

## Project Layout

```text
authentication-system/
├── config/             Environment, MongoDB, and Redis configuration
├── controllers/        Authentication handlers
├── middleware/         Zod validation and OTP rate limiting
├── models/             Mongoose user model
├── Queues/             BullMQ email queue
├── routes/             Express authentication routes
├── services/           Gmail email service
├── src/app.js          Express application setup
├── utils/              OTP and email template helpers
├── validation/         Zod request schemas
├── Workers/            BullMQ email worker
├── server.js           Database, Redis, and HTTP startup
└── docker-compose.yaml Local Redis service
```

## Requirements

- Node.js
- MongoDB or MongoDB Atlas
- Redis
- A Gmail account with OAuth 2.0 credentials

## Environment Configuration

Create a `.env` file in the project root:

```env
PORT=3000
MONGO_DB_URI=mongodb://localhost:27017/authentication-system
JWT_SECRET=replace-with-a-long-random-secret
REDIS_URL=redis://localhost:6379

GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
GOOGLE_REFRESH_TOKEN=your-google-oauth-refresh-token
GOOGLE_USER=your-email@example.com

NODE_ENV=development
```

`server.js` requires MongoDB and Redis to be reachable before the HTTP server starts. The application also validates the JWT and Google OAuth environment variables during startup.

## Installation

```bash
npm install
docker compose up -d
npm run dev
```

The API will be available at `http://localhost:3000/api/auth`.

Docker Compose starts Redis on `localhost:6379`.

## Authentication Flow

1. A user registers with a unique username and email address.
2. The API creates an unverified user and queues a six-digit OTP.
3. The OTP is stored in Redis as a SHA-256 hash for five minutes.
4. The user submits the OTP to verify the email.
5. The user logs in and receives a 15-minute access token.
6. The login creates a Redis session and sets a seven-day refresh-token cookie.
7. The refresh-token endpoint issues a new access token and refresh token for the current session.
8. Logout removes the current Redis session or all Redis sessions for the user.

## API Reference

Base path: `/api/auth`

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/register` | Register an account and queue an OTP |
| `POST` | `/login` | Log in and create a session |
| `GET` | `/verify-email` | Verify an email with an OTP |
| `GET` | `/resend-otp` | Resend an OTP when the previous one has expired |
| `GET` | `/get-me` | Get the authenticated user |
| `GET` | `/refresh-token` | Refresh the access and refresh tokens |
| `GET` | `/logout` | Revoke the current session |
| `GET` | `/logout-all` | Revoke every session for the user |

### Register

```http
POST /api/auth/register
Content-Type: application/json

{
  "username": "new_user",
  "email": "user@example.com",
  "password": "StrongPassword123"
}
```

Validation rules:

- `username`: 3–20 characters; letters, numbers, and underscores only
- `email`: valid email address
- `password`: 8–128 characters

### Verify Email

The verification route currently accepts a JSON body with `GET`:

```http
GET /api/auth/verify-email
Content-Type: application/json

{
  "email": "user@example.com",
  "otp": "123456"
}
```

Incorrect OTP attempts are counted in Redis. After five invalid attempts, a new OTP must be requested.

### Resend OTP

The resend route also currently accepts a JSON body with `GET`:

```http
GET /api/auth/resend-otp
Content-Type: application/json

{
  "email": "user@example.com"
}
```

An OTP cannot be resent while the existing OTP record is still active.

### Login

```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "StrongPassword123"
}
```

Example response:

```json
{
  "message": "user login successfully",
  "user": {
    "username": "new_user",
    "email": "user@example.com"
  },
  "accessToken": "<jwt>"
}
```

The response also sets a `refreshToken` cookie.

### Protected Endpoints

Send the access token as a bearer token:

```http
GET /api/auth/get-me
Authorization: Bearer <access_token>
```

Send the refresh-token cookie to refresh or revoke sessions:

```http
GET /api/auth/refresh-token
Cookie: refreshToken=<refresh_token>
```

The protected endpoints check both the JWT signature and the matching active Redis session.

## Token and Redis Data

| Data | Lifetime | Redis key |
|---|---:|---|
| OTP | 5 minutes | `otp:<email>` |
| OTP attempts | 5 minutes | `otp_attempts:<email>` |
| Login session | 7 days | `session:<userId>:<sessionId>` |
| User session IDs | 7 days | `user_sessions:<userId>` |

Access tokens expire after 15 minutes. Refresh tokens expire after seven days. Passwords and OTPs are hashed before storage or comparison. Stored refresh tokens use SHA-256 hashes rather than the original JWT value.

## Email Jobs

The application loads `Workers/email.Worker.js` through `src/app.js`. Registration and verification jobs are added to the `email-queue` BullMQ queue.

Email jobs:

- `send-otp`: sends a verification code
- `welcome-Email`: sends a welcome message after verification

Jobs receive up to three attempts and use exponential backoff with a one-second initial delay.

## Development Notes

- Use `npm run dev` to start the server with Nodemon.
- The Express server has no separate start script in `package.json`; `npm run dev` runs `server.js`.
- Email addresses are trimmed and lowercased by Zod validation.
- Registration stores passwords as SHA-256 hashes.
- Redis is required for OTPs, OTP attempt limits, and login sessions.
- The application does not currently configure CORS.

## Security

- Never commit `.env` or real database, JWT, OAuth, or refresh-token credentials.
- Use a long, randomly generated `JWT_SECRET`.
- Use HTTPS and production cookie settings outside local development.
- Rotate credentials immediately if they have been exposed.
- Add a restrictive CORS policy before exposing the API to a browser frontend.
