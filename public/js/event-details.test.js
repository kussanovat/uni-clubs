const test = require("node:test");
const assert = require("node:assert/strict");

const {
  canUserManageEvent,
  formatDateTimeInputs,
  validateEventEdit
} = require("./event-details.js");

test("canUserManageEvent allows admins and the event club's leader only", () => {
  const leader = {
    id: 2,
    role: "club_leader",
    managedClubIds: [1],
    clubs: [
      { id: 1, role: "leader" },
      { id: 2, role: "member" }
    ]
  };
  const admin = { id: 9, role: "administrator", managedClubIds: [], clubs: [] };
  const member = { id: 3, role: "student", managedClubIds: [], clubs: [{ id: 1, role: "member" }] };

  assert.equal(canUserManageEvent(null, 1), false);
  assert.equal(canUserManageEvent(member, 1), false);
  assert.equal(canUserManageEvent(leader, 1), true);
  assert.equal(canUserManageEvent(leader, 2), false);
  assert.equal(canUserManageEvent(admin, 2), true);
});

test("formatDateTimeInputs extracts YYYY-MM-DD and HH:MM from local Date", () => {
  const sample = new Date(2026, 11, 15, 9, 5, 0);
  assert.deepEqual(formatDateTimeInputs(sample), {
    date: "2026-12-15",
    time: "09:05"
  });
  assert.deepEqual(formatDateTimeInputs(null), { date: "", time: "" });
  assert.deepEqual(formatDateTimeInputs("not-a-date"), { date: "", time: "" });
});

test("validateEventEdit enforces required fields, 09:00-18:00 window, and banner limits", () => {
  const valid = validateEventEdit({
    title: "Charity Bake Sale",
    date: "2026-12-20",
    time: "14:30",
    location: "Main Atrium",
    description: "Bring baked goods."
  });
  assert.deepEqual(valid.errors, {});
  assert.equal(valid.eventDateSql, "2026-12-20 14:30:00");

  const invalid = validateEventEdit({
    title: "   ",
    date: "2026-02-30",
    time: "18:01",
    location: "",
    description: "",
    bannerFile: { type: "image/gif", size: 100 }
  });
  assert.ok(invalid.errors.title);
  assert.ok(invalid.errors.date);
  assert.ok(invalid.errors.time);
  assert.ok(invalid.errors.location);
  assert.ok(invalid.errors.description);
  assert.ok(invalid.errors.banner);
  assert.equal(invalid.eventDateSql, null);
});
