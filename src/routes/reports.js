import { Router } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { authenticate, requireRole } from '../auth.js';
import { query } from '../db.js';

const router = Router();
const allowed = requireRole('super_admin', 'manager');
const filtersSchema = z.object({ from: z.string().date(), to: z.string().date() });

const titles = { attendance: 'Daily attendance', employee: 'Employee attendance', late_absent: 'Late and absent', device_sync: 'Device synchronization' };

async function getRows(type, organizationId, filters) {
  const { from, to } = filters;
  if (type === 'attendance') {
    const result = await query(`SELECT ar.attendance_date AS date, ar.status, ar.first_check_in AS first_check_in, ar.last_check_out AS last_check_out, ar.minutes_late, ar.overtime_minutes, p.external_reference, p.first_name, p.last_name, l.name AS location FROM attendance_records ar JOIN people p ON p.id = ar.person_id LEFT JOIN locations l ON l.id = ar.location_id WHERE ar.organization_id = $1 AND ar.attendance_date BETWEEN $2::date AND $3::date ORDER BY ar.attendance_date DESC, p.last_name, p.first_name`, [organizationId, from, to]);
    return result.rows;
  }
  if (type === 'employee') {
    const result = await query(`SELECT p.external_reference, p.first_name, p.last_name, p.email, COUNT(ar.id)::int AS recorded_days, COUNT(*) FILTER (WHERE ar.status IN ('present','late','overtime'))::int AS present_days, COUNT(*) FILTER (WHERE ar.status = 'absent')::int AS absent_days, COALESCE(SUM(ar.minutes_late), 0)::int AS minutes_late, COALESCE(SUM(ar.overtime_minutes), 0)::int AS overtime_minutes FROM people p LEFT JOIN attendance_records ar ON ar.person_id = p.id AND ar.organization_id = $1 AND ar.attendance_date BETWEEN $2::date AND $3::date WHERE p.organization_id = $1 AND p.status <> 'deleted' GROUP BY p.id ORDER BY p.last_name, p.first_name`, [organizationId, from, to]);
    return result.rows;
  }
  if (type === 'late_absent') {
    const result = await query(`SELECT ar.attendance_date AS date, ar.status, ar.minutes_late, p.external_reference, p.first_name, p.last_name, p.email, l.name AS location FROM attendance_records ar JOIN people p ON p.id = ar.person_id LEFT JOIN locations l ON l.id = ar.location_id WHERE ar.organization_id = $1 AND ar.attendance_date BETWEEN $2::date AND $3::date AND (ar.status IN ('late','absent') OR ar.minutes_late > 0) ORDER BY ar.attendance_date DESC, p.last_name, p.first_name`, [organizationId, from, to]);
    return result.rows;
  }
  if (type === 'device_sync') {
    const result = await query(`SELECT sb.received_at, sb.batch_reference, d.name AS device, d.serial_number, sb.accepted_count, sb.duplicate_count, sb.rejected_count FROM sync_batches sb JOIN devices d ON d.id = sb.device_id WHERE sb.organization_id = $1 AND sb.received_at >= $2::date AND sb.received_at < ($3::date + interval '1 day') ORDER BY sb.received_at DESC`, [organizationId, from, to]);
    return result.rows;
  }
  throw Object.assign(new Error('Unknown report type'), { statusCode: 400 });
}

function normalizedRows(rows) { return rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value instanceof Date ? value.toISOString() : value]))); }

router.get('/:type', authenticate, allowed, async (req, res) => {
  const filters = filtersSchema.safeParse(req.query);
  if (!filters.success) return res.status(400).json({ error: 'from and to dates are required in YYYY-MM-DD format' });
  try { return res.json({ reportType: req.params.type, title: titles[req.params.type] || req.params.type, from: filters.data.from, to: filters.data.to, rows: normalizedRows(await getRows(req.params.type, req.auth.organizationId, filters.data)) }); } catch (error) { return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Report could not be generated' }); }
});

router.get('/:type.xlsx', authenticate, allowed, async (req, res) => {
  const filters = filtersSchema.safeParse(req.query); if (!filters.success) return res.status(400).json({ error: 'from and to dates are required in YYYY-MM-DD format' });
  try { const rows = normalizedRows(await getRows(req.params.type, req.auth.organizationId, filters.data)); const workbook = new ExcelJS.Workbook(); const sheet = workbook.addWorksheet(titles[req.params.type] || req.params.type); const keys = rows.length ? Object.keys(rows[0]) : ['message']; sheet.addRow(keys.map((key) => key.replaceAll('_', ' '))); rows.forEach((row) => sheet.addRow(rows.length ? keys.map((key) => row[key] ?? '') : ['No records found'])); sheet.getRow(1).font = { bold: true }; sheet.columns.forEach((column) => { column.width = Math.min(Math.max((column.header?.length || 12) + 4, 14), 28); }); res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); res.setHeader('Content-Disposition', `attachment; filename="${req.params.type}-${filters.data.from}-to-${filters.data.to}.xlsx"`); await workbook.xlsx.write(res); return res.end(); } catch { return res.status(500).json({ error: 'Excel report could not be generated' }); }
});

router.get('/:type.pdf', authenticate, allowed, async (req, res) => {
  const filters = filtersSchema.safeParse(req.query); if (!filters.success) return res.status(400).json({ error: 'from and to dates are required in YYYY-MM-DD format' });
  try { const rows = normalizedRows(await getRows(req.params.type, req.auth.organizationId, filters.data)); const doc = new PDFDocument({ margin: 36, layout: 'landscape', size: 'A4' }); res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', `attachment; filename="${req.params.type}-${filters.data.from}-to-${filters.data.to}.pdf"`); doc.pipe(res); doc.fontSize(16).text(titles[req.params.type] || req.params.type); doc.fontSize(9).fillColor('#526581').text(`${filters.data.from} to ${filters.data.to}`); doc.moveDown(); const keys = rows.length ? Object.keys(rows[0]) : ['message']; const columns = keys.slice(0, 8); const widths = columns.map(() => 90); doc.fillColor('#172033').fontSize(7); const drawRow = (values, bold = false) => { let x = doc.x; values.forEach((value, index) => { doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').text(String(value ?? ''), x, doc.y, { width: widths[index], continued: false }); x += widths[index]; }); doc.moveDown(0.5); }; drawRow(columns.map((key) => key.replaceAll('_', ' ')), true); rows.forEach((row) => { if (doc.y > 540) { doc.addPage(); } drawRow(columns.map((key) => row[key])); }); if (!rows.length) drawRow(['No records found']); doc.end(); } catch { return res.status(500).json({ error: 'PDF report could not be generated' }); }
});

export default router;
