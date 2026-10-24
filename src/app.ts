import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { env } from './config/env.js';
import routes from './routes/index.js';
import { notFound } from './middlewares/notFound.js';
import { errorHandler } from './middlewares/errorHandler.js';

const app = express();

// Allow images served from /uploads to be loaded cross-origin by the frontend.
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

const corsOptions = { origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()) };
app.use(cors(corsOptions));
app.use(express.json({ limit: '100kb' }));

// Serve uploaded files with CORS so the frontend can display them.
app.use('/uploads', cors(corsOptions), express.static('uploads'));

// Slow down brute-force login/registration attempts.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { status: 'error', message: 'Too many attempts. Please try again later.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/register-student', authLimiter);
app.use('/api/schools/register', authLimiter);

app.use('/api', routes);
app.use(notFound);
app.use(errorHandler);

export default app;
