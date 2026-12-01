import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../auth.js';
import { query } from '../db.js';

const router = Router();
const filtersSchema = z.object({
  from: z.string().date(),
  to: z.string().date(),
});

router.get('/attendance', authenticate, requireRole('super_admin', 'manager'), async (req, res) => {
  const parsed = filtersSchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: 'from and to dates are required in YYYY-MM-DD format' });
  }

  const result = await query(
    `SELECT ar.attendance_date, ar.status, ar.first_check_in, ar.last_check_out,
            ar.minutes_late, ar.overtime_minutes,
            p.id AS person_id, p.external_reference, p.first_name, p.last_name,
            l.name AS location_name
     FROM attendance_records ar
     JOIN people p ON p.id = ar.person_id
     LEFT JOIN locations l ON l.id = ar.location_id
     WHERE ar.organization_id = $1
       AND ar.attendance_date BETWEEN $2::date AND $3::date
     ORDER BY ar.attendance_date DESC, p.last_name, p.first_name`,
    [req.auth.organizationId, parsed.data.from, parsed.data.to]
  );

  return res.json({ from: parsed.data.from, to: parsed.data.to, rows: result.rows });
});

export default router;
