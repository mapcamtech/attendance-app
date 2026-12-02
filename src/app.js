import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import signupRouter from './routes/signup.js';
import deviceGatewayRouter from './routes/deviceGateway.js';
import dashboardRouter from './routes/dashboard.js';
import reportsRouter from './routes/reports.js';
import peopleRouter from './routes/people.js';
import modulesRouter from './routes/modules.js';

export const app = express();

app.use(helmet());
app.use(cors({ origin: config.corsOrigin || true, credentials: true }));
app.use(express.json({ limit: '1mb' }));

app.get('/', (_req, res) => res.json({ name: 'Ghana Attendance API', version: '0.1.0' }));
app.use('/health', healthRouter);
app.use('/api/auth', signupRouter);
app.use('/api/auth', authRouter);
app.use('/api/device-gateway', deviceGatewayRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/people', peopleRouter);
app.use('/api/modules', modulesRouter);

app.use((err, _req, res, _next) => {
  console.error(err);
  return res.status(500).json({ error: 'Internal server error' });
});
