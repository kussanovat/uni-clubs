const assert = require("node:assert/strict");
const test = require("node:test");
const {
  APPEARANCE_STORAGE_KEY,
  VALID_MODES,
  VISION_MODES,
  normalizeAppearanceState,
  resolveDocumentAttributes,
  getInitials,
  evaluatePasswordStrength
} = require("./header.js");

test("APPEARANCE_STORAGE_KEY and mode lists match expected values", () => {
  assert.equal(APPEARANCE_STORAGE_KEY, "coventry_appearance");
  assert.deepEqual(VALID_MODES, ["light", "dark", "colorblind"]);
  assert.deepEqual(
    VISION_MODES.map((m) => m.id),
    ["normal", "deuteranopia", "protanopia", "tritanopia"]
  );
});

test("normalizeAppearanceState falls back to light and normal for invalid inputs", () => {
  assert.deepEqual(normalizeAppearanceState(null), { mode: "light", vision: "normal" });
  assert.deepEqual(normalizeAppearanceState(undefined), { mode: "light", vision: "normal" });
  assert.deepEqual(normalizeAppearanceState("dark"), { mode: "light", vision: "normal" });
  assert.deepEqual(normalizeAppearanceState({ mode: "sepia", vision: "unknown" }), {
    mode: "light",
    vision: "normal"
  });
});

test("normalizeAppearanceState preserves valid mode and vision pairs", () => {
  assert.deepEqual(normalizeAppearanceState({ mode: "dark", vision: "protanopia" }), {
    mode: "dark",
    vision: "protanopia"
  });
  assert.deepEqual(normalizeAppearanceState({ mode: "colorblind", vision: "tritanopia" }), {
    mode: "colorblind",
    vision: "tritanopia"
  });
});

test("resolveDocumentAttributes maps light, dark, and all 4 colorblind vision modes", () => {
  assert.deepEqual(resolveDocumentAttributes({ mode: "light", vision: "deuteranopia" }), {
    theme: "light",
    vision: "normal"
  });
  assert.deepEqual(resolveDocumentAttributes({ mode: "dark", vision: "deuteranopia" }), {
    theme: "dark",
    vision: "normal"
  });

  for (const vision of ["normal", "deuteranopia", "protanopia", "tritanopia"]) {
    assert.deepEqual(resolveDocumentAttributes({ mode: "colorblind", vision }), {
      theme: "light",
      vision
    });
  }
});

test("getInitials extracts 1-2 uppercase initials safely", () => {
  assert.equal(getInitials("Tomiris Kussanova"), "TK");
  assert.equal(getInitials("  Alex   James   Smith "), "AS");
  assert.equal(getInitials("kussanovat"), "KU");
  assert.equal(getInitials(""), "?");
  assert.equal(getInitials(null), "?");
});

test("evaluatePasswordStrength classifies empty, Easy, Medium, and Reliable passwords", () => {
  assert.deepEqual(evaluatePasswordStrength("").level, "none");
  assert.equal(evaluatePasswordStrength("").valid, false);

  const easyShort = evaluatePasswordStrength("Ab1!");
  assert.equal(easyShort.level, "easy");
  assert.equal(easyShort.label, "Easy");
  assert.equal(easyShort.valid, false);

  const easySingleClass = evaluatePasswordStrength("abcdefghij");
  assert.equal(easySingleClass.level, "easy");
  assert.equal(easySingleClass.valid, false);

  const medium = evaluatePasswordStrength("abcd1234");
  assert.equal(medium.level, "medium");
  assert.equal(medium.label, "Medium");
  assert.equal(medium.valid, true);

  const reliable = evaluatePasswordStrength("Abcd123!");
  assert.equal(reliable.level, "reliable");
  assert.equal(reliable.label, "Reliable");
  assert.equal(reliable.valid, true);
});

