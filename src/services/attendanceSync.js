import { pool, query } from '../db.js';

export async function syncAttendanceBatch({ device, batchReference, events, source = 'zkteco' }) {
  const client = await pool.connect();
  const counts = { accepted: 0, duplicates: 0, rejected: 0 };

  try {
    await client.query('BEGIN');

    const existing = await client.query(
      `SELECT accepted_count, duplicate_count, rejected_count
       FROM sync_batches
       WHERE organization_id = $1 AND device_id = $2 AND batch_reference = $3`,
      [device.organization_id, device.id, batchReference]
    );

    if (existing.rows[0]) {
      await client.query('COMMIT');
      return {
        status: 'already_processed',
        batchReference,
        accepted: existing.rows[0].accepted_count,
        duplicates: existing.rows[0].duplicate_count,
        rejected: existing.rows[0].rejected_count,
      };
    }

    for (const event of events) {
      const personResult = await client.query(
        `SELECT id
         FROM people
         WHERE organization_id = $1
           AND external_reference = $2
           AND status = 'active'
         LIMIT 1`,
        [device.organization_id, event.personReference]
      );

      const person = personResult.rows[0];
      if (!person) {
        counts.rejected += 1;
        continue;
      }

      const inserted = await client.query(
        `INSERT INTO attendance_events
          (organization_id, device_id, person_id, person_reference,
           external_event_id, event_type, captured_at, source, payload)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (organization_id, device_id, external_event_id)
         DO NOTHING
         RETURNING id`,
        [
          device.organization_id,
          device.id,
          person.id,
          event.personReference,
          event.externalEventId,
          event.eventType,
          event.capturedAt,
          source,
          event.payload,
        ]
      );

      if (inserted.rowCount === 1) counts.accepted += 1;
      else counts.duplicates += 1;
    }

    await client.query(
      `INSERT INTO sync_batches
        (organization_id, device_id, batch_reference,
         accepted_count, duplicate_count, rejected_count)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        device.organization_id,
        device.id,
        batchReference,
        counts.accepted,
        counts.duplicates,
        counts.rejected,
      ]
    );

    await client.query(
      `UPDATE devices SET last_seen_at = now() WHERE id = $1`,
      [device.id]
    );

    await client.query('COMMIT');
    return { status: 'processed', batchReference, ...counts };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
