/** Return the clubs a user can post announcements for (admins see all clubs). */
function getAnnounceableClubs(user, allClubs = []) {
  if (!user) return [];
  if (user.role === "administrator") {
    return (Array.isArray(allClubs) ? allClubs : []).map((club) => ({
      id: Number(club.id),
      name: club.name,
      role: "admin"
    }));
  }

  const clubs = Array.isArray(user.clubs) ? user.clubs : [];
  const seen = new Set();
  const allowed = [];
  for (const club of clubs) {
    if (!club || (club.role !== "leader" && club.role !== "assistant")) continue;
    const id = Number(club.id);
    if (!Number.isInteger(id) || id <= 0 || seen.has(id)) continue;
    seen.add(id);
    allowed.push({ id, name: club.name, role: club.role });
  }
  return allowed;
}

if (typeof module !== "undefined") {
  module.exports = { getAnnounceableClubs };
}

if (typeof document !== "undefined" && document.getElementById("announcementForm")) {
  const form = document.getElementById("announcementForm");
  const guard = document.getElementById("announcementGuard");
  const guardTitle = document.getElementById("announcementGuardTitle");
  const guardText = document.getElementById("announcementGuardText");
  const successCard = document.getElementById("announcementSuccess");
  const successText = document.getElementById("announcementSuccessText");
  const createAnotherBtn = document.getElementById("createAnotherAnnouncementBtn");

  const titleInput = document.getElementById("announcementTitle");
  const clubSelect = document.getElementById("announcementClub");
  const contentInput = document.getElementById("announcementContent");
  const formError = document.getElementById("announcementFormError");
  const submitBtn = document.getElementById("createAnnouncementSubmit");

  let currentUser = null;
  let allClubsCache = null;

  function autoSizeTextarea(el) {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }

  contentInput.addEventListener("input", () => autoSizeTextarea(contentInput));

  function showError(key, message) {
    const errEl = document.getElementById(`${key}Error`);
    if (errEl) errEl.textContent = message || "";
    const map = {
      announcementTitle: titleInput,
      announcementClub: clubSelect,
      announcementContent: contentInput
    };
    map[key]?.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function clearErrors() {
    ["announcementTitle", "announcementClub", "announcementContent"].forEach((k) => showError(k, ""));
    formError.textContent = "";
  }

  function populateClubOptions(user, allClubs) {
    const clubs = getAnnounceableClubs(user, allClubs);
    clubSelect.innerHTML = "";

    if (user.role === "administrator") {
      const campusOpt = document.createElement("option");
      campusOpt.value = "";
      campusOpt.textContent = "Campus-wide (All students)";
      clubSelect.appendChild(campusOpt);
    } else if (clubs.length > 1) {
      const promptOpt = document.createElement("option");
      promptOpt.value = "";
      promptOpt.textContent = "Choose a club";
      clubSelect.appendChild(promptOpt);
    }

    clubs.forEach((club) => {
      const opt = document.createElement("option");
      opt.value = String(club.id);
      opt.textContent = club.name;
      clubSelect.appendChild(opt);
    });

    const requestedClubId = new URLSearchParams(window.location.search).get("club");
    if (requestedClubId && clubs.some((c) => String(c.id) === requestedClubId)) {
      clubSelect.value = requestedClubId;
    } else if (clubs.length === 1 && user.role !== "administrator") {
      clubSelect.value = String(clubs[0].id);
    }
  }

  async function initialize(providedUser) {
    let user = providedUser;
    try {
      const clubsPromise = allClubsCache
        ? Promise.resolve(allClubsCache)
        : fetch("/clubs").then((r) => (r.ok ? r.json() : [])).catch(() => []);
      const userPromise = user === undefined
        ? fetch("/api/me").then((r) => (r.ok ? r.json() : null)).catch(() => null)
        : Promise.resolve(user);

      const [loadedClubs, loadedUser] = await Promise.all([clubsPromise, userPromise]);
      allClubsCache = Array.isArray(loadedClubs) ? loadedClubs : [];
      user = loadedUser;
    } catch {
      user = null;
    }

    currentUser = user;
    if (!currentUser) {
      form.hidden = true;
      successCard.hidden = true;
      guardTitle.textContent = "Sign in to post an announcement";
      guardText.textContent = "Sign in as a club leader, assistant, or administrator to publish announcements.";
      guard.hidden = false;
      return;
    }

    const clubs = getAnnounceableClubs(currentUser, allClubsCache);
    if (currentUser.role !== "administrator" && clubs.length === 0) {
      form.hidden = true;
      successCard.hidden = true;
      guardTitle.textContent = "Club leader or administrator access required";
      guardText.textContent = "Only club leaders, assistants, and administrators can publish announcements.";
      guard.hidden = false;
      return;
    }

    guard.hidden = true;
    successCard.hidden = true;
    form.hidden = false;
    populateClubOptions(currentUser, allClubsCache);
    autoSizeTextarea(contentInput);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearErrors();

    const title = titleInput.value.trim();
    const clubId = clubSelect.value;
    const content = contentInput.value.trim();

    let firstInvalid = null;
    if (!title) {
      showError("announcementTitle", "Enter an announcement title.");
      firstInvalid = firstInvalid || titleInput;
    }
    if (currentUser?.role !== "administrator" && !clubId) {
      showError("announcementClub", "Choose one of the clubs you lead.");
      firstInvalid = firstInvalid || clubSelect;
    }
    if (!content) {
      showError("announcementContent", "Enter the announcement message.");
      firstInvalid = firstInvalid || contentInput;
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Publishing...";

    try {
      const response = await fetch("/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          club_id: clubId === "" ? null : Number(clubId),
          content
        })
      });
      const result = await response.json().catch(() => ({}));

      if (response.ok) {
        form.hidden = true;
        successText.textContent = result.message || "Your announcement is now live on the noticeboard.";
        successCard.hidden = false;
        return;
      }

      if (result.errors) {
        const map = {
          title: "announcementTitle",
          club_id: "announcementClub",
          content: "announcementContent"
        };
        Object.entries(result.errors).forEach(([field, message]) => {
          const uiKey = map[field];
          if (uiKey) showError(uiKey, message);
        });
      } else {
        formError.textContent = result.error || "Could not publish announcement. Please try again.";
      }
    } catch {
      formError.textContent = "Could not reach the server. Please try again.";
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Publish Announcement";
    }
  });

  createAnotherBtn.addEventListener("click", () => {
    form.reset();
    clearErrors();
    populateClubOptions(currentUser, allClubsCache || []);
    autoSizeTextarea(contentInput);
    successCard.hidden = true;
    form.hidden = false;
    titleInput.focus();
  });

  window.addEventListener("auth:change", (event) => initialize(event.detail));
  initialize();
}
