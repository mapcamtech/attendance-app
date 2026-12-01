import bcrypt from 'bcryptjs';
import { query } from './db.js';

export async function authenticateDevice(req, res, next) {
  const deviceId = req.header('x-device-id');
  const deviceSecret = req.header('x-device-secret');

  if (!deviceId || !deviceSecret) {
    return res.status(401).json({ error: 'Device authentication required' });
  }

  const result = await query(
    `SELECT id, organization_id, credential_hash, status
     FROM devices
     WHERE id = $1
     LIMIT 1`,
    [deviceId]
  );

  const device = result.rows[0];
  if (!device || device.status !== 'active') {
    return res.status(401).json({ error: 'Unknown or disabled device' });
  }

  const valid = await bcrypt.compare(deviceSecret, device.credential_hash);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid device credentials' });
  }

  req.device = device;
  return next();
}
