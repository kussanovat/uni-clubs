const DEFAULT_CLUB_BANNER = "/images/logo/placeholder-club.png";
const MAX_BANNER_BYTES = 2 * 1024 * 1024;
const ALLOWED_BANNER_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MIN_HOUR = 9;
const MAX_HOUR = 18;

const pad2 = (n) => String(n).padStart(2, "0");

/** Return only the clubs where the signed-in user holds the leader role. */
function getOwnedClubs(user, allClubs = []) {
  if (!user || !Array.isArray(user.clubs)) return [];
  const clubById = new Map(
    (Array.isArray(allClubs) ? allClubs : []).map((club) => [Number(club.id), club])
  );
  return user.clubs
    .filter((club) => club && club.role === "leader")
    .map((club) => {
      const fullClub = clubById.get(Number(club.id)) || {};
      return {
        id: Number(club.id),
        name: club.name || fullClub.name || "Club",
        category_name: fullClub.category_name || "Club",
        banner: fullClub.banner || DEFAULT_CLUB_BANNER
      };
    });
}

/** Format calendar parts as dd/mm/yy. */
function formatDateDMY(year, month, day) {
  return `${pad2(day)}/${pad2(month)}/${String(year).slice(-2)}`;
}

/** Parse dd/mm/yy or dd/mm/yyyy (with optional spaces around slashes) into calendar parts. */
function parseDateInput(raw) {
  if (typeof raw !== "string") return null;
  const match = /^\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{2}|\d{4})\s*$/.exec(raw);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const yearToken = match[3];
  const year = yearToken.length === 2 ? 2000 + Number(yearToken) : Number(yearToken);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/** Parse H:MM or HH:MM within 09:00–18:00 inclusive. */
function parseTimeInput(raw) {
  if (typeof raw !== "string") return null;
  const match = /^\s*(\d{1,2})\s*:\s*(\d{2})\s*$/.exec(raw);
  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < MIN_HOUR || hour > MAX_HOUR || minute < 0 || minute > 59) return null;
  if (hour === MAX_HOUR && minute > 0) return null;

  return { hour, minute, formatted: `${pad2(hour)}:${pad2(minute)}` };
}

/** Build a MySQL DATETIME string in local wall-clock time without UTC conversion. */
function buildEventDateSql(dateParts, timeParts) {
  if (!dateParts || !timeParts) return null;
  return `${dateParts.year}-${pad2(dateParts.month)}-${pad2(dateParts.day)} ${pad2(timeParts.hour)}:${pad2(timeParts.minute)}:00`;
}

if (typeof module !== "undefined") {
  module.exports = {
    getOwnedClubs,
    formatDateDMY,
    parseDateInput,
    parseTimeInput,
    buildEventDateSql
  };
}

