const FALLBACK_EVENT_BANNER = "/images/logo/placeholder-club.png";
const MAX_BANNER_BYTES = 2 * 1024 * 1024;
const ALLOWED_BANNER_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MIN_HOUR = 9;
const MAX_HOUR = 18;

const pad2 = (n) => String(n).padStart(2, "0");

/** Return true when the signed-in user is an admin or the leader of the event's club. */
function canUserManageEvent(user, clubId) {
  const id = Number(clubId);
  if (!user || !Number.isInteger(id) || id <= 0) return false;
  if (user.role === "administrator") return true;
  const managedIds = Array.isArray(user.managedClubIds) ? user.managedClubIds.map(Number) : [];
  if (managedIds.includes(id)) return true;
  const clubs = Array.isArray(user.clubs) ? user.clubs : [];
  return clubs.some((club) => Number(club.id) === id && club.role === "leader");
}

/** Format a Date or date string into YYYY-MM-DD and HH:MM strings for HTML5 inputs. */
function formatDateTimeInputs(rawDate) {
  if (!rawDate) return { date: "", time: "" };
  const parsed = rawDate instanceof Date ? rawDate : new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return { date: "", time: "" };
  return {
    date: `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`,
    time: `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`
  };
}

/** Validate edit form inputs and build a YYYY-MM-DD HH:MM:00 SQL datetime string. */
function validateEventEdit({ title, date, time, location, description, bannerFile }) {
  const errors = {};
  const trimmedTitle = typeof title === "string" ? title.trim() : "";
  const trimmedLocation = typeof location === "string" ? location.trim() : "";
  const trimmedDescription = typeof description === "string" ? description.trim() : "";
  const trimmedDate = typeof date === "string" ? date.trim() : "";
  const trimmedTime = typeof time === "string" ? time.trim() : "";

  if (!trimmedTitle) errors.title = "Enter an event title.";
  if (!trimmedLocation) errors.location = "Enter an event location.";
  if (!trimmedDescription) errors.description = "Describe your event.";

  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmedDate);
  if (!trimmedDate) {
    errors.date = "Choose an event date.";
  } else if (!dateMatch) {
    errors.date = "Enter a valid date.";
  } else {
    const y = Number(dateMatch[1]);
    const m = Number(dateMatch[2]);
    const d = Number(dateMatch[3]);
    const check = new Date(y, m - 1, d);
    if (check.getFullYear() !== y || check.getMonth() !== m - 1 || check.getDate() !== d) {
      errors.date = "Enter a real calendar date.";
    }
  }

  const timeMatch = /^(\d{2}):(\d{2})$/.exec(trimmedTime);
  if (!trimmedTime) {
    errors.time = "Choose an event time.";
  } else if (!timeMatch) {
    errors.time = "Enter a time between 09:00 and 18:00.";
  } else {
    const hour = Number(timeMatch[1]);
    const minute = Number(timeMatch[2]);
    if (hour < MIN_HOUR || hour > MAX_HOUR || minute < 0 || minute > 59 || (hour === MAX_HOUR && minute > 0)) {
      errors.time = "Enter a time between 09:00 and 18:00.";
    }
  }

  if (bannerFile) {
    if (!ALLOWED_BANNER_TYPES.includes(bannerFile.type)) {
      errors.banner = "The banner must be a PNG, JPG or WebP image.";
    } else if (bannerFile.size > MAX_BANNER_BYTES) {
      errors.banner = "The banner must be smaller than 2 MB.";
    }
  }

  const eventDateSql = !errors.date && !errors.time ? `${trimmedDate} ${trimmedTime}:00` : null;
  return { errors, eventDateSql };
}

if (typeof module !== "undefined") {
  module.exports = { canUserManageEvent, formatDateTimeInputs, validateEventEdit };
}

