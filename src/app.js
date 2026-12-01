import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import deviceGatewayRouter from './routes/deviceGateway.js';

export const app = express();

app.use(helmet());
app.use(cors({ origin: config.corsOrigin || true, credentials: true }));
app.use(express.json({ limit: '1mb' }));

app.get('/', (_req, res) => res.json({ name: 'Ghana Attendance API', version: '0.1.0' }));
app.use('/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/device-gateway', deviceGatewayRouter);

app.use((err, _req, res, _next) => {
  console.error(err);
  return res.status(500).json({ error: 'Internal server error' });
});
