const assert = require('node:assert/strict');
const test = require('node:test');
const { upcomingEvents } = require('./events-ticker.js');

test('upcomingEvents drops past events and sorts soonest first', () => {
  const now = new Date('2026-12-01T12:00:00Z').getTime();
  const events = [
    { id: 1, event_date: '2026-12-10T10:00:00Z' },
    { id: 2, event_date: '2026-11-30T10:00:00Z' },
    { id: 3, event_date: '2026-12-02T10:00:00Z' }
  ];
  assert.deepEqual(upcomingEvents(events, now).map((event) => event.id), [3, 1]);
});

test('upcomingEvents skips invalid or missing event_date entries', () => {
  const now = new Date('2026-12-01T12:00:00Z').getTime();
  const events = [
    { id: 1, event_date: 'not-a-date' },
    { id: 2 },
    null,
    { id: 3, event_date: '2026-12-03T10:00:00Z' }
  ];
  assert.deepEqual(upcomingEvents(events, now).map((event) => event.id), [3]);
});

test('upcomingEvents returns empty array for empty input', () => {
  assert.deepEqual(upcomingEvents([]), []);
});
