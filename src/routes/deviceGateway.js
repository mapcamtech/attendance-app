import { Router } from 'express';
import { z } from 'zod';
import { authenticateDevice } from '../deviceAuth.js';
import { normalizeZktecoEvent } from '../integrations/zkteco.js';
import { syncAttendanceBatch } from '../services/attendanceSync.js';

const router = Router();

const batchSchema = z.object({
  batchReference: z.string().min(1).max(160),
  events: z.array(z.record(z.unknown())).min(1).max(1000),
});

async function processBatch(req, res) {
  const parsed = batchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid attendance batch' });
  }

  try {
    const events = parsed.data.events.map((event, index) => normalizeZktecoEvent(event, index));
    const result = await syncAttendanceBatch({
      device: req.device,
      batchReference: parsed.data.batchReference,
      events,
      source: 'zkteco',
    });
    return res.json(result);
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Invalid device event' });
  }
}

router.post('/zkteco/events', authenticateDevice, processBatch);
router.post('/sync', authenticateDevice, processBatch);

export default router;
