const BATCH_SIZE = 6;

/** Check whether user can manage (create/edit/delete) an announcement for its club. */
function canUserManageAnnouncement(user, announcement) {
  if (!user) return false;
  if (user.role === "administrator") return true;
  if (!announcement || announcement.club_id === null || announcement.club_id === undefined) return false;

  const clubId = Number(announcement.club_id);
  const clubs = Array.isArray(user.clubs) ? user.clubs : [];
  const membership = clubs.find((club) => Number(club.id) === clubId);
  if (membership && (membership.role === "leader" || membership.role === "assistant")) {
    return true;
  }
  return Array.isArray(user.managedClubIds) && user.managedClubIds.map(Number).includes(clubId);
}

/** Return "Edited at ..." when edited_at is meaningfully newer than created_at, else "Created at ...". */
function formatAnnouncementTimestamp(announcement) {
  if (!announcement) return "";
  const created = announcement.created_at ? new Date(announcement.created_at) : null;
  const edited = announcement.edited_at ? new Date(announcement.edited_at) : null;

  const hasCreated = created && !Number.isNaN(created.getTime());
  const hasEdited = edited && !Number.isNaN(edited.getTime());
  const isEdited = hasEdited && (!hasCreated || edited.getTime() - created.getTime() >= 2000);

  const target = isEdited ? edited : created;
  if (!target || Number.isNaN(target.getTime())) return "";

  const datePart = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" }).format(target);
  const timePart = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }).format(target);
  return `${isEdited ? "Edited" : "Created"} at ${datePart}, ${timePart}`;
}

/** Filter announcements by scope ("all" or "my-clubs"). */
function filterAnnouncementsByScope(items, scope, user) {
  if (!Array.isArray(items)) return [];
  if (scope !== "my-clubs" || !user) return items;

  const userClubIds = new Set(
    (Array.isArray(user.clubs) ? user.clubs : []).map((club) => Number(club.id))
  );
  return items.filter(
    (item) => item.club_id === null || item.club_id === undefined || userClubIds.has(Number(item.club_id))
  );
}

/** Case-insensitively filter announcements by title, club, author, or content. */
function filterAnnouncementsByQuery(items, query) {
  if (!Array.isArray(items)) return [];
  const q = String(query || "").trim().toLowerCase();
  if (!q) return items;

  return items.filter((item) => {
    const clubLabel = item.club_name || "Campus-wide";
    const haystack = `${item.title || ""}\n${clubLabel}\n${item.author_name || ""}\n${item.content || ""}`.toLowerCase();
    return haystack.includes(q);
  });
}

if (typeof module !== "undefined") {
  module.exports = {
    canUserManageAnnouncement,
    formatAnnouncementTimestamp,
    filterAnnouncementsByScope,
    filterAnnouncementsByQuery
  };
}

