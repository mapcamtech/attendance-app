import { Router } from 'express';
import { authenticate, requireRole } from '../auth.js';
import { query } from '../db.js';

const router = Router();

router.get('/summary', authenticate, requireRole('super_admin', 'manager'), async (req, res) => {
  const organizationId = req.auth.organizationId;
  const [people, devices, today, late] = await Promise.all([
    query(`SELECT count(*)::int AS count FROM people WHERE organization_id = $1 AND status = 'active'`, [organizationId]),
    query(`SELECT count(*)::int AS count FROM devices WHERE organization_id = $1 AND status = 'active'`, [organizationId]),
    query(`SELECT count(*)::int AS count FROM attendance_records WHERE organization_id = $1 AND attendance_date = CURRENT_DATE AND status IN ('present', 'late', 'overtime')`, [organizationId]),
    query(`SELECT count(*)::int AS count FROM attendance_records WHERE organization_id = $1 AND attendance_date = CURRENT_DATE AND status = 'late'`, [organizationId]),
  ]);

  return res.json({
    people: people.rows[0].count,
    activeDevices: devices.rows[0].count,
    presentToday: today.rows[0].count,
    lateToday: late.rows[0].count,
  });
});

export default router;
