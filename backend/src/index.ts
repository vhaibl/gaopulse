import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import path from 'path';
import { logger } from './utils/logger';
import authRoutes from './api/routes/authRoutes';
import oauthRoutes from './api/routes/oauthRoutes';
import projectRoutes from './api/routes/projectRoutes';
import repositoryRoutes from './api/routes/repositoryRoutes';
import documentRoutes from './api/routes/documentRoutes';
import syncRoutes from './api/routes/syncRoutes';
import issuesRoutes from './api/routes/issuesRoutes';
import orchestrationRoutes from './api/routes/orchestrationRoutes';
import invitationRoutes from './api/routes/invitationRoutes';

// Load .env from project root
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const app: Express = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(helmet());
// CORS: allow the configured frontend origin plus common loopback dev
// origins (localhost and 127.0.0.1 resolve to different browser origins, so
// both must be permitted in development).
const configuredFrontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
const allowedOrigins = new Set<string>([configuredFrontendUrl]);
for (const host of ['localhost', '127.0.0.1']) {
  for (const port of ['3000', '3001', '3002', '3003']) {
    allowedOrigins.add(`http://${host}:${port}`);
  }
}
app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (no Origin header, e.g. curl, server-to-server)
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS: origin ${origin} not allowed`));
    }
  },
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Request logging
app.use((req: Request, _res: Response, next: NextFunction) => {
  logger.info(`${req.method} ${req.path}`);
  next();
});

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API routes
app.get('/api', (_req: Request, res: Response) => {
  res.json({
    message: 'GaoPulse API Server',
    version: '1.0.0'
  });
});

// Auth routes
app.use('/api/auth', authRoutes);

// OAuth routes (GitCode)
app.use('/api/auth', oauthRoutes);

// Project routes
app.use('/api/projects', projectRoutes);

// Sync routes (issues and pull requests) - MUST BE BEFORE repositoryRoutes
app.use('/api/repositories', syncRoutes);

// Repository routes
app.use('/api/repositories', repositoryRoutes);
app.use('/api', repositoryRoutes);

// Issues and PRs routes (relations)
app.use('/api/issues', issuesRoutes);
app.use('/api', issuesRoutes);

// Document routes (/api/projects/:projectId/documents, /api/documents/..., /api/comments/...)
app.use('/api', documentRoutes);

// Invitation routes
app.use('/api', invitationRoutes);

// Orchestration control panel routes (canonical agent monitoring)
app.use('/api/orchestration', orchestrationRoutes);

// Error handling
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  logger.error(`Error: ${err.message}`, { stack: err.stack });
  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not found' });
});

// Start server
app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
  logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

export default app;
