# Stage 4: Offline synchronization and ZKTeco gateway

## Event flow

1. The device stores punches locally while offline.
2. When connectivity returns, it sends a batch to the HTTPS device gateway.
3. The gateway authenticates the device using `x-device-id` and `x-device-secret`.
4. Each event is normalized into the common attendance format.
5. Events are matched to a person by the organization's `external_reference`.
6. PostgreSQL rejects duplicate events using the organization, device, and external event ID.
7. The server returns accepted, duplicate, and rejected counts.
8. The device marks the acknowledged batch as synchronized.

## Example request shape

```json
{
  "batchReference": "device-batch-0001",
  "events": [
    {
      "recordId": "123456",
      "userId": "EMP-001",
      "timestamp": "2026-12-01T08:01:20Z",
      "state": 0
    }
  ]
}
```

The UF100 Plus firmware must be checked before production because field names and event-state values can vary. The adapter intentionally retains the full raw payload for protocol verification during the pilot.

## Offline requirements

- Use a device-generated batch reference.
- Never delete unsynchronized device records until the server acknowledges the batch.
- Retry with backoff after network failures.
- Treat an already-processed batch as successful.
- Keep the device clock synchronized where possible.
- Do not send biometric images in attendance event payloads.