if (typeof document !== "undefined" && document.getElementById("announcementsFeed")) {
  const PEN_ICON = `
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M13.8 3.2a1.9 1.9 0 0 1 2.7 2.7L6.8 15.6l-3.6.9.9-3.6 9.7-9.7z"/>
      <path d="m11.9 5.1 2.7 2.7"/>
    </svg>
  `;
  const TRASH_ICON = `
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M3.5 5.5h13"/>
      <path d="M7.5 5.5V3.8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.7"/>
      <path d="M5.5 5.5 6.3 16a1.5 1.5 0 0 0 1.5 1.4h4.4a1.5 1.5 0 0 0 1.5-1.4l.8-10.5"/>
      <path d="M8.5 8.8v5.2M11.5 8.8v5.2"/>
    </svg>
  `;

  const viewportEl = document.getElementById("announcementsViewport");
  const feedEl = document.getElementById("announcementsFeed");
  const prevBtn = document.getElementById("announcementsPrev");
  const nextBtn = document.getElementById("announcementsNext");
  const countBadge = document.getElementById("announcementsCount");
  const filterGroup = document.getElementById("announcementsFilter");
  const createBtn = document.getElementById("createAnnouncementBtn");
  const viewAllBtn = document.getElementById("viewAllAnnouncementsBtn");

  const readModal = document.getElementById("readAnnouncementModal");
  const readCloseBtn = document.getElementById("readAnnouncementClose");
  const readClubWrap = document.getElementById("readAnnouncementClubWrap");
  const readTimeEl = document.getElementById("readAnnouncementTime");
  const readTitleEl = document.getElementById("readAnnouncementTitle");
  const readContentEl = document.getElementById("readAnnouncementContent");
  const readAuthorEl = document.getElementById("readAnnouncementAuthor");
  const readActionsEl = document.getElementById("readAnnouncementActions");

  const archiveModal = document.getElementById("announcementsArchiveModal");
  const archiveCloseBtn = document.getElementById("archiveAnnouncementsClose");
  const archiveCountBadge = document.getElementById("archiveAnnouncementsCount");
  const archiveSearchInput = document.getElementById("archiveAnnouncementSearch");
  const archiveListEl = document.getElementById("archiveAnnouncementsList");

  const editModal = document.getElementById("editAnnouncementModal");
  const editCloseBtn = document.getElementById("editAnnouncementClose");
  const editCancelBtn = document.getElementById("editAnnouncementCancelBtn");
  const editForm = document.getElementById("editAnnouncementForm");
  const editTitleInput = document.getElementById("editAnnouncementTitleInput");
  const editContentInput = document.getElementById("editAnnouncementContentInput");
  const editTitleError = document.getElementById("editAnnouncementTitleError");
  const editContentError = document.getElementById("editAnnouncementContentError");
  const editFormError = document.getElementById("editAnnouncementFormError");
  const editSaveBtn = document.getElementById("editAnnouncementSaveBtn");

  const deleteModal = document.getElementById("deleteAnnouncementModal");
  const deleteMessage = document.getElementById("deleteAnnouncementMessage");
  const deleteError = document.getElementById("deleteAnnouncementError");
  const deleteConfirmBtn = document.getElementById("deleteAnnouncementConfirmBtn");
  const deleteCancelBtn = document.getElementById("deleteAnnouncementCancelBtn");

  let allAnnouncements = [];
  let visibleList = [];
  let renderedCount = 0;
  let activeScope = "all";
  let currentUser = null;
  let readingTarget = null;
  let editingTarget = null;
  let deletingTarget = null;
  let readReturnFocus = null;
  let archiveReturnFocus = null;
  let modalReturnFocus = null;

  function syncBodyScrollLock() {
    const anyOpen = [editModal, deleteModal, readModal, archiveModal].some(
      (modal) => modal?.classList.contains("open")
    );
    document.body.style.overflow = anyOpen ? "hidden" : "";
  }

  function createClubTagElement(item) {
    const clubEl = item.club_name ? document.createElement("a") : document.createElement("span");
    clubEl.className = "announcement-club-tag";
    clubEl.textContent = item.club_name || "Campus-wide";
    if (item.club_name) {
      clubEl.href = `./club-details.html?club=${encodeURIComponent(item.club_name)}`;
    }
    return clubEl;
  }

  function buildActionButtons(item) {
    const actions = document.createElement("div");
    actions.className = "announcement-card-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "announcement-icon-btn";
    editBtn.title = "Edit announcement";
    editBtn.setAttribute("aria-label", `Edit ${item.title}`);
    editBtn.innerHTML = PEN_ICON;
    editBtn.addEventListener("click", () => openEditModal(item, editBtn));

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "announcement-icon-btn is-danger";
    deleteBtn.title = "Delete announcement";
    deleteBtn.setAttribute("aria-label", `Delete ${item.title}`);
    deleteBtn.innerHTML = TRASH_ICON;
    deleteBtn.addEventListener("click", () => openDeleteModal(item, deleteBtn));

    actions.append(editBtn, deleteBtn);
    return actions;
  }

  function canCreateAnyAnnouncement(user) {
    if (!user) return false;
    if (user.role === "administrator") return true;
    const clubs = Array.isArray(user.clubs) ? user.clubs : [];
    return clubs.some((club) => club.role === "leader" || club.role === "assistant") ||
      (Array.isArray(user.managedClubIds) && user.managedClubIds.length > 0);
  }

  function autoSizeTextarea(el) {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }

  editContentInput?.addEventListener("input", () => autoSizeTextarea(editContentInput));

  function updateHeaderControls() {
    createBtn.hidden = !canCreateAnyAnnouncement(currentUser);
    filterGroup.hidden = !currentUser || currentUser.role === "administrator";
    if (filterGroup.hidden && activeScope !== "all") {
      activeScope = "all";
      filterGroup.querySelectorAll(".announcements-filter-btn").forEach((btn) => {
        const isAll = btn.dataset.scope === "all";
        btn.classList.toggle("is-active", isAll);
        btn.setAttribute("aria-pressed", String(isAll));
      });
    }
  }

  function buildAnnouncementCard(item, { compact = true } = {}) {
    const card = document.createElement("article");
    card.className = "announcement-card";
    if (item.club_id === null || item.club_id === undefined) {
      card.classList.add("is-campus");
    }

    const meta = document.createElement("div");
    meta.className = "announcement-card-meta";

    const timeEl = document.createElement("span");
    timeEl.className = "announcement-time";
    timeEl.textContent = formatAnnouncementTimestamp(item);
    meta.append(createClubTagElement(item), timeEl);

    const title = document.createElement("h3");
    title.className = "announcement-title";
    title.textContent = item.title;

    const bodyWrap = document.createElement("div");
    bodyWrap.className = "announcement-body-wrap";

    const content = document.createElement("p");
    content.className = "announcement-content";
    content.textContent = item.content || "";
    bodyWrap.append(content);

    const text = item.content || "";
    const needsReadMore = compact && (text.length > 110 || text.split("\n").length > 2);
    if (needsReadMore) {
      content.classList.add("is-clamped");
      const readMoreBtn = document.createElement("button");
      readMoreBtn.type = "button";
      readMoreBtn.className = "announcement-expand-btn";
      readMoreBtn.textContent = "Read more";
      readMoreBtn.addEventListener("click", () => openReadModal(item, readMoreBtn));
      bodyWrap.append(readMoreBtn);
    }

    const footer = document.createElement("div");
    footer.className = "announcement-card-footer";

    const author = document.createElement("span");
    author.className = "announcement-author";
    author.textContent = `Posted by ${item.author_name || "Coventry Clubs"}`;
    footer.append(author);

    if (canUserManageAnnouncement(currentUser, item)) {
      footer.append(buildActionButtons(item));
    }

    card.append(meta, title, bodyWrap, footer);
    return card;
  }

  function updateCarouselButtons() {
    if (!viewportEl || !prevBtn || !nextBtn) return;
    const maxScroll = Math.max(0, viewportEl.scrollWidth - viewportEl.clientWidth);
    prevBtn.disabled = viewportEl.scrollLeft <= 2;
    nextBtn.disabled = renderedCount >= visibleList.length && (maxScroll <= 2 || viewportEl.scrollLeft >= maxScroll - 2);
  }

  function appendNextBatch() {
    if (renderedCount >= visibleList.length) return;
    const nextItems = visibleList.slice(renderedCount, renderedCount + BATCH_SIZE);
    const fragment = document.createDocumentFragment();
    nextItems.forEach((item) => fragment.append(buildAnnouncementCard(item, { compact: true })));
    feedEl.append(fragment);
    renderedCount += nextItems.length;
    updateCarouselButtons();
  }

  function scrollCarousel(direction) {
    if (!viewportEl) return;
    if (direction > 0 && renderedCount < visibleList.length) {
      const remainingRight = viewportEl.scrollWidth - (viewportEl.scrollLeft + viewportEl.clientWidth);
      if (remainingRight < viewportEl.clientWidth) {
        appendNextBatch();
      }
    }
    const firstCard = feedEl.querySelector(".announcement-card");
    const step = firstCard ? firstCard.getBoundingClientRect().width + 14 : Math.max(280, viewportEl.clientWidth * 0.75);
    viewportEl.scrollBy({ left: direction * step, behavior: "smooth" });
  }

  function renderArchiveList() {
    if (!archiveListEl) return;
    const matches = filterAnnouncementsByQuery(visibleList, archiveSearchInput?.value);
    archiveCountBadge.textContent = String(matches.length);
    archiveListEl.innerHTML = "";

    if (matches.length === 0) {
      const empty = document.createElement("p");
      empty.className = "announcements-empty";
      empty.textContent = visibleList.length === 0
        ? "No announcements available."
        : "No matching announcements.";
      archiveListEl.append(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    matches.forEach((item) => fragment.append(buildAnnouncementCard(item, { compact: false })));
    archiveListEl.append(fragment);
  }

  function populateReadModal(item) {
    readingTarget = item;
    readClubWrap.replaceChildren(createClubTagElement(item));
    readTimeEl.textContent = formatAnnouncementTimestamp(item);
    readTitleEl.textContent = item.title || "";
    readContentEl.textContent = item.content || "";
    readAuthorEl.textContent = `Posted by ${item.author_name || "Coventry Clubs"}`;
    readActionsEl.replaceChildren();
    if (canUserManageAnnouncement(currentUser, item)) {
      readActionsEl.append(...buildActionButtons(item).childNodes);
    }
  }

  function openReadModal(item, trigger) {
    if (!readModal) return;
    readReturnFocus = trigger || document.activeElement;
    populateReadModal(item);
    readModal.classList.add("open");
    readModal.setAttribute("aria-hidden", "false");
    syncBodyScrollLock();
    readCloseBtn?.focus();
  }

  function closeReadModal() {
    if (!readModal?.classList.contains("open")) return;
    readModal.classList.remove("open");
    readModal.setAttribute("aria-hidden", "true");
    readingTarget = null;
    syncBodyScrollLock();
    readReturnFocus?.focus();
  }

  function openArchiveModal(trigger) {
    if (!archiveModal) return;
    archiveReturnFocus = trigger || document.activeElement;
    if (archiveSearchInput) archiveSearchInput.value = "";
    renderArchiveList();
    archiveModal.classList.add("open");
    archiveModal.setAttribute("aria-hidden", "false");
    syncBodyScrollLock();
    archiveSearchInput?.focus();
  }

  function closeArchiveModal() {
    if (!archiveModal?.classList.contains("open")) return;
    archiveModal.classList.remove("open");
    archiveModal.setAttribute("aria-hidden", "true");
    syncBodyScrollLock();
    archiveReturnFocus?.focus();
  }

  function renderAnnouncements() {
    visibleList = filterAnnouncementsByScope(allAnnouncements, activeScope, currentUser);
    countBadge.textContent = String(visibleList.length);
    if (viewAllBtn) {
      viewAllBtn.hidden = visibleList.length <= 3;
      viewAllBtn.textContent = `View all (${visibleList.length})`;
    }

    feedEl.innerHTML = "";
    renderedCount = 0;
    if (viewportEl) viewportEl.scrollLeft = 0;

    if (visibleList.length === 0) {
      const empty = document.createElement("p");
      empty.className = "announcements-empty";
      empty.textContent = activeScope === "my-clubs"
        ? "No announcements from your clubs yet."
        : "No announcements posted yet.";
      feedEl.append(empty);
      updateCarouselButtons();
    } else {
      appendNextBatch();
      requestAnimationFrame(updateCarouselButtons);
    }

    if (archiveModal?.classList.contains("open")) {
      renderArchiveList();
    }
    if (readingTarget && readModal?.classList.contains("open")) {
      const refreshed = allAnnouncements.find((a) => a.id === readingTarget.id);
      if (refreshed) populateReadModal(refreshed);
      else closeReadModal();
    }
  }

  viewportEl?.addEventListener("scroll", () => {
    if (renderedCount < visibleList.length && viewportEl.scrollLeft + viewportEl.clientWidth >= viewportEl.scrollWidth - 140) {
      appendNextBatch();
    }
    updateCarouselButtons();
  }, { passive: true });

  prevBtn?.addEventListener("click", () => scrollCarousel(-1));
  nextBtn?.addEventListener("click", () => scrollCarousel(1));
  viewAllBtn?.addEventListener("click", () => openArchiveModal(viewAllBtn));
  window.addEventListener("resize", updateCarouselButtons);

  readCloseBtn?.addEventListener("click", closeReadModal);
  readModal?.addEventListener("click", (event) => {
    if (event.target === readModal) closeReadModal();
  });

  archiveCloseBtn?.addEventListener("click", closeArchiveModal);
  archiveModal?.addEventListener("click", (event) => {
    if (event.target === archiveModal) closeArchiveModal();
  });
  archiveSearchInput?.addEventListener("input", renderArchiveList);

  filterGroup?.addEventListener("click", (event) => {
    const btn = event.target.closest(".announcements-filter-btn");
    if (!btn) return;
    activeScope = btn.dataset.scope || "all";
    filterGroup.querySelectorAll(".announcements-filter-btn").forEach((item) => {
      const active = item === btn;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    renderAnnouncements();
  });

  // ===== Edit Modal =====
  function openEditModal(item, trigger) {
    editingTarget = item;
    modalReturnFocus = trigger || document.activeElement;
    editTitleError.textContent = "";
    editContentError.textContent = "";
    editFormError.textContent = "";
    editTitleInput.value = item.title || "";
    editContentInput.value = item.content || "";

    editModal.classList.add("open");
    editModal.setAttribute("aria-hidden", "false");
    syncBodyScrollLock();
    autoSizeTextarea(editContentInput);
    editTitleInput.focus();
  }

  function closeEditModal() {
    if (!editModal.classList.contains("open")) return;
    editModal.classList.remove("open");
    editModal.setAttribute("aria-hidden", "true");
    editingTarget = null;
    syncBodyScrollLock();
    modalReturnFocus?.focus();
  }

  editCloseBtn?.addEventListener("click", closeEditModal);
  editCancelBtn?.addEventListener("click", closeEditModal);
  editModal?.addEventListener("click", (event) => {
    if (event.target === editModal) closeEditModal();
  });

  editForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!editingTarget) return;
    editTitleError.textContent = "";
    editContentError.textContent = "";
    editFormError.textContent = "";

    const title = editTitleInput.value.trim();
    const content = editContentInput.value.trim();
    if (!title) {
      editTitleError.textContent = "Enter an announcement title.";
      editTitleInput.focus();
      return;
    }
    if (!content) {
      editContentError.textContent = "Enter the announcement message.";
      editContentInput.focus();
      return;
    }

    editSaveBtn.disabled = true;
    editSaveBtn.textContent = "Saving...";

    try {
      const res = await fetch(`/announcements/${editingTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.errors?.title) editTitleError.textContent = data.errors.title;
        if (data.errors?.content) editContentError.textContent = data.errors.content;
        if (!data.errors) editFormError.textContent = data.error || "Could not update announcement.";
        return;
      }

      const updated = data.announcement || { ...editingTarget, title, content, edited_at: new Date().toISOString() };
      allAnnouncements = allAnnouncements.map((a) => (a.id === editingTarget.id ? updated : a));
      closeEditModal();
      renderAnnouncements();
    } catch {
      editFormError.textContent = "Could not reach the server. Please try again.";
    } finally {
      editSaveBtn.disabled = false;
      editSaveBtn.textContent = "Save changes";
    }
  });

  // ===== Delete Confirmation Modal =====
  function openDeleteModal(item, trigger) {
    deletingTarget = item;
    modalReturnFocus = trigger || document.activeElement;
    deleteError.textContent = "";
    deleteMessage.textContent = `Are you sure you want to delete "${item.title}"? This action cannot be undone.`;
    deleteModal.classList.add("open");
    deleteModal.setAttribute("aria-hidden", "false");
    syncBodyScrollLock();
    deleteCancelBtn.focus();
  }

  function closeDeleteModal() {
    if (!deleteModal.classList.contains("open")) return;
    deleteModal.classList.remove("open");
    deleteModal.setAttribute("aria-hidden", "true");
    deletingTarget = null;
    syncBodyScrollLock();
    modalReturnFocus?.focus();
  }

  deleteCancelBtn?.addEventListener("click", closeDeleteModal);
  deleteModal?.addEventListener("click", (event) => {
    if (event.target === deleteModal) closeDeleteModal();
  });

  deleteConfirmBtn?.addEventListener("click", async () => {
    if (!deletingTarget) return;
    deleteError.textContent = "";
    deleteConfirmBtn.disabled = true;
    deleteConfirmBtn.textContent = "Deleting...";

    try {
      const res = await fetch(`/announcements/${deletingTarget.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        deleteError.textContent = data.error || "Could not delete announcement.";
        return;
      }
      const deletedId = deletingTarget.id;
      allAnnouncements = allAnnouncements.filter((a) => a.id !== deletedId);
      closeDeleteModal();
      renderAnnouncements();
    } catch {
      deleteError.textContent = "Could not reach the server. Please try again.";
    } finally {
      deleteConfirmBtn.disabled = false;
      deleteConfirmBtn.textContent = "Delete";
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (deleteModal?.classList.contains("open")) closeDeleteModal();
    else if (editModal?.classList.contains("open")) closeEditModal();
    else if (readModal?.classList.contains("open")) closeReadModal();
    else if (archiveModal?.classList.contains("open")) closeArchiveModal();
  });

  async function initialize(providedUser) {
    try {
      const announcementsPromise = fetch("/announcements")
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []);
      const userPromise = providedUser === undefined
        ? fetch("/api/me").then((r) => (r.ok ? r.json() : null)).catch(() => null)
        : Promise.resolve(providedUser);

      const [loadedAnnouncements, loadedUser] = await Promise.all([announcementsPromise, userPromise]);
      allAnnouncements = Array.isArray(loadedAnnouncements) ? loadedAnnouncements : [];
      currentUser = loadedUser;
      updateHeaderControls();
      renderAnnouncements();
    } catch {
      feedEl.innerHTML = '<p class="announcements-empty">Announcements are unavailable right now.</p>';
    }
  }

  window.addEventListener("auth:change", (event) => {
    currentUser = event.detail || null;
    updateHeaderControls();
    renderAnnouncements();
  });

  initialize();
}
