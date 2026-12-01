ALTER TABLE attendance_events
  ADD COLUMN IF NOT EXISTS person_reference text;

CREATE INDEX IF NOT EXISTS idx_events_device_external
  ON attendance_events (organization_id, device_id, external_event_id);

CREATE TABLE IF NOT EXISTS sync_cursors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id),
  device_id uuid NOT NULL REFERENCES devices(id),
  cursor_value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, device_id)
);
