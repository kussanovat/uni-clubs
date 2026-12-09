const assert = require("node:assert/strict");
const test = require("node:test");
const { getClubPermissions, parseActivitiesInput } = require("./club-details.js");

test("getClubPermissions scopes leader/member/admin permissions per club", () => {
  const mixedUser = {
    id: 2,
    role: "club_leader",
    managedClubIds: [2],
    clubs: [
      { id: 1, name: "Volunteering Club", role: "member" },
      { id: 2, name: "Chess Club", role: "leader" }
    ]
  };

  assert.deepEqual(getClubPermissions(null, 1), {
    isAdmin: false,
    isLeader: false,
    isMember: false,
    canManage: false,
    canEdit: false,
    canDelete: false,
    canLeave: false
  });

  // Member of Club 1: can only leave, cannot manage/edit/delete
  assert.deepEqual(getClubPermissions(mixedUser, 1), {
    isAdmin: false,
    isLeader: false,
    isMember: true,
    canManage: false,
    canEdit: false,
    canDelete: false,
    canLeave: true
  });

  // Leader of Club 2: can manage, edit, delete, and leave (if solo)
  assert.deepEqual(getClubPermissions(mixedUser, 2), {
    isAdmin: false,
    isLeader: true,
    isMember: true,
    canManage: true,
    canEdit: true,
    canDelete: true,
    canLeave: true
  });

  // Non-member of Club 3
  assert.deepEqual(getClubPermissions(mixedUser, 3), {
    isAdmin: false,
    isLeader: false,
    isMember: false,
    canManage: false,
    canEdit: false,
    canDelete: false,
    canLeave: false
  });

  // Administrator: can manage/edit/delete all clubs, never leave
  const admin = { id: 4, role: "administrator", managedClubIds: [], clubs: [] };
  assert.deepEqual(getClubPermissions(admin, 1), {
    isAdmin: true,
    isLeader: false,
    isMember: false,
    canManage: true,
    canEdit: true,
    canDelete: true,
    canLeave: false
  });
});

test("parseActivitiesInput trims lines and drops blanks", () => {
  assert.deepEqual(
    parseActivitiesInput("  Weekly training \r\n\r\n Friendly matches \n "),
    ["Weekly training", "Friendly matches"]
  );
  assert.deepEqual(parseActivitiesInput(""), []);
});
