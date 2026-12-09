const assert = require("node:assert/strict");
const test = require("node:test");
const { toDateKey, formatEventTime, groupEventsByDateKey } = require("./profile.js");

test("toDateKey and formatEventTime format local dates and times cleanly", () => {
  assert.equal(toDateKey(2026, 5, 12), "2026-05-12");
  assert.equal(formatEventTime(new Date(2026, 4, 12, 9, 5)), "09:05");
  assert.equal(formatEventTime("invalid"), "--:--");
});

test("groupEventsByDateKey groups and sorts events by local calendar day", () => {
  const events = [
    {
      id: 2,
      title: "Evening Jazz",
      event_date: new Date(2026, 4, 12, 17, 30),
      club_name: "Music Club",
      is_registered: 0
    },
    {
      id: 1,
      title: "Art Performance",
      event_date: new Date(2026, 4, 12, 11, 0),
      club_name: "Arts Club",
      is_registered: 1
    },
    {
      id: 3,
      title: "Bad Date",
      event_date: "not-a-date"
    }
  ];

  const map = groupEventsByDateKey(events);
  assert.equal(map.size, 1);
  assert.deepEqual(map.get("2026-05-12"), [
    {
      id: 1,
      title: "Art Performance",
      time: "11:00",
      clubName: "Arts Club",
      location: "",
      isRegistered: true
    },
    {
      id: 2,
      title: "Evening Jazz",
      time: "17:30",
      clubName: "Music Club",
      location: "",
      isRegistered: false
    }
  ]);
});
