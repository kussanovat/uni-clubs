const assert = require("node:assert/strict");
const test = require("node:test");
const { parseEventNotification } = require("./notifications.js");

test("parseEventNotification extracts eventId and strips marker", () => {
  const parsed = parseEventNotification(
    'Volunteering Club scheduled "Winter Food Drive" on 20/12/26 at 14:30 at Student Union Hall. [event:42]'
  );
  assert.deepEqual(parsed, {
    eventId: 42,
    text: 'Volunteering Club scheduled "Winter Food Drive" on 20/12/26 at 14:30 at Student Union Hall.'
  });
});

test("parseEventNotification leaves non-event notifications intact", () => {
  assert.deepEqual(parseEventNotification("Your club application was approved."), {
    eventId: null,
    text: "Your club application was approved."
  });
  assert.deepEqual(parseEventNotification(null), { eventId: null, text: "" });
});
