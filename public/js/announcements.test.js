const assert = require("node:assert/strict");
const test = require("node:test");
const {
  canUserManageAnnouncement,
  formatAnnouncementTimestamp,
  filterAnnouncementsByScope,
  filterAnnouncementsByQuery
} = require("./announcements.js");

test("canUserManageAnnouncement grants access to admin, club leader, and assistant only", () => {
  const user = {
    id: 2,
    role: "club_leader",
    managedClubIds: [2],
    clubs: [
      { id: 1, name: "Volunteering", role: "member" },
      { id: 2, name: "Chess Club", role: "leader" },
      { id: 3, name: "Music Club", role: "assistant" }
    ]
  };
  const admin = { id: 4, role: "administrator", clubs: [], managedClubIds: [] };

  assert.equal(canUserManageAnnouncement(null, { club_id: 2 }), false);
  assert.equal(canUserManageAnnouncement(user, { club_id: 1 }), false);
  assert.equal(canUserManageAnnouncement(user, { club_id: null }), false);
  assert.equal(canUserManageAnnouncement(user, { club_id: 2 }), true);
  assert.equal(canUserManageAnnouncement(user, { club_id: 3 }), true);
  assert.equal(canUserManageAnnouncement(admin, { club_id: null }), true);
  assert.equal(canUserManageAnnouncement(admin, { club_id: 1 }), true);
});

test("formatAnnouncementTimestamp distinguishes Created vs Edited", () => {
  const createdOnly = {
    created_at: new Date(2026, 11, 5, 14, 30, 0),
    edited_at: new Date(2026, 11, 5, 14, 30, 0)
  };
  const editedLater = {
    created_at: new Date(2026, 11, 5, 14, 30, 0),
    edited_at: new Date(2026, 11, 5, 15, 45, 0)
  };

  assert.match(formatAnnouncementTimestamp(createdOnly), /^Created at 05 Dec, 14:30$/);
  assert.match(formatAnnouncementTimestamp(editedLater), /^Edited at 05 Dec, 15:45$/);
});

test("filterAnnouncementsByScope filters by user's clubs + campus-wide notices", () => {
  const user = { id: 2, clubs: [{ id: 2, role: "member" }] };
  const items = [
    { id: 1, club_id: null },
    { id: 2, club_id: 2 },
    { id: 3, club_id: 5 }
  ];

  assert.deepEqual(filterAnnouncementsByScope(items, "all", user).map((i) => i.id), [1, 2, 3]);
  assert.deepEqual(filterAnnouncementsByScope(items, "my-clubs", user).map((i) => i.id), [1, 2]);
});

test("filterAnnouncementsByQuery matches title, club name, author, content, and campus-wide fallback", () => {
  const items = [
    { id: 1, title: "Orientation Week", club_name: null, author_name: "Admin Office", content: "Welcome to campus." },
    { id: 2, title: "Tournament Prep", club_name: "Chess Club", author_name: "Jayce Talis", content: "Bring timers at 17:00." },
    { id: 3, title: "Acoustic Night", club_name: "Music Club", author_name: "Vi", content: "Open mic in Hall B." }
  ];

  assert.deepEqual(filterAnnouncementsByQuery(items, "").map((i) => i.id), [1, 2, 3]);
  assert.deepEqual(filterAnnouncementsByQuery(items, "   ").map((i) => i.id), [1, 2, 3]);
  assert.deepEqual(filterAnnouncementsByQuery(items, "orientation").map((i) => i.id), [1]);
  assert.deepEqual(filterAnnouncementsByQuery(items, "chess").map((i) => i.id), [2]);
  assert.deepEqual(filterAnnouncementsByQuery(items, "jayce").map((i) => i.id), [2]);
  assert.deepEqual(filterAnnouncementsByQuery(items, "hall b").map((i) => i.id), [3]);
  assert.deepEqual(filterAnnouncementsByQuery(items, "campus-wide").map((i) => i.id), [1]);
});