if (typeof document !== "undefined" && document.getElementById("eventDetailTitle")) {
  const eventHero = document.getElementById("eventDetailHero");
  const eventContent = document.getElementById("eventDetailContent");
  const eventNotFound = document.getElementById("eventNotFound");

  const clubPill = document.getElementById("eventClubPill");
  const titleEl = document.getElementById("eventDetailTitle");
  const heroDateEl = document.getElementById("eventHeroDate");
  const heroLocationEl = document.getElementById("eventHeroLocation");
  const bannerEl = document.getElementById("eventDetailBanner");
  const descriptionEl = document.getElementById("eventDetailDescription");
  const dateEl = document.getElementById("eventDetailDate");
  const timeEl = document.getElementById("eventDetailTime");
  const locationEl = document.getElementById("eventDetailLocation");
  const clubLinkEl = document.getElementById("eventDetailClubLink");
  const registerBtn = document.getElementById("registerEventButton");
  const registerMessage = document.getElementById("registerEventMessage");

  const eventActionBar = document.getElementById("eventActionBar");
  const editEventBtn = document.getElementById("editEventBtn");
  const deleteEventBtn = document.getElementById("deleteEventBtn");
  const eventActionStatus = document.getElementById("eventActionStatus");

  const editEventModal = document.getElementById("editEventModal");
  const editEventClose = document.getElementById("editEventClose");
  const editEventCancelBtn = document.getElementById("editEventCancelBtn");
  const editEventForm = document.getElementById("editEventForm");
  const editEventTitleInput = document.getElementById("editEventTitle");
  const editEventDateInput = document.getElementById("editEventDate");
  const editEventTimeInput = document.getElementById("editEventTime");
  const editEventLocationInput = document.getElementById("editEventLocation");
  const editEventBannerInput = document.getElementById("editEventBanner");
  const editEventBannerPreview = document.getElementById("editEventBannerPreview");
  const editEventRemoveBannerWrap = document.getElementById("editEventRemoveBannerWrap");
  const editEventRemoveBanner = document.getElementById("editEventRemoveBanner");
  const editEventDescriptionInput = document.getElementById("editEventDescription");
  const editEventFormError = document.getElementById("editEventFormError");
  const editEventSaveBtn = document.getElementById("editEventSaveBtn");

  const confirmModal = document.getElementById("confirmActionModal");
  const confirmModalTitle = document.getElementById("confirmModalTitle");
  const confirmModalMessage = document.getElementById("confirmModalMessage");
  const confirmModalError = document.getElementById("confirmModalError");
  const confirmPrimaryBtn = document.getElementById("confirmPrimaryBtn");
  const confirmCancelBtn = document.getElementById("confirmCancelBtn");

  let currentEvent = null;
  let currentClub = null;
  let currentUser = null;
  let bannerPreviewObjectUrl = null;
  let modalReturnFocus = null;
  let confirmCallback = null;
  let confirmReturnFocus = null;

  function showNotFound() {
    if (eventHero) eventHero.hidden = true;
    if (eventContent) eventContent.hidden = true;
    if (eventNotFound) eventNotFound.hidden = false;
  }

  function renderEventDetails(event, club) {
    document.title = `${event.title} | Coventry Clubs`;
    titleEl.textContent = event.title;
    descriptionEl.textContent = event.description || "More details coming soon.";

    const clubName = club?.name || "Campus club";
    const clubHref = club?.name
      ? `./club-details.html?club=${encodeURIComponent(club.name)}`
      : "./clubs.html#clubs";
    clubPill.textContent = clubName;
    clubPill.href = clubHref;
    clubLinkEl.textContent = clubName;
    clubLinkEl.href = clubHref;

    const parsedDate = event.event_date ? new Date(event.event_date) : null;
    const hasValidDate = parsedDate && !Number.isNaN(parsedDate.getTime());

    const dateText = hasValidDate
      ? new Intl.DateTimeFormat("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric"
        }).format(parsedDate)
      : "Date to be confirmed";

    const timeText = hasValidDate
      ? new Intl.DateTimeFormat("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false
        }).format(parsedDate)
      : "--:--";

    const locationText = event.location || "Campus";
    heroDateEl.textContent = hasValidDate ? `${dateText} · ${timeText}` : dateText;
    heroLocationEl.textContent = locationText;
    dateEl.textContent = dateText;
    timeEl.textContent = timeText;
    locationEl.textContent = locationText;

    const fallbackSrc = club?.banner || FALLBACK_EVENT_BANNER;
    bannerEl.onerror = () => {
      if (bannerEl.dataset.fallbackApplied === "2") return;
      if (bannerEl.dataset.fallbackApplied !== "1" && club?.banner && !bannerEl.src.endsWith(club.banner)) {
        bannerEl.dataset.fallbackApplied = "1";
        bannerEl.src = club.banner;
      } else {
        bannerEl.dataset.fallbackApplied = "2";
        bannerEl.src = FALLBACK_EVENT_BANNER;
      }
    };
    delete bannerEl.dataset.fallbackApplied;
    bannerEl.src = event.banner || fallbackSrc;
    bannerEl.alt = `${event.title} banner`;
    bannerEl.hidden = false;
  }

  function updateActionBarVisibility() {
    if (!eventActionBar) return;
    const canManage = Boolean(currentEvent && canUserManageEvent(currentUser, currentEvent.club_id));
    eventActionBar.hidden = !canManage;
  }

  function setEditError(id, msg) {
    const el = document.getElementById(id);
    if (el) el.textContent = msg || "";
  }

  function clearEditErrors() {
    [
      "editEventTitleError",
      "editEventDateError",
      "editEventTimeError",
      "editEventLocationError",
      "editEventBannerError",
      "editEventDescriptionError",
      "editEventFormError"
    ].forEach((id) => setEditError(id, ""));
  }

  function openEditModal() {
    if (!currentEvent || !editEventModal) return;
    clearEditErrors();

    editEventTitleInput.value = currentEvent.title || "";
    const { date, time } = formatDateTimeInputs(currentEvent.event_date);
    editEventDateInput.value = date;
    editEventTimeInput.value = time;
    editEventLocationInput.value = currentEvent.location || "";
    editEventDescriptionInput.value = currentEvent.description || "";
    editEventBannerInput.value = "";
    if (bannerPreviewObjectUrl) {
      URL.revokeObjectURL(bannerPreviewObjectUrl);
      bannerPreviewObjectUrl = null;
    }
    editEventBannerPreview.src = currentEvent.banner || currentClub?.banner || FALLBACK_EVENT_BANNER;
    if (editEventRemoveBannerWrap && editEventRemoveBanner) {
      editEventRemoveBanner.checked = false;
      editEventRemoveBannerWrap.hidden = !currentEvent.banner;
    }

    modalReturnFocus = editEventBtn;
    editEventModal.classList.add("open");
    editEventModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    editEventTitleInput.focus();
  }

  function closeEditModal() {
    if (!editEventModal || !editEventModal.classList.contains("open")) return;
    editEventModal.classList.remove("open");
    editEventModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (bannerPreviewObjectUrl) {
      URL.revokeObjectURL(bannerPreviewObjectUrl);
      bannerPreviewObjectUrl = null;
    }
    if (modalReturnFocus && typeof modalReturnFocus.focus === "function") {
      modalReturnFocus.focus();
    }
    modalReturnFocus = null;
  }

  function openConfirmModal({ title, message, confirmLabel = "Delete", triggerEl, onConfirm }) {
    if (!confirmModal) return;
    confirmModalTitle.textContent = title;
    confirmModalMessage.textContent = message;
    confirmModalError.textContent = "";
    confirmPrimaryBtn.textContent = confirmLabel;
    confirmPrimaryBtn.disabled = false;
    confirmCancelBtn.disabled = false;
    confirmCallback = onConfirm;
    confirmReturnFocus = triggerEl || deleteEventBtn;
    confirmModal.classList.add("open");
    confirmModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    confirmCancelBtn.focus();
  }

  function closeConfirmModal() {
    if (!confirmModal || !confirmModal.classList.contains("open")) return;
    confirmModal.classList.remove("open");
    confirmModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    confirmCallback = null;
    if (confirmReturnFocus && typeof confirmReturnFocus.focus === "function") {
      confirmReturnFocus.focus();
    }
    confirmReturnFocus = null;
  }

  editEventBtn?.addEventListener("click", openEditModal);
  editEventClose?.addEventListener("click", closeEditModal);
  editEventCancelBtn?.addEventListener("click", closeEditModal);
  editEventModal?.addEventListener("click", (event) => {
    if (event.target === editEventModal) closeEditModal();
  });

  editEventBannerInput?.addEventListener("change", () => {
    setEditError("editEventBannerError", "");
    const file = editEventBannerInput.files?.[0];
    if (!file) return;
    if (!ALLOWED_BANNER_TYPES.includes(file.type)) {
      setEditError("editEventBannerError", "The banner must be a PNG, JPG or WebP image.");
      editEventBannerInput.value = "";
      return;
    }
    if (file.size > MAX_BANNER_BYTES) {
      setEditError("editEventBannerError", "The banner must be smaller than 2 MB.");
      editEventBannerInput.value = "";
      return;
    }
    if (bannerPreviewObjectUrl) URL.revokeObjectURL(bannerPreviewObjectUrl);
    bannerPreviewObjectUrl = URL.createObjectURL(file);
    editEventBannerPreview.src = bannerPreviewObjectUrl;
    if (editEventRemoveBanner) editEventRemoveBanner.checked = false;
  });

  editEventForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!currentEvent) return;
    clearEditErrors();

    const bannerFile = editEventBannerInput.files?.[0] || null;
    const { errors, eventDateSql } = validateEventEdit({
      title: editEventTitleInput.value,
      date: editEventDateInput.value,
      time: editEventTimeInput.value,
      location: editEventLocationInput.value,
      description: editEventDescriptionInput.value,
      bannerFile
    });

    if (Object.keys(errors).length > 0) {
      if (errors.title) setEditError("editEventTitleError", errors.title);
      if (errors.date) setEditError("editEventDateError", errors.date);
      if (errors.time) setEditError("editEventTimeError", errors.time);
      if (errors.location) setEditError("editEventLocationError", errors.location);
      if (errors.banner) setEditError("editEventBannerError", errors.banner);
      if (errors.description) setEditError("editEventDescriptionError", errors.description);
      return;
    }

    const body = new FormData();
    body.append("title", editEventTitleInput.value.trim());
    body.append("event_date", eventDateSql);
    body.append("location", editEventLocationInput.value.trim());
    body.append("description", editEventDescriptionInput.value.trim());
    if (bannerFile) {
      body.append("banner", bannerFile);
    } else if (editEventRemoveBanner?.checked) {
      body.append("remove_banner", "true");
    }

    editEventSaveBtn.disabled = true;
    editEventSaveBtn.textContent = "Saving...";

    try {
      const res = await fetch(`/events/${currentEvent.id}`, { method: "PATCH", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.errors) {
          if (data.errors.title) setEditError("editEventTitleError", data.errors.title);
          if (data.errors.event_date) setEditError("editEventDateError", data.errors.event_date);
          if (data.errors.location) setEditError("editEventLocationError", data.errors.location);
          if (data.errors.banner) setEditError("editEventBannerError", data.errors.banner);
          if (data.errors.description) setEditError("editEventDescriptionError", data.errors.description);
        } else {
          setEditError("editEventFormError", data.error || "Could not update event.");
        }
        return;
      }

      if (data.event && data.event.id) {
        currentEvent = data.event;
      } else {
        const refreshed = await fetch(`/events/${currentEvent.id}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (refreshed && refreshed.id) currentEvent = refreshed;
      }
      renderEventDetails(currentEvent, currentClub);
      if (eventActionStatus) eventActionStatus.textContent = "Event updated.";
      closeEditModal();
    } catch {
      setEditError("editEventFormError", "Could not reach the server. Please try again.");
    } finally {
      editEventSaveBtn.disabled = false;
      editEventSaveBtn.textContent = "Save changes";
    }
  });

  deleteEventBtn?.addEventListener("click", () => {
    if (!currentEvent) return;
    openConfirmModal({
      title: "Delete event",
      message: `Delete "${currentEvent.title}"? This permanently removes the event and its registrations.`,
      confirmLabel: "Delete event",
      triggerEl: deleteEventBtn,
      onConfirm: async () => {
        const res = await fetch(`/events/${currentEvent.id}`, { method: "DELETE" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Could not delete event.");
        }
        window.location.href = "./clubs.html#events";
      }
    });
  });

  confirmCancelBtn?.addEventListener("click", closeConfirmModal);
  confirmModal?.addEventListener("click", (event) => {
    if (event.target === confirmModal) closeConfirmModal();
  });
  confirmPrimaryBtn?.addEventListener("click", async () => {
    if (!confirmCallback) return;
    confirmModalError.textContent = "";
    confirmPrimaryBtn.disabled = true;
    confirmCancelBtn.disabled = true;
    try {
      await confirmCallback();
    } catch (err) {
      confirmModalError.textContent = err?.message || "Action failed. Please try again.";
      confirmPrimaryBtn.disabled = false;
      confirmCancelBtn.disabled = false;
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (confirmModal?.classList.contains("open")) {
      closeConfirmModal();
    } else if (editEventModal?.classList.contains("open")) {
      closeEditModal();
    }
  });

  window.addEventListener("auth:change", (event) => {
    currentUser = event.detail || null;
    updateActionBarVisibility();
  });

  async function initializeEventDetails() {
    const params = new URLSearchParams(window.location.search);
    const eventId = Number(params.get("id"));
    if (!Number.isInteger(eventId) || eventId <= 0) {
      showNotFound();
      return;
    }

    let event = null;
    try {
      const [eventRes, userRes] = await Promise.all([
        fetch(`/events/${eventId}`),
        fetch("/api/me").catch(() => null)
      ]);
      if (userRes && userRes.ok) {
        currentUser = await userRes.json().catch(() => null);
      }
      if (!eventRes.ok) {
        showNotFound();
        return;
      }
      event = await eventRes.json();
    } catch {
      showNotFound();
      return;
    }

    if (!event || !event.id) {
      showNotFound();
      return;
    }

    currentEvent = event;

    if (event.club_id) {
      try {
        const clubRes = await fetch(`/clubs/${event.club_id}`);
        if (clubRes.ok) currentClub = await clubRes.json();
      } catch {
        currentClub = null;
      }
    }

    renderEventDetails(currentEvent, currentClub);
    updateActionBarVisibility();

    const markSignedUp = (message = "you signed up for this event") => {
      registerMessage.textContent = message;
      registerBtn.setAttribute("aria-pressed", "true");
      registerBtn.classList.add("is-registered");
    };

    try {
      const statusRes = await fetch(`/events/${eventId}/registration/me`);
      if (statusRes.ok) {
        const statusData = await statusRes.json();
        if (statusData?.registered) markSignedUp();
      }
    } catch {
      // Ignore registration status lookup errors.
    }

    registerBtn.addEventListener("click", async () => {
      registerBtn.disabled = true;
      try {
        const res = await fetch(`/events/${eventId}/register`, { method: "POST" });
        if (res.ok || res.status === 401) {
          const data = await res.json().catch(() => ({}));
          markSignedUp(res.ok ? (data.message || "you signed up for this event") : "you signed up for this event");
        } else {
          const data = await res.json().catch(() => ({}));
          registerMessage.textContent = data.error || "Could not sign up for this event.";
        }
      } catch {
        markSignedUp();
      } finally {
        registerBtn.disabled = false;
      }
    });
  }

  initializeEventDetails();
}
