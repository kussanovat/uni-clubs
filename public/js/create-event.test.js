const assert = require("node:assert/strict");
const test = require("node:test");
const {
  getOwnedClubs,
  formatDateDMY,
  parseDateInput,
  parseTimeInput,
  buildEventDateSql
} = require("./create-event.js");

test("getOwnedClubs keeps only clubs where user is leader and enriches banner/category", () => {
  const user = {
    id: 2,
    clubs: [
      { id: 1, name: "Volunteering Club", role: "leader" },
      { id: 2, name: "Volleyball Club", role: "member" },
      { id: 3, name: "Enactus", role: "assistant" }
    ]
  };
  const allClubs = [
    { id: 1, name: "Volunteering Club", category_name: "Community", banner: "/images/logo/club_logo_id1.jpg" },
    { id: 2, name: "Volleyball Club", category_name: "Sports", banner: "/images/logo/club_logo_id2.jpg" }
  ];

  assert.deepEqual(getOwnedClubs(user, allClubs), [
    {
      id: 1,
      name: "Volunteering Club",
      category_name: "Community",
      banner: "/images/logo/club_logo_id1.jpg"
    }
  ]);
  assert.deepEqual(getOwnedClubs(null, allClubs), []);
});

test("formatDateDMY and parseDateInput handle dd/mm/yy, dd/mm/yyyy, and invalid dates", () => {
  assert.equal(formatDateDMY(2026, 12, 5), "05/12/26");

  assert.deepEqual(parseDateInput("15/12/26"), { year: 2026, month: 12, day: 15 });
  assert.deepEqual(parseDateInput("5 / 01 / 2027"), { year: 2027, month: 1, day: 5 });
  assert.deepEqual(parseDateInput("29/02/28"), { year: 2028, month: 2, day: 29 });

  assert.equal(parseDateInput("31/02/26"), null);
  assert.equal(parseDateInput("29/02/26"), null);
  assert.equal(parseDateInput("15-12-26"), null);
  assert.equal(parseDateInput(""), null);
});

test("parseTimeInput enforces 09:00-18:00 window and valid minutes", () => {
  assert.deepEqual(parseTimeInput("9:00"), { hour: 9, minute: 0, formatted: "09:00" });
  assert.deepEqual(parseTimeInput("14 : 45"), { hour: 14, minute: 45, formatted: "14:45" });
  assert.deepEqual(parseTimeInput("18:00"), { hour: 18, minute: 0, formatted: "18:00" });

  assert.equal(parseTimeInput("08:59"), null);
  assert.equal(parseTimeInput("18:01"), null);
  assert.equal(parseTimeInput("14:60"), null);
  assert.equal(parseTimeInput("not-a-time"), null);
});

test("buildEventDateSql formats MySQL DATETIME string cleanly", () => {
  assert.equal(
    buildEventDateSql({ year: 2026, month: 12, day: 5 }, { hour: 9, minute: 5 }),
    "2026-12-05 09:05:00"
  );
  assert.equal(buildEventDateSql(null, { hour: 9, minute: 0 }), null);
});