if (typeof document !== "undefined" && document.getElementById("eventForm")) {
  const form = document.getElementById("eventForm");
  const guard = document.getElementById("eventGuard");
  const guardTitle = document.getElementById("eventGuardTitle");
  const guardText = document.getElementById("eventGuardText");
  const successCard = document.getElementById("eventSuccess");
  const successText = document.getElementById("eventSuccessText");
  const viewCreatedEventBtn = document.getElementById("viewCreatedEventBtn");
  const createAnotherBtn = document.getElementById("createAnotherEventBtn");

  const titleInput = document.getElementById("eventTitle");
  const clubIdInput = document.getElementById("eventClubId");
  const clubPickerTrigger = document.getElementById("clubPickerTrigger");
  const clubPickerText = document.getElementById("clubPickerText");
  const clubPickerModal = document.getElementById("clubPickerModal");
  const clubPickerClose = document.getElementById("clubPickerClose");
  const clubPickerList = document.getElementById("clubPickerList");

  const dateInputPill = document.getElementById("dateInputPill");
  const dateInput = document.getElementById("eventDate");
  const datePickerToggle = document.getElementById("datePickerToggle");
  const calendarPopover = document.getElementById("calendarPopover");
  const calendarMonthLabel = document.getElementById("calendarMonthLabel");
  const calendarPrevMonth = document.getElementById("calendarPrevMonth");
  const calendarNextMonth = document.getElementById("calendarNextMonth");
  const calendarGrid = document.getElementById("calendarGrid");

  const timeInputPill = document.getElementById("timeInputPill");
  const timeInput = document.getElementById("eventTime");
  const timePickerToggle = document.getElementById("timePickerToggle");
  const timePopover = document.getElementById("timePopover");
  const hourScrollList = document.getElementById("hourScrollList");
  const minuteScrollList = document.getElementById("minuteScrollList");
  const timePreviewValue = document.getElementById("timePreviewValue");
  const timeDoneBtn = document.getElementById("timeDoneBtn");

  const locationInput = document.getElementById("eventLocation");
  const bannerInput = document.getElementById("eventBanner");
  const bannerDropzone = document.getElementById("bannerDropzone");
  const bannerEmptyState = document.getElementById("bannerEmptyState");
  const bannerPreviewState = document.getElementById("bannerPreviewState");
  const bannerPreviewImg = document.getElementById("bannerPreviewImg");
  const bannerFileName = document.getElementById("bannerFileName");
  const bannerChangeBtn = document.getElementById("bannerChangeBtn");
  const bannerRemoveBtn = document.getElementById("bannerRemoveBtn");
  const descriptionInput = document.getElementById("eventDescription");
  const formError = document.getElementById("eventFormError");
  const submitBtn = document.getElementById("createEventSubmit");

  const FIELD_CONFIG = {
    eventTitle: titleInput,
    eventClub: clubPickerTrigger,
    eventDate: dateInput,
    eventTime: timeInput,
    eventLocation: locationInput,
    eventBanner: bannerDropzone,
    eventDescription: descriptionInput
  };

  const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  let ownedClubs = [];
  let selectedClubId = null;
  let calendarViewYear = new Date().getFullYear();
  let calendarViewMonth = new Date().getMonth() + 1;
  let pickerHour = MIN_HOUR;
  let pickerMinute = 0;
  let selectedBannerFile = null;
  let previewObjectUrl = null;
  let clubsCache = null;

  function showError(key, message) {
    const errorEl = document.getElementById(`${key}Error`);
    if (errorEl) errorEl.textContent = message || "";
    const control = FIELD_CONFIG[key];
    if (control) control.setAttribute("aria-invalid", message ? "true" : "false");
    if (key === "eventDate") dateInputPill.classList.toggle("is-invalid", Boolean(message));
    if (key === "eventTime") timeInputPill.classList.toggle("is-invalid", Boolean(message));
  }

  function clearErrors() {
    Object.keys(FIELD_CONFIG).forEach((key) => showError(key, ""));
    formError.textContent = "";
  }

  // ===== Club picker popup =====
  function renderClubPickerList() {
    clubPickerList.innerHTML = "";
    ownedClubs.forEach((club) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "club-picker-item";
      option.setAttribute("role", "option");
      const isSelected = Number(club.id) === Number(selectedClubId);
      option.classList.toggle("is-selected", isSelected);
      option.setAttribute("aria-selected", String(isSelected));

      const thumb = document.createElement("img");
      thumb.className = "club-picker-thumb";
      thumb.src = club.banner || DEFAULT_CLUB_BANNER;
      thumb.alt = "";

      const meta = document.createElement("span");
      meta.className = "club-picker-meta";
      const name = document.createElement("strong");
      name.textContent = club.name;
      const category = document.createElement("span");
      category.textContent = club.category_name || "Club";
      meta.append(name, category);

      const check = document.createElement("span");
      check.className = "club-picker-check";
      check.setAttribute("aria-hidden", "true");
      check.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.2 3 3 6-6.2"/></svg>`;

      option.append(thumb, meta, check);
      option.addEventListener("click", () => {
        selectClub(club);
        closeClubModal();
      });
      clubPickerList.append(option);
    });
  }

  function selectClub(club) {
    if (!club) {
      selectedClubId = null;
      clubIdInput.value = "";
      clubPickerText.textContent = "Select your club";
      clubPickerText.classList.add("is-placeholder");
    } else {
      selectedClubId = Number(club.id);
      clubIdInput.value = String(club.id);
      clubPickerText.textContent = club.name;
      clubPickerText.classList.remove("is-placeholder");
      showError("eventClub", "");
    }
    renderClubPickerList();
  }

  function openClubModal() {
    closePopovers();
    renderClubPickerList();
    clubPickerModal.classList.add("open");
    clubPickerModal.setAttribute("aria-hidden", "false");
    clubPickerTrigger.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
    const active = clubPickerList.querySelector(".is-selected") || clubPickerList.querySelector(".club-picker-item");
    (active || clubPickerClose).focus();
  }

  function closeClubModal() {
    if (!clubPickerModal.classList.contains("open")) return;
    clubPickerModal.classList.remove("open");
    clubPickerModal.setAttribute("aria-hidden", "true");
    clubPickerTrigger.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
    clubPickerTrigger.focus();
  }

  clubPickerTrigger.addEventListener("click", openClubModal);
  clubPickerClose.addEventListener("click", closeClubModal);
  clubPickerModal.addEventListener("click", (event) => {
    if (event.target === clubPickerModal) closeClubModal();
  });

  // ===== Calendar popover =====
  function renderCalendar() {
    calendarMonthLabel.textContent = `${MONTH_NAMES[calendarViewMonth - 1]} ${calendarViewYear}`;
    calendarGrid.innerHTML = "";

    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const selected = parseDateInput(dateInput.value);

    const firstDayOfWeek = (new Date(calendarViewYear, calendarViewMonth - 1, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(calendarViewYear, calendarViewMonth, 0).getDate();

    for (let i = 0; i < firstDayOfWeek; i += 1) {
      const spacer = document.createElement("span");
      spacer.className = "calendar-spacer";
      spacer.setAttribute("aria-hidden", "true");
      calendarGrid.append(spacer);
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const cellTime = new Date(calendarViewYear, calendarViewMonth - 1, day).getTime();
      const isPast = cellTime < todayStart;
      const isToday = cellTime === todayStart;
      const isSelected = Boolean(
        selected &&
        selected.year === calendarViewYear &&
        selected.month === calendarViewMonth &&
        selected.day === day
      );

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "calendar-day";
      btn.textContent = String(day);
      btn.disabled = isPast;
      btn.classList.toggle("is-today", isToday);
      btn.classList.toggle("is-selected", isSelected);
      btn.setAttribute("aria-label", `${day} ${MONTH_NAMES[calendarViewMonth - 1]} ${calendarViewYear}`);
      btn.setAttribute("aria-pressed", String(isSelected));

      btn.addEventListener("click", () => {
        dateInput.value = formatDateDMY(calendarViewYear, calendarViewMonth, day);
        showError("eventDate", "");
        closeCalendarPopover();
        datePickerToggle.focus();
      });

      calendarGrid.append(btn);
    }
  }

  function openCalendarPopover() {
    closeTimePopover();
    const parsed = parseDateInput(dateInput.value);
    const base = parsed || { year: new Date().getFullYear(), month: new Date().getMonth() + 1 };
    calendarViewYear = base.year;
    calendarViewMonth = base.month;
    renderCalendar();
    calendarPopover.hidden = false;
    datePickerToggle.setAttribute("aria-expanded", "true");
  }

  function closeCalendarPopover() {
    calendarPopover.hidden = true;
    datePickerToggle.setAttribute("aria-expanded", "false");
  }

  datePickerToggle.addEventListener("click", (event) => {
    event.stopPropagation();
    if (calendarPopover.hidden) openCalendarPopover();
    else closeCalendarPopover();
  });

  calendarPrevMonth.addEventListener("click", () => {
    calendarViewMonth -= 1;
    if (calendarViewMonth < 1) {
      calendarViewMonth = 12;
      calendarViewYear -= 1;
    }
    renderCalendar();
  });

  calendarNextMonth.addEventListener("click", () => {
    calendarViewMonth += 1;
    if (calendarViewMonth > 12) {
      calendarViewMonth = 1;
      calendarViewYear += 1;
    }
    renderCalendar();
  });

  dateInput.addEventListener("blur", () => {
    const raw = dateInput.value.trim();
    if (!raw) return;
    const parsed = parseDateInput(raw);
    if (!parsed) {
      showError("eventDate", "Enter a valid date in dd/mm/yy format.");
      return;
    }
    dateInput.value = formatDateDMY(parsed.year, parsed.month, parsed.day);
    showError("eventDate", "");
  });

  // ===== Time scroll picker popover =====
  function syncTimePreview() {
    if (pickerHour === MAX_HOUR) pickerMinute = 0;
    const formatted = `${pad2(pickerHour)}:${pad2(pickerMinute)}`;
    timePreviewValue.textContent = formatted;

    hourScrollList.querySelectorAll(".time-option").forEach((btn) => {
      const active = Number(btn.dataset.value) === pickerHour;
      btn.classList.toggle("is-selected", active);
      btn.setAttribute("aria-selected", String(active));
    });

    minuteScrollList.querySelectorAll(".time-option").forEach((btn) => {
      const val = Number(btn.dataset.value);
      const disabled = pickerHour === MAX_HOUR && val > 0;
      const active = val === pickerMinute;
      btn.disabled = disabled;
      btn.classList.toggle("is-selected", active);
      btn.setAttribute("aria-selected", String(active));
    });
  }

  function buildTimeColumns() {
    hourScrollList.innerHTML = "";
    minuteScrollList.innerHTML = "";

    for (let h = MIN_HOUR; h <= MAX_HOUR; h += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "time-option";
      btn.role = "option";
      btn.dataset.value = String(h);
      btn.textContent = pad2(h);
      btn.addEventListener("click", () => {
        pickerHour = h;
        if (pickerHour === MAX_HOUR) pickerMinute = 0;
        syncTimePreview();
        timeInput.value = `${pad2(pickerHour)}:${pad2(pickerMinute)}`;
        showError("eventTime", "");
      });
      hourScrollList.append(btn);
    }

    for (let m = 0; m < 60; m += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "time-option";
      btn.role = "option";
      btn.dataset.value = String(m);
      btn.textContent = pad2(m);
      btn.addEventListener("click", () => {
        if (pickerHour === MAX_HOUR && m > 0) return;
        pickerMinute = m;
        syncTimePreview();
        timeInput.value = `${pad2(pickerHour)}:${pad2(pickerMinute)}`;
        showError("eventTime", "");
      });
      minuteScrollList.append(btn);
    }
  }

  function openTimePopover() {
    closeCalendarPopover();
    const parsed = parseTimeInput(timeInput.value);
    pickerHour = parsed ? parsed.hour : MIN_HOUR;
    pickerMinute = parsed ? parsed.minute : 0;
    syncTimePreview();
    timePopover.hidden = false;
    timePickerToggle.setAttribute("aria-expanded", "true");
    hourScrollList.querySelector(".is-selected")?.scrollIntoView({ block: "nearest" });
    minuteScrollList.querySelector(".is-selected")?.scrollIntoView({ block: "nearest" });
  }

  function closeTimePopover() {
    timePopover.hidden = true;
    timePickerToggle.setAttribute("aria-expanded", "false");
  }

  buildTimeColumns();

  timePickerToggle.addEventListener("click", (event) => {
    event.stopPropagation();
    if (timePopover.hidden) openTimePopover();
    else closeTimePopover();
  });

  timeDoneBtn.addEventListener("click", () => {
    timeInput.value = `${pad2(pickerHour)}:${pad2(pickerMinute)}`;
    showError("eventTime", "");
    closeTimePopover();
    timePickerToggle.focus();
  });

  timeInput.addEventListener("blur", () => {
    const raw = timeInput.value.trim();
    if (!raw) return;
    const parsed = parseTimeInput(raw);
    if (!parsed) {
      showError("eventTime", "Enter a time between 09:00 and 18:00.");
      return;
    }
    timeInput.value = parsed.formatted;
    showError("eventTime", "");
  });

  function closePopovers() {
    closeCalendarPopover();
    closeTimePopover();
  }

  document.addEventListener("click", (event) => {
    if (!calendarPopover.hidden && !calendarPopover.contains(event.target) && !dateInputPill.contains(event.target)) {
      closeCalendarPopover();
    }
    if (!timePopover.hidden && !timePopover.contains(event.target) && !timeInputPill.contains(event.target)) {
      closeTimePopover();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (clubPickerModal.classList.contains("open")) {
      closeClubModal();
    } else if (!calendarPopover.hidden) {
      closeCalendarPopover();
      datePickerToggle.focus();
    } else if (!timePopover.hidden) {
      closeTimePopover();
      timePickerToggle.focus();
    }
  });

  // ===== Banner upload & preview =====
  function clearBanner() {
    selectedBannerFile = null;
    bannerInput.value = "";
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = null;
    }
    bannerPreviewImg.src = "";
    bannerFileName.textContent = "";
    bannerPreviewState.hidden = true;
    bannerEmptyState.hidden = false;
    showError("eventBanner", "");
  }

  function applyBannerFile(file) {
    if (!file) return;
    if (!ALLOWED_BANNER_TYPES.includes(file.type)) {
      clearBanner();
      showError("eventBanner", "The banner must be a PNG, JPG or WebP image.");
      return;
    }
    if (file.size > MAX_BANNER_BYTES) {
      clearBanner();
      showError("eventBanner", "The banner must be smaller than 2 MB.");
      return;
    }

    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    selectedBannerFile = file;
    previewObjectUrl = URL.createObjectURL(file);
    bannerPreviewImg.src = previewObjectUrl;
    bannerFileName.textContent = file.name;
    bannerEmptyState.hidden = true;
    bannerPreviewState.hidden = false;
    showError("eventBanner", "");
  }

  bannerDropzone.addEventListener("click", (event) => {
    if (event.target.closest("#bannerRemoveBtn")) return;
    bannerInput.click();
  });

  bannerDropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      if (event.target.closest("#bannerRemoveBtn")) return;
      event.preventDefault();
      bannerInput.click();
    }
  });

  bannerChangeBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    bannerInput.click();
  });

  bannerRemoveBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    clearBanner();
    bannerDropzone.focus();
  });

  bannerInput.addEventListener("change", () => {
    const file = bannerInput.files?.[0];
    if (file) applyBannerFile(file);
  });

  bannerDropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    bannerDropzone.classList.add("is-dragover");
  });

  bannerDropzone.addEventListener("dragleave", () => {
    bannerDropzone.classList.remove("is-dragover");
  });

  bannerDropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    bannerDropzone.classList.remove("is-dragover");
    const file = event.dataTransfer?.files?.[0];
    if (file) applyBannerFile(file);
  });

  // ===== Validation & submission =====
  function validateForm() {
    const errors = {};
    const title = titleInput.value.trim();
    const location = locationInput.value.trim();
    const description = descriptionInput.value.trim();
    const dateParts = parseDateInput(dateInput.value);
    const timeParts = parseTimeInput(timeInput.value);

    if (!title) errors.eventTitle = "Enter an event title.";
    if (!selectedClubId || !ownedClubs.some((club) => club.id === selectedClubId)) {
      errors.eventClub = "Choose one of the clubs you lead.";
    }

    if (!dateInput.value.trim()) {
      errors.eventDate = "Choose an event date.";
    } else if (!dateParts) {
      errors.eventDate = "Enter a valid date in dd/mm/yy format.";
    }

    if (!timeInput.value.trim()) {
      errors.eventTime = "Choose an event time.";
    } else if (!timeParts) {
      errors.eventTime = "Enter a time between 09:00 and 18:00.";
    }

    if (dateParts && timeParts) {
      const eventTimeMs = new Date(
        dateParts.year,
        dateParts.month - 1,
        dateParts.day,
        timeParts.hour,
        timeParts.minute,
        0,
        0
      ).getTime();
      if (eventTimeMs < Date.now()) {
        errors.eventDate = "Choose a date and time in the future.";
      }
    }

    if (!location) errors.eventLocation = "Enter an event location.";
    if (!description) errors.eventDescription = "Describe your event.";

    if (selectedBannerFile) {
      if (!ALLOWED_BANNER_TYPES.includes(selectedBannerFile.type)) {
        errors.eventBanner = "The banner must be a PNG, JPG or WebP image.";
      } else if (selectedBannerFile.size > MAX_BANNER_BYTES) {
        errors.eventBanner = "The banner must be smaller than 2 MB.";
      }
    }

    return { errors, dateParts, timeParts };
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearErrors();
    closePopovers();

    const { errors, dateParts, timeParts } = validateForm();
    if (Object.keys(errors).length > 0) {
      Object.entries(errors).forEach(([key, msg]) => showError(key, msg));
      const firstInvalidKey = Object.keys(errors)[0];
      FIELD_CONFIG[firstInvalidKey]?.focus();
      return;
    }

    const body = new FormData();
    body.append("title", titleInput.value.trim());
    body.append("club_id", String(selectedClubId));
    body.append("event_date", buildEventDateSql(dateParts, timeParts));
    body.append("location", locationInput.value.trim());
    body.append("description", descriptionInput.value.trim());
    if (selectedBannerFile) {
      body.append("banner", selectedBannerFile);
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Creating...";

    try {
      const response = await fetch("/events", { method: "POST", body });
      const result = await response.json().catch(() => ({}));

      if (response.ok) {
        form.hidden = true;
        successText.textContent = result.message || "Your event is live and now appears in Upcoming events on the main page.";
        if (viewCreatedEventBtn) {
          viewCreatedEventBtn.href = result.id ? `./event-details.html?id=${result.id}` : "./clubs.html#events";
        }
        successCard.hidden = false;
        return;
      }

      if (result.errors) {
        const serverToUiMap = {
          title: "eventTitle",
          club_id: "eventClub",
          event_date: "eventDate",
          location: "eventLocation",
          banner: "eventBanner",
          description: "eventDescription"
        };
        Object.entries(result.errors).forEach(([field, message]) => {
          const uiKey = serverToUiMap[field];
          if (uiKey) showError(uiKey, message);
        });
        document.querySelector('[aria-invalid="true"]')?.focus();
      } else {
        formError.textContent = result.error || "Could not create event. Please try again.";
      }
    } catch {
      formError.textContent = "Could not reach the server. Please try again.";
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Create Event";
    }
  });

  createAnotherBtn.addEventListener("click", () => {
    form.reset();
    clearBanner();
    clearErrors();
    selectClub(null);
    successCard.hidden = true;
    form.hidden = false;
    titleInput.focus();
  });

  // ===== Initialization & auth guard =====
  async function initialize(providedUser) {
    let user = providedUser;
    try {
      const clubsPromise = clubsCache
        ? Promise.resolve(clubsCache)
        : fetch("/clubs").then((res) => (res.ok ? res.json() : [])).catch(() => []);
      const userPromise = user === undefined
        ? fetch("/api/me").then((res) => (res.ok ? res.json() : null)).catch(() => null)
        : Promise.resolve(user);

      const [loadedClubs, loadedUser] = await Promise.all([clubsPromise, userPromise]);
      clubsCache = Array.isArray(loadedClubs) ? loadedClubs : [];
      user = loadedUser;
    } catch {
      user = null;
    }

    if (!user) {
      ownedClubs = [];
      form.hidden = true;
      successCard.hidden = true;
      guardTitle.textContent = "Sign in to create an event";
      guardText.textContent = "Please sign in with your Coventry University club leader account first.";
      guard.hidden = false;
      return;
    }

    ownedClubs = getOwnedClubs(user, clubsCache);
    if (ownedClubs.length === 0) {
      form.hidden = true;
      successCard.hidden = true;
      guardTitle.textContent = "No owned clubs found";
      guardText.textContent = "Only club leaders can create events for the clubs they lead.";
      guard.hidden = false;
      return;
    }

    guard.hidden = true;
    successCard.hidden = true;
    form.hidden = false;

    const requestedClubId = Number(new URLSearchParams(window.location.search).get("club"));
    const preselected = ownedClubs.find((club) => club.id === requestedClubId);
    if (preselected) {
      selectClub(preselected);
    } else if (selectedClubId && !ownedClubs.some((club) => club.id === selectedClubId)) {
      selectClub(null);
    } else {
      renderClubPickerList();
    }
  }

  window.addEventListener("auth:change", (event) => initialize(event.detail));
  initialize();
}
