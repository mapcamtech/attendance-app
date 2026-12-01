function firstDefined(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function normalizeEventType(value) {
  if (typeof value === 'number') {
    if (value === 0) return 'check_in';
    if (value === 1) return 'check_out';
    return 'unknown';
  }

  const normalized = String(value ?? '').trim().toLowerCase();
  if (['in', 'check_in', 'check-in', '0'].includes(normalized)) return 'check_in';
  if (['out', 'check_out', 'check-out', '1'].includes(normalized)) return 'check_out';
  return 'unknown';
}

export function normalizeZktecoEvent(raw, index = 0) {
  const personReference = firstDefined(
    raw.personReference,
    raw.userId,
    raw.user_id,
    raw.pin,
    raw.employeeId,
    raw.employee_id
  );
  const capturedAt = firstDefined(raw.capturedAt, raw.timestamp, raw.time, raw.datetime);
  const externalEventId = String(firstDefined(
    raw.externalEventId,
    raw.recordId,
    raw.record_id,
    raw.id,
    `${personReference ?? 'unknown'}-${capturedAt ?? index}`
  ));

  if (!personReference || !capturedAt) {
    throw new Error('ZKTeco event requires a person reference and captured time');
  }

  const capturedDate = new Date(capturedAt);
  if (Number.isNaN(capturedDate.getTime())) {
    throw new Error('ZKTeco event has an invalid captured time');
  }

  return {
    externalEventId,
    personReference: String(personReference),
    eventType: normalizeEventType(firstDefined(raw.eventType, raw.state, raw.type)),
    capturedAt: capturedDate.toISOString(),
    payload: raw,
  };
}
