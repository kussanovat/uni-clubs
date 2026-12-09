const DEFAULT_CLUB_BANNER = "/images/logo/placeholder-club.png";
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"];

const pad2 = (n) => String(n).padStart(2, "0");

/** Format (year, 1-based month, day) as YYYY-MM-DD key. */
function toDateKey(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** Format a date string or Date as 24h HH:MM local time. */
function formatEventTime(dateInput) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return "--:--";
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** Group calendar events by local YYYY-MM-DD date key, sorted by time ascending. */
function groupEventsByDateKey(events) {
  const grouped = new Map();
  if (!Array.isArray(events)) return grouped;

  const sorted = [...events]
    .filter((ev) => ev && ev.event_date && !Number.isNaN(new Date(ev.event_date).getTime()))
    .sort((a, b) => new Date(a.event_date) - new Date(b.event_date));

  for (const ev of sorted) {
    const d = new Date(ev.event_date);
    const key = toDateKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push({
      id: ev.id,
      title: ev.title,
      time: formatEventTime(d),
      clubName: ev.club_name || "",
      location: ev.location || "",
      isRegistered: Number(ev.is_registered) === 1
    });
  }
  return grouped;
}

if (typeof module !== "undefined") {
  module.exports = { toDateKey, formatEventTime, groupEventsByDateKey };
}

if (typeof document !== "undefined" && document.getElementById("profileGrid")) {
  const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const profileGuard = document.getElementById("profileGuard");
  const profileGrid = document.getElementById("profileGrid");
  const avatarBtn = document.getElementById("profileAvatarBtn");
  const avatarImg = document.getElementById("profileAvatarImg");
  const avatarInitials = document.getElementById("profileAvatarInitials");
  const avatarStatus = document.getElementById("profileAvatarStatus");
  const firstNameEl = document.getElementById("profileFirstName");
  const lastNameEl = document.getElementById("profileLastName");
  const usernameEl = document.getElementById("profileUsername");
  const passwordStatusEl = document.getElementById("profilePasswordStatus");
  const changePasswordBtn = document.getElementById("changePasswordBtn");

  const clubsCountEl = document.getElementById("profileClubsCount");
  const clubsListEl = document.getElementById("profileClubsList");
  const clubsEmptyEl = document.getElementById("profileClubsEmpty");

  const calWrap = document.getElementById("profileCalWrap");
  const calMonthLabel = document.getElementById("calMonthLabel");
  const calPrevBtn = document.getElementById("calPrevBtn");
  const calNextBtn = document.getElementById("calNextBtn");
  const calGrid = document.getElementById("profileCalendarGrid");
  const calTooltip = document.getElementById("calEventTooltip");
  const calSelectedPanel = document.getElementById("calSelectedDayPanel");

  const avatarModal = document.getElementById("avatarModal");
  const avatarModalImg = document.getElementById("avatarModalImg");
  const avatarModalInitials = document.getElementById("avatarModalInitials");
  const avatarInput = document.getElementById("profilePictureInput");
  const avatarModalError = document.getElementById("avatarModalError");
  const avatarRemoveBtn = document.getElementById("avatarRemoveBtn");
  const avatarUploadBtn = document.getElementById("avatarUploadBtn");
  const avatarCancelBtn = document.getElementById("avatarCancelBtn");

  const changePasswordModal = document.getElementById("changePasswordModal");
  const changePasswordForm = document.getElementById("changePasswordForm");
  const currentPasswordInput = document.getElementById("currentPasswordInput");
  const newPasswordInput = document.getElementById("newPasswordInput");
  const confirmNewPasswordInput = document.getElementById("confirmNewPasswordInput");
  const changePasswordStrength = document.getElementById("changePasswordStrength");
  const changePasswordError = document.getElementById("changePasswordError");
  const changePasswordCancelBtn = document.getElementById("changePasswordCancelBtn");
  const changePasswordSubmitBtn = document.getElementById("changePasswordSubmitBtn");

  let currentUser = null;
  let eventsByDate = new Map();
  let viewYear = new Date().getFullYear();
  let viewMonth = new Date().getMonth() + 1;
  let selectedDateKey = null;

  function computeInitials(user) {
    const first = (user?.first_name || "").trim();
    const last = (user?.last_name || "").trim();
    if (first && last) return `${first[0]}${last[0]}`.toUpperCase();
    const fallback = (user?.name || user?.username || "?").trim();
    return fallback.slice(0, 2).toUpperCase() || "?";
  }

  function renderAvatar() {
    const initials = computeInitials(currentUser);
    const pic = currentUser?.profile_picture || "";

    avatarInitials.textContent = initials;
    avatarModalInitials.textContent = initials;

    if (pic) {
      avatarImg.src = pic;
      avatarImg.hidden = false;
      avatarInitials.hidden = true;

      avatarModalImg.src = pic;
      avatarModalImg.hidden = false;
      avatarModalInitials.hidden = true;
      avatarRemoveBtn.disabled = false;
    } else {
      avatarImg.src = "";
      avatarImg.hidden = true;
      avatarInitials.hidden = false;

      avatarModalImg.src = "";
      avatarModalImg.hidden = true;
      avatarModalInitials.hidden = false;
      avatarRemoveBtn.disabled = true;
    }
  }

  function renderClubs() {
    const clubs = Array.isArray(currentUser?.clubs) ? currentUser.clubs : [];
    clubsCountEl.textContent = String(clubs.length);
    clubsListEl.innerHTML = "";

    if (clubs.length === 0) {
      clubsEmptyEl.hidden = false;
      return;
    }

    clubsEmptyEl.hidden = true;
    clubs.forEach((club) => {
      const li = document.createElement("li");
      const link = document.createElement("a");
      link.className = "profile-club-item";
      link.href = `./club-details.html?club=${encodeURIComponent(club.name)}`;

      const thumb = document.createElement("img");
      thumb.className = "profile-club-thumb";
      thumb.src = club.banner || DEFAULT_CLUB_BANNER;
      thumb.alt = "";

      const info = document.createElement("div");
      info.className = "profile-club-info";
      const name = document.createElement("strong");
      name.textContent = club.name;
      const category = document.createElement("span");
      category.textContent = club.category_name || "Student club";
      info.append(name, category);

      link.append(thumb, info);

      if (club.role === "leader") {
        const tag = document.createElement("span");
        tag.className = "profile-leader-tag";
        tag.textContent = "Leader";
        link.append(tag);
      } else {
        const roleTag = document.createElement("span");
        roleTag.className = "profile-member-tag";
        roleTag.textContent = club.role === "assistant" ? "Assistant" : "Member";
        link.append(roleTag);
      }

      li.append(link);
      clubsListEl.append(li);
    });
  }

  // ===== Calendar =====
  function hideTooltip() {
    calTooltip.hidden = true;
    calTooltip.innerHTML = "";
  }

  function showTooltip(dayBtn, dayEvents) {
    if (!dayEvents || dayEvents.length === 0) {
      hideTooltip();
      return;
    }

    calTooltip.innerHTML = "";
    dayEvents.forEach((ev) => {
      const row = document.createElement("div");
      row.className = "profile-tooltip-item";

      const time = document.createElement("span");
      time.className = "profile-tooltip-time";
      time.textContent = ev.time;

      const title = document.createElement("strong");
      title.className = "profile-tooltip-title";
      title.textContent = ev.title;

      row.append(time, title);
      calTooltip.append(row);
    });

    calTooltip.hidden = false;

    const wrapRect = calWrap.getBoundingClientRect();
    const btnRect = dayBtn.getBoundingClientRect();
    const tipRect = calTooltip.getBoundingClientRect();

    let left = btnRect.left - wrapRect.left + btnRect.width / 2 - tipRect.width / 2;
    left = Math.max(4, Math.min(left, wrapRect.width - tipRect.width - 4));

    let top = btnRect.top - wrapRect.top - tipRect.height - 8;
    if (top < 0) {
      top = btnRect.bottom - wrapRect.top + 8;
    }

    calTooltip.style.left = `${Math.round(left)}px`;
    calTooltip.style.top = `${Math.round(top)}px`;
  }

  function renderSelectedDayPanel(key, dayEvents) {
    if (!key || !dayEvents || dayEvents.length === 0) {
      calSelectedPanel.hidden = true;
      calSelectedPanel.innerHTML = "";
      return;
    }

    const [y, m, d] = key.split("-").map(Number);
    const label = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(new Date(y, m - 1, d));

    calSelectedPanel.innerHTML = "";
    const heading = document.createElement("p");
    heading.className = "profile-cal-selected-title";
    heading.textContent = `Events on ${label}`;
    calSelectedPanel.append(heading);

    const list = document.createElement("div");
    list.className = "profile-cal-selected-list";
    dayEvents.forEach((ev) => {
      const item = document.createElement("a");
      item.className = "profile-cal-event-link";
      item.href = `./event-details.html?id=${encodeURIComponent(ev.id)}`;

      const timeSpan = document.createElement("span");
      timeSpan.className = "profile-cal-event-time";
      timeSpan.textContent = ev.time;

      const titleSpan = document.createElement("span");
      titleSpan.className = "profile-cal-event-name";
      titleSpan.textContent = ev.title;

      item.append(timeSpan, titleSpan);
      list.append(item);
    });

    calSelectedPanel.append(list);
    calSelectedPanel.hidden = false;
  }

  function renderCalendar() {
    calMonthLabel.textContent = `${MONTH_NAMES[viewMonth - 1]} ${viewYear}`;
    calGrid.innerHTML = "";
    hideTooltip();

    const today = new Date();
    const todayKey = toDateKey(today.getFullYear(), today.getMonth() + 1, today.getDate());
    const firstDayOfWeek = (new Date(viewYear, viewMonth - 1, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();

    for (let i = 0; i < firstDayOfWeek; i += 1) {
      const spacer = document.createElement("span");
      spacer.className = "profile-cal-spacer";
      spacer.setAttribute("aria-hidden", "true");
      calGrid.append(spacer);
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const key = toDateKey(viewYear, viewMonth, day);
      const dayEvents = eventsByDate.get(key) || [];
      const hasEvent = dayEvents.length > 0;
      const hasRegistered = dayEvents.some((ev) => ev.isRegistered);

      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "profile-cal-day";
      cell.textContent = String(day);
      cell.classList.toggle("is-today", key === todayKey);
      cell.classList.toggle("has-event", hasEvent);
      cell.classList.toggle("has-registered-event", hasRegistered);
      cell.classList.toggle("is-selected", key === selectedDateKey);

      if (hasEvent) {
        const summary = dayEvents.map((ev) => `${ev.title} at ${ev.time}`).join(", ");
        cell.setAttribute("aria-label", `${day} ${MONTH_NAMES[viewMonth - 1]}: ${summary}`);
        cell.addEventListener("mouseenter", () => showTooltip(cell, dayEvents));
        cell.addEventListener("focus", () => showTooltip(cell, dayEvents));
        cell.addEventListener("mouseleave", hideTooltip);
        cell.addEventListener("blur", hideTooltip);
        cell.addEventListener("click", () => {
          selectedDateKey = key;
          renderCalendar();
          renderSelectedDayPanel(key, dayEvents);
        });
      } else {
        cell.setAttribute("aria-label", `${day} ${MONTH_NAMES[viewMonth - 1]}`);
        cell.addEventListener("click", () => {
          selectedDateKey = null;
          renderCalendar();
          renderSelectedDayPanel(null, []);
        });
      }

      calGrid.append(cell);
    }
  }

  calPrevBtn.addEventListener("click", () => {
    viewMonth -= 1;
    if (viewMonth < 1) {
      viewMonth = 12;
      viewYear -= 1;
    }
    selectedDateKey = null;
    renderSelectedDayPanel(null, []);
    renderCalendar();
  });

  calNextBtn.addEventListener("click", () => {
    viewMonth += 1;
    if (viewMonth > 12) {
      viewMonth = 1;
      viewYear += 1;
    }
    selectedDateKey = null;
    renderSelectedDayPanel(null, []);
    renderCalendar();
  });

  // ===== Profile Picture Modal =====
  function openAvatarModal() {
    avatarModalError.textContent = "";
    avatarInput.value = "";
    renderAvatar();
    avatarModal.classList.add("open");
    avatarModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    avatarUploadBtn.focus();
  }

  function closeAvatarModal() {
    if (!avatarModal.classList.contains("open")) return;
    avatarModal.classList.remove("open");
    avatarModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    avatarBtn.focus();
  }

  function setModalBusy(busy) {
    avatarRemoveBtn.disabled = busy || !currentUser?.profile_picture;
    avatarUploadBtn.disabled = busy;
    avatarCancelBtn.disabled = busy;
  }

  avatarBtn.addEventListener("click", openAvatarModal);
  avatarCancelBtn.addEventListener("click", closeAvatarModal);
  avatarModal.addEventListener("click", (event) => {
    if (event.target === avatarModal) closeAvatarModal();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (avatarModal.classList.contains("open")) {
      closeAvatarModal();
    } else if (changePasswordModal?.classList.contains("open")) {
      closeChangePasswordModal();
    }
  });

  // ===== Change Password Modal =====
  function openChangePasswordModal() {
    if (!changePasswordModal) return;
    changePasswordForm.reset();
    changePasswordError.textContent = "";
    window.CoventryAuth?.renderPasswordStrengthMeter(changePasswordStrength, "");
    changePasswordModal.classList.add("open");
    changePasswordModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    currentPasswordInput.focus();
  }

  function closeChangePasswordModal() {
    if (!changePasswordModal || !changePasswordModal.classList.contains("open")) return;
    changePasswordModal.classList.remove("open");
    changePasswordModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    changePasswordBtn?.focus();
  }

  changePasswordBtn?.addEventListener("click", openChangePasswordModal);
  changePasswordCancelBtn?.addEventListener("click", closeChangePasswordModal);
  changePasswordModal?.addEventListener("click", (event) => {
    if (event.target === changePasswordModal) closeChangePasswordModal();
  });

  newPasswordInput?.addEventListener("input", () => {
    window.CoventryAuth?.renderPasswordStrengthMeter(changePasswordStrength, newPasswordInput.value);
  });

  changePasswordForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    changePasswordError.textContent = "";

    const currentPassword = currentPasswordInput.value;
    const newPassword = newPasswordInput.value;
    const confirmNewPassword = confirmNewPasswordInput.value;

    if (!currentPassword) {
      changePasswordError.textContent = "Please enter your current password.";
      currentPasswordInput.focus();
      return;
    }

    const strength = window.CoventryAuth?.evaluatePasswordStrength(newPassword);
    if (strength && !strength.valid) {
      changePasswordError.textContent =
        "Password is too easy. Use at least 8 characters with a mix of letters, numbers, or symbols (Medium or Reliable).";
      newPasswordInput.focus();
      return;
    }

    if (currentPassword === newPassword) {
      changePasswordError.textContent = "New password must be different from your current password.";
      newPasswordInput.focus();
      return;
    }

    if (newPassword !== confirmNewPassword) {
      changePasswordError.textContent = "New passwords do not match.";
      confirmNewPasswordInput.focus();
      return;
    }

    changePasswordSubmitBtn.disabled = true;
    changePasswordCancelBtn.disabled = true;
    changePasswordSubmitBtn.textContent = "Saving...";

    try {
      const res = await fetch("/api/me/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        changePasswordError.textContent = data.error || "Could not update password.";
        return;
      }

      changePasswordForm.reset();
      if (passwordStatusEl) {
        passwordStatusEl.textContent = "Password updated successfully.";
      }
      closeChangePasswordModal();
    } catch {
      changePasswordError.textContent = "Could not reach the server. Please try again.";
    } finally {
      changePasswordSubmitBtn.disabled = false;
      changePasswordCancelBtn.disabled = false;
      changePasswordSubmitBtn.textContent = "Save password";
    }
  });

  avatarUploadBtn.addEventListener("click", () => {
    avatarModalError.textContent = "";
    avatarInput.click();
  });

  avatarInput.addEventListener("change", async () => {
    const file = avatarInput.files?.[0];
    if (!file) return;
    avatarModalError.textContent = "";

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      avatarModalError.textContent = "Please choose a PNG, JPG or WebP image.";
      avatarInput.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      avatarModalError.textContent = "Profile picture must be smaller than 2 MB.";
      avatarInput.value = "";
      return;
    }

    const body = new FormData();
    body.append("profile_picture", file);
    setModalBusy(true);
    avatarUploadBtn.textContent = "Uploading...";

    try {
      const res = await fetch("/api/me/profile-picture", { method: "PATCH", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        avatarModalError.textContent = data.error || "Could not upload profile picture.";
        return;
      }

      currentUser = { ...currentUser, profile_picture: data.profile_picture };
      renderAvatar();
      avatarStatus.textContent = "Profile picture updated.";
      window.dispatchEvent(new CustomEvent("profile:updated", { detail: currentUser }));
      closeAvatarModal();
    } catch {
      avatarModalError.textContent = "Could not reach the server. Please try again.";
    } finally {
      avatarUploadBtn.textContent = "Upload";
      setModalBusy(false);
    }
  });

  avatarRemoveBtn.addEventListener("click", async () => {
    if (!currentUser?.profile_picture) return;
    avatarModalError.textContent = "";
    setModalBusy(true);
    avatarRemoveBtn.textContent = "Removing...";

    try {
      const res = await fetch("/api/me/profile-picture", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        avatarModalError.textContent = data.error || "Could not remove profile picture.";
        return;
      }

      currentUser = { ...currentUser, profile_picture: null };
      renderAvatar();
      avatarStatus.textContent = "Profile picture removed.";
      window.dispatchEvent(new CustomEvent("profile:updated", { detail: currentUser }));
      closeAvatarModal();
    } catch {
      avatarModalError.textContent = "Could not reach the server. Please try again.";
    } finally {
      avatarRemoveBtn.textContent = "Remove";
      setModalBusy(false);
    }
  });

  // ===== Initialization =====
  async function loadProfile(providedUser) {
    let user = providedUser;
    let calendarEvents = [];

    try {
      if (user === undefined) {
        const meRes = await fetch("/api/me");
        user = meRes.ok ? await meRes.json() : null;
      }

      if (user) {
        const evRes = await fetch("/api/me/events");
        calendarEvents = evRes.ok ? await evRes.json() : [];
      }
    } catch {
      user = null;
    }

    currentUser = user;
    if (!currentUser) {
      profileGrid.hidden = true;
      profileGuard.hidden = false;
      return;
    }

    profileGuard.hidden = true;
    profileGrid.hidden = false;
    avatarStatus.textContent = "";
    if (passwordStatusEl) passwordStatusEl.textContent = "";
    firstNameEl.textContent = currentUser.first_name || "—";
    lastNameEl.textContent = currentUser.last_name || "—";
    if (usernameEl) usernameEl.textContent = currentUser.username || "—";

    renderAvatar();
    renderClubs();

    eventsByDate = groupEventsByDateKey(calendarEvents);
    selectedDateKey = null;
    renderSelectedDayPanel(null, []);
    renderCalendar();
  }

  window.addEventListener("auth:change", (event) => loadProfile(event.detail));
  loadProfile();
}
