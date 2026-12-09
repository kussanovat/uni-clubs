const FALLBACK_CLUB_BANNER = "/images/logo/placeholder-club.png";
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** Compute per-club permissions for a user without leaking roles across clubs. */
function getClubPermissions(user, clubId) {
  const id = Number(clubId);
  if (!user || !Number.isInteger(id) || id <= 0) {
    return {
      isAdmin: false,
      isLeader: false,
      isMember: false,
      canManage: false,
      canEdit: false,
      canDelete: false,
      canLeave: false
    };
  }

  const isAdmin = user.role === "administrator";
  const clubs = Array.isArray(user.clubs) ? user.clubs : [];
  const membership = clubs.find((club) => Number(club.id) === id);
  const managedIds = Array.isArray(user.managedClubIds) ? user.managedClubIds.map(Number) : [];

  const isLeader = membership?.role === "leader" || managedIds.includes(id);
  const isMember = Boolean(membership) || isLeader;
  const canManage = isAdmin || isLeader;

  return {
    isAdmin,
    isLeader,
    isMember,
    canManage,
    canEdit: canManage,
    canDelete: canManage,
    canLeave: !isAdmin && isMember
  };
}

/** Parse newline-separated activities into a trimmed array. */
function parseActivitiesInput(text) {
  if (typeof text !== "string") return [];
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

if (typeof module !== "undefined") {
  module.exports = { getClubPermissions, parseActivitiesInput };
}

if (typeof document !== "undefined" && document.getElementById("clubName")) {
  const BOOT_ICON = `
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6.5 3.5h4.5l.8 7.2 3.8 1.5c1 .4 1.6 1.3 1.6 2.3v1.2H5.5v-2.2l1-10z"/>
      <path d="M5.5 15.7h11.7M6.5 7h4.8"/>
    </svg>
  `;

  const clubNameEl = document.getElementById("clubName");
  const clubCategoryEl = document.getElementById("clubCategory");
  const clubBannerEl = document.getElementById("clubBanner");
  const clubDescriptionEl = document.getElementById("clubDescription");
  const clubActivitiesEl = document.getElementById("clubActivities");
  const leaderNameEl = document.getElementById("leaderName");
  const leaderPhotoEl = document.getElementById("leaderPhoto");
  const leaderContactEl = document.getElementById("leaderContact");
  const leaderEmailLinkEl = document.getElementById("leaderEmailLink");
  const leaderPhotoPlaceholder = document.getElementById("leaderPhotoPlaceholder");
  const joinClubButton = document.getElementById("joinClubButton");
  const joinMessage = document.getElementById("joinMessage");
  const clubNotFound = document.getElementById("clubNotFound");

  const clubActionBar = document.getElementById("clubActionBar");
  const manageMembersBtn = document.getElementById("manageMembersBtn");
  const editClubBtn = document.getElementById("editClubBtn");
  const leaveClubBtn = document.getElementById("leaveClubBtn");
  const deleteClubBtn = document.getElementById("deleteClubBtn");
  const clubActionStatus = document.getElementById("clubActionStatus");

  const editClubModal = document.getElementById("editClubModal");
  const editClubClose = document.getElementById("editClubClose");
  const editClubCancelBtn = document.getElementById("editClubCancelBtn");
  const editClubForm = document.getElementById("editClubForm");
  const editClubNameInput = document.getElementById("editClubName");
  const editClubCategorySelect = document.getElementById("editClubCategory");
  const editClubDescriptionInput = document.getElementById("editClubDescription");
  const editClubActivitiesInput = document.getElementById("editClubActivities");
  const editClubBannerInput = document.getElementById("editClubBanner");
  const editBannerPreview = document.getElementById("editBannerPreview");
  const editLeaderPhotoInput = document.getElementById("editLeaderPhoto");
  const editLeaderPhotoPreview = document.getElementById("editLeaderPhotoPreview");
  const editLeaderPhotoHint = document.getElementById("editLeaderPhotoHint");
  const editClubFormError = document.getElementById("editClubFormError");
  const editClubSaveBtn = document.getElementById("editClubSaveBtn");

  const manageMembersModal = document.getElementById("manageMembersModal");
  const manageMembersClose = document.getElementById("manageMembersClose");
  const membersCountBadge = document.getElementById("membersCountBadge");
  const membersModalStatus = document.getElementById("membersModalStatus");
  const membersTableBody = document.getElementById("membersTableBody");

  const confirmModal = document.getElementById("confirmActionModal");
  const confirmModalTitle = document.getElementById("confirmModalTitle");
  const confirmModalMessage = document.getElementById("confirmModalMessage");
  const confirmModalError = document.getElementById("confirmModalError");
  const confirmPrimaryBtn = document.getElementById("confirmPrimaryBtn");
  const confirmCancelBtn = document.getElementById("confirmCancelBtn");

  let selectedClub = null;
  let currentUser = null;
  let categoriesCache = null;
  let confirmCallback = null;
  let confirmReturnFocus = null;
  let modalReturnFocus = null;
  let bannerPreviewUrl = null;
  let leaderPreviewUrl = null;

  function setStatus(text) {
    if (clubActionStatus) clubActionStatus.textContent = text || "";
  }

  function renderClub(club) {
    selectedClub = club;
    document.title = `${club.name} | Coventry University`;
    clubNameEl.textContent = club.name;
    clubCategoryEl.textContent = club.category_name || "Club";
    clubDescriptionEl.textContent = club.description || "";

    if (clubBannerEl) {
      clubBannerEl.src = club.banner || FALLBACK_CLUB_BANNER;
      clubBannerEl.alt = `${club.name} banner`;
      clubBannerEl.hidden = false;
    }

    leaderNameEl.textContent = club.leaderName ? club.leaderName : "Leader information coming soon.";

    if (club.leaderEmail) {
      leaderEmailLinkEl.textContent = club.leaderEmail;
      leaderEmailLinkEl.href = `mailto:${club.leaderEmail}`;
      leaderContactEl.hidden = false;
    } else {
      leaderContactEl.hidden = true;
    }

    const LEADER_PLACEHOLDER = "/images/logo/placefolder-profile-logo.jpg"; 

    leaderPhotoEl.onerror = () => {
      leaderPhotoEl.onerror = null; 
      leaderPhotoEl.src = LEADER_PLACEHOLDER;
    };

    leaderPhotoEl.src = club.leaderPhoto || LEADER_PLACEHOLDER;
    leaderPhotoEl.hidden = false;
    leaderPhotoPlaceholder.hidden = true;

    clubActivitiesEl.innerHTML = "";
    const activities = Array.isArray(club.activities) ? club.activities : [];
    if (activities.length > 0) {
      activities.forEach((activity) => {
        const li = document.createElement("li");
        li.textContent = activity;
        clubActivitiesEl.appendChild(li);
      });
    } else {
      const li = document.createElement("li");
      li.textContent = "Activities coming soon.";
      clubActivitiesEl.appendChild(li);
    }
  }

  async function syncPendingJoinStatus() {
    if (!selectedClub || !currentUser) return;
    const activeClubId = selectedClub.id;
    try {
      const res = await fetch(`/clubs/${activeClubId}/join-request/me`);
      if (!res.ok || !selectedClub || selectedClub.id !== activeClubId) return;
      const data = await res.json();
      if (data?.status === "pending") {
        joinClubButton.hidden = true;
        joinMessage.textContent = "Join request pending — waiting for the club leader's approval.";
      }
    } catch {
      // Keep default Join club button visible if status lookup fails.
    }
  }

  function applyPermissions() {
    if (!selectedClub) return;
    const perms = getClubPermissions(currentUser, selectedClub.id);

    manageMembersBtn.hidden = !perms.canManage;
    editClubBtn.hidden = !perms.canEdit;
    leaveClubBtn.hidden = !perms.canLeave;
    deleteClubBtn.hidden = !perms.canDelete;
    clubActionBar.hidden = !(perms.canManage || perms.canLeave);

    if (perms.isAdmin) {
      joinClubButton.hidden = true;
      joinMessage.textContent = "";
    } else if (perms.isMember) {
      joinClubButton.hidden = true;
      joinMessage.textContent = perms.isLeader ? "You lead this club." : "You are a member of this club.";
    } else {
      joinClubButton.hidden = false;
      if (
        joinMessage.textContent === "You are a member of this club." ||
        joinMessage.textContent === "You lead this club." ||
        joinMessage.textContent.startsWith("Join request")
      ) {
        joinMessage.textContent = "";
      }
      if (currentUser) syncPendingJoinStatus();
    }
  }

  function syncBodyScroll() {
    const anyOpen =
      editClubModal.classList.contains("open") ||
      manageMembersModal.classList.contains("open") ||
      confirmModal.classList.contains("open");
    document.body.style.overflow = anyOpen ? "hidden" : "";
  }

  // ===== Confirmation Modal =====
  function openConfirmModal({
    title,
    message,
    confirmLabel = "Delete",
    cancelLabel = "Cancel",
    showPrimary = true,
    onConfirm = null,
    returnFocus = null
  }) {
    confirmModalTitle.textContent = title;
    confirmModalMessage.textContent = message;
    confirmModalError.textContent = "";
    confirmPrimaryBtn.textContent = confirmLabel;
    confirmPrimaryBtn.hidden = !showPrimary;
    confirmPrimaryBtn.disabled = false;
    confirmCancelBtn.textContent = cancelLabel;
    confirmCallback = onConfirm;
    confirmReturnFocus = returnFocus || document.activeElement;

    confirmModal.classList.add("open");
    confirmModal.setAttribute("aria-hidden", "false");
    syncBodyScroll();
    (showPrimary ? confirmCancelBtn : confirmCancelBtn).focus();
  }

  function closeConfirmModal() {
    if (!confirmModal.classList.contains("open")) return;
    confirmModal.classList.remove("open");
    confirmModal.setAttribute("aria-hidden", "true");
    confirmCallback = null;
    syncBodyScroll();
    confirmReturnFocus?.focus();
    confirmReturnFocus = null;
  }

  confirmCancelBtn.addEventListener("click", closeConfirmModal);
  confirmModal.addEventListener("click", (event) => {
    if (event.target === confirmModal) closeConfirmModal();
  });

  confirmPrimaryBtn.addEventListener("click", async () => {
    if (typeof confirmCallback !== "function") {
      closeConfirmModal();
      return;
    }
    const label = confirmPrimaryBtn.textContent;
    confirmPrimaryBtn.disabled = true;
    confirmPrimaryBtn.textContent = "Working...";
    confirmModalError.textContent = "";
    try {
      const keepOpen = await confirmCallback();
      if (!keepOpen) closeConfirmModal();
    } catch (err) {
      confirmModalError.textContent = err?.message || "Something went wrong. Please try again.";
    } finally {
      confirmPrimaryBtn.disabled = false;
      confirmPrimaryBtn.textContent = label;
    }
  });

  // ===== Edit Club Modal =====
  function clearEditErrors() {
    ["editClubNameError", "editClubCategoryError", "editClubDescriptionError", "editClubBannerError", "editLeaderPhotoError"]
      .forEach((id) => { document.getElementById(id).textContent = ""; });
    editClubFormError.textContent = "";
  }

  function revokePreviews() {
    if (bannerPreviewUrl) {
      URL.revokeObjectURL(bannerPreviewUrl);
      bannerPreviewUrl = null;
    }
    if (leaderPreviewUrl) {
      URL.revokeObjectURL(leaderPreviewUrl);
      leaderPreviewUrl = null;
    }
  }

  async function ensureCategories() {
    if (!categoriesCache) {
      const res = await fetch("/categories");
      categoriesCache = res.ok ? await res.json() : [];
    }
    editClubCategorySelect.innerHTML = "";
    categoriesCache.forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = String(cat.id);
      opt.textContent = cat.name;
      editClubCategorySelect.appendChild(opt);
    });
  }

  async function openEditModal() {
    if (!selectedClub) return;
    setStatus("");
    clearEditErrors();
    revokePreviews();
    modalReturnFocus = editClubBtn;

    editClubNameInput.value = selectedClub.name || "";
    editClubDescriptionInput.value = selectedClub.description || "";
    editClubActivitiesInput.value = Array.isArray(selectedClub.activities)
      ? selectedClub.activities.join("\n")
      : "";
    editClubBannerInput.value = "";
    editLeaderPhotoInput.value = "";

    editBannerPreview.src = selectedClub.banner || FALLBACK_CLUB_BANNER;
    editLeaderPhotoPreview.src = selectedClub.leaderPhoto || FALLBACK_CLUB_BANNER;

    const hasLeader = Boolean(selectedClub.leader_id);
    editLeaderPhotoInput.disabled = !hasLeader;
    editLeaderPhotoHint.textContent = hasLeader
      ? "Updates the current club president's profile picture."
      : "No club president is currently assigned to update.";

    editClubModal.classList.add("open");
    editClubModal.setAttribute("aria-hidden", "false");
    syncBodyScroll();
    editClubNameInput.focus();

    try {
      await ensureCategories();
      if (selectedClub.category_id) {
        editClubCategorySelect.value = String(selectedClub.category_id);
      }
    } catch {
      editClubFormError.textContent = "Could not load categories.";
    }
  }

  function closeEditModal() {
    if (!editClubModal.classList.contains("open")) return;
    editClubModal.classList.remove("open");
    editClubModal.setAttribute("aria-hidden", "true");
    revokePreviews();
    syncBodyScroll();
    modalReturnFocus?.focus();
  }

  function validateFilePreview(input, previewEl, errorElId, isBanner) {
    const errorEl = document.getElementById(errorElId);
    errorEl.textContent = "";
    const file = input.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      errorEl.textContent = "Image must be PNG, JPG or WebP.";
      input.value = "";
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      errorEl.textContent = "Image must be smaller than 2 MB.";
      input.value = "";
      return;
    }
    const url = URL.createObjectURL(file);
    if (isBanner) {
      if (bannerPreviewUrl) URL.revokeObjectURL(bannerPreviewUrl);
      bannerPreviewUrl = url;
    } else {
      if (leaderPreviewUrl) URL.revokeObjectURL(leaderPreviewUrl);
      leaderPreviewUrl = url;
    }
    previewEl.src = url;
  }

  editClubBannerInput.addEventListener("change", () =>
    validateFilePreview(editClubBannerInput, editBannerPreview, "editClubBannerError", true)
  );
  editLeaderPhotoInput.addEventListener("change", () =>
    validateFilePreview(editLeaderPhotoInput, editLeaderPhotoPreview, "editLeaderPhotoError", false)
  );

  editClubBtn.addEventListener("click", openEditModal);
  editClubClose.addEventListener("click", closeEditModal);
  editClubCancelBtn.addEventListener("click", closeEditModal);
  editClubModal.addEventListener("click", (event) => {
    if (event.target === editClubModal) closeEditModal();
  });

  editClubForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!selectedClub) return;
    clearEditErrors();

    const name = editClubNameInput.value.trim();
    const categoryId = editClubCategorySelect.value;
    const description = editClubDescriptionInput.value.trim();

    let hasError = false;
    if (!name) {
      document.getElementById("editClubNameError").textContent = "Enter a club title.";
      hasError = true;
    }
    if (!categoryId) {
      document.getElementById("editClubCategoryError").textContent = "Choose a category.";
      hasError = true;
    }
    if (!description) {
      document.getElementById("editClubDescriptionError").textContent = "Enter a description.";
      hasError = true;
    }
    if (hasError) return;

    const formData = new FormData();
    formData.append("name", name);
    formData.append("category_id", categoryId);
    formData.append("description", description);
    formData.append("activities", JSON.stringify(parseActivitiesInput(editClubActivitiesInput.value)));
    if (editClubBannerInput.files?.[0]) formData.append("banner", editClubBannerInput.files[0]);
    if (editLeaderPhotoInput.files?.[0]) formData.append("leader_photo", editLeaderPhotoInput.files[0]);

    editClubSaveBtn.disabled = true;
    editClubSaveBtn.textContent = "Saving...";

    try {
      const response = await fetch(`/clubs/${selectedClub.id}`, {
        method: "PATCH",
        body: formData
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (result.errors) {
          const map = {
            name: "editClubNameError",
            category_id: "editClubCategoryError",
            description: "editClubDescriptionError",
            banner: "editClubBannerError",
            leader_photo: "editLeaderPhotoError"
          };
          Object.entries(result.errors).forEach(([key, msg]) => {
            const el = document.getElementById(map[key]);
            if (el) el.textContent = msg;
          });
        } else {
          editClubFormError.textContent = result.error || "Could not update club.";
        }
        return;
      }

      if (result.club) {
        renderClub(result.club);
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set("club", result.club.name);
        window.history.replaceState({}, "", nextUrl);
      }
      closeEditModal();
      setStatus("Club details updated.");
    } catch {
      editClubFormError.textContent = "Could not reach the server. Please try again.";
    } finally {
      editClubSaveBtn.disabled = false;
      editClubSaveBtn.textContent = "Save changes";
    }
  });

  // ===== Manage Members Modal =====
  function formatJoinedDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(date);
  }

  function buildMemberRow(member, perms) {
    const tr = document.createElement("tr");
    const fullName = `${member.first_name || ""} ${member.last_name || ""}`.trim() || member.username || "Member";

    const memberTd = document.createElement("td");
    const memberCell = document.createElement("div");
    memberCell.className = "member-identity";

    const avatar = document.createElement("span");
    avatar.className = "member-avatar";
    if (member.profile_picture) {
      const img = document.createElement("img");
      img.src = member.profile_picture;
      img.alt = "";
      avatar.appendChild(img);
    } else {
      const parts = fullName.split(/\s+/).filter(Boolean);
      avatar.textContent = parts.length >= 2
        ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
        : fullName.slice(0, 2).toUpperCase();
    }

    const nameWrap = document.createElement("div");
    const strong = document.createElement("strong");
    strong.textContent = fullName;
    const email = document.createElement("span");
    email.textContent = member.email || "";
    nameWrap.append(strong, email);

    memberCell.append(avatar, nameWrap);
    memberTd.appendChild(memberCell);

    const roleTd = document.createElement("td");
    const roleBadge = document.createElement("span");
    roleBadge.className = "club-role-badge";
    roleBadge.dataset.role = member.role || "member";
    roleBadge.textContent = member.role === "leader" ? "President" : (member.role || "Member");
    roleTd.appendChild(roleBadge);

    const joinedTd = document.createElement("td");
    joinedTd.className = "member-joined-cell";
    joinedTd.textContent = formatJoinedDate(member.joined_at);

    const actionTd = document.createElement("td");
    actionTd.className = "members-action-col";

    const isSelf = Number(member.user_id) === Number(currentUser?.id);
    const isTargetLeader = member.role === "leader";
    const canKickRow = perms.canManage && !isSelf && (!isTargetLeader || perms.isAdmin);

    if (canKickRow) {
      const kickBtn = document.createElement("button");
      kickBtn.type = "button";
      kickBtn.className = "member-kick-btn";
      kickBtn.title = `Kick ${fullName}`;
      kickBtn.setAttribute("aria-label", `Kick ${fullName}`);
      kickBtn.innerHTML = BOOT_ICON;

      kickBtn.addEventListener("click", () => {
        openConfirmModal({
          title: `Kick ${fullName}?`,
          message: `Remove ${fullName} from ${selectedClub.name}? They will receive a notification.`,
          confirmLabel: "Kick",
          cancelLabel: "Cancel",
          returnFocus: kickBtn,
          onConfirm: async () => {
            const res = await fetch(`/clubs/${selectedClub.id}/members/${member.user_id}`, {
              method: "DELETE"
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw new Error(data.error || "Could not remove member.");
            }
            tr.remove();
            const remaining = membersTableBody.querySelectorAll("tr").length;
            membersCountBadge.textContent = String(remaining);
            membersModalStatus.textContent = `${fullName} was removed and notified.`;
            if (remaining === 0) {
              renderEmptyMembersRow();
            }
            return false;
          }
        });
      });

      actionTd.appendChild(kickBtn);
    }

    tr.append(memberTd, roleTd, joinedTd, actionTd);
    return tr;
  }

  function renderEmptyMembersRow() {
    membersTableBody.innerHTML = "";
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 4;
    td.className = "members-empty-cell";
    td.textContent = "No members in this club yet.";
    tr.appendChild(td);
    membersTableBody.appendChild(tr);
  }

  async function openMembersModal() {
    if (!selectedClub) return;
    setStatus("");
    modalReturnFocus = manageMembersBtn;
    membersModalStatus.textContent = "Loading members...";
    membersTableBody.innerHTML = "";
    membersCountBadge.textContent = "—";

    manageMembersModal.classList.add("open");
    manageMembersModal.setAttribute("aria-hidden", "false");
    syncBodyScroll();
    manageMembersClose.focus();

    try {
      const res = await fetch(`/clubs/${selectedClub.id}/members`);
      const data = await res.json().catch(() => ([]));
      if (!res.ok) {
        membersModalStatus.textContent = data.error || "Could not load members.";
        return;
      }

      const members = Array.isArray(data) ? data : [];
      membersCountBadge.textContent = String(members.length);
      membersModalStatus.textContent = "";

      if (members.length === 0) {
        renderEmptyMembersRow();
        return;
      }

      const perms = getClubPermissions(currentUser, selectedClub.id);
      members.forEach((member) => {
        membersTableBody.appendChild(buildMemberRow(member, perms));
      });
    } catch {
      membersModalStatus.textContent = "Could not reach the server.";
    }
  }

  function closeMembersModal() {
    if (!manageMembersModal.classList.contains("open")) return;
    manageMembersModal.classList.remove("open");
    manageMembersModal.setAttribute("aria-hidden", "true");
    syncBodyScroll();
    modalReturnFocus?.focus();
  }

  manageMembersBtn.addEventListener("click", openMembersModal);
  manageMembersClose.addEventListener("click", closeMembersModal);
  manageMembersModal.addEventListener("click", (event) => {
    if (event.target === manageMembersModal) closeMembersModal();
  });

  // ===== Delete Club =====
  deleteClubBtn.addEventListener("click", () => {
    if (!selectedClub) return;
    openConfirmModal({
      title: "Delete club?",
      message: `Are you sure you want to permanently delete ${selectedClub.name}? All memberships and events for this club will be removed.`,
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
      returnFocus: deleteClubBtn,
      onConfirm: async () => {
        const res = await fetch(`/clubs/${selectedClub.id}`, { method: "DELETE" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Could not delete club.");
        }
        window.location.href = "./manage-clubs.html";
        return true;
      }
    });
  });

  // ===== Leave Club =====
  leaveClubBtn.addEventListener("click", async () => {
    if (!selectedClub) return;
    const perms = getClubPermissions(currentUser, selectedClub.id);

    if (perms.isLeader) {
      try {
        const res = await fetch(`/clubs/${selectedClub.id}/members`);
        const members = res.ok ? await res.json() : [];
        if (Array.isArray(members) && members.length > 1) {
          openConfirmModal({
            title: "Cannot leave yet",
            message: "As the club president, you cannot leave while other members are still in this club. Remove all other members first or delete the club.",
            cancelLabel: "Close",
            showPrimary: false,
            returnFocus: leaveClubBtn
          });
          return;
        }
      } catch {
        // Server check on POST /leave will still enforce the rule safely.
      }

      openConfirmModal({
        title: `Leave and delete ${selectedClub.name}?`,
        message: "You are the only member left in this club. Leaving will permanently delete the club.",
        confirmLabel: "Leave & Delete",
        cancelLabel: "Cancel",
        returnFocus: leaveClubBtn,
        onConfirm: async () => {
          const res = await fetch(`/clubs/${selectedClub.id}/leave`, { method: "POST" });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(data.error || "Could not leave club.");
          }
          window.location.href = "./manage-clubs.html";
          return true;
        }
      });
      return;
    }

    openConfirmModal({
      title: `Leave ${selectedClub.name}?`,
      message: `Are you sure you want to leave ${selectedClub.name}?`,
      confirmLabel: "Leave",
      cancelLabel: "Cancel",
      returnFocus: leaveClubBtn,
      onConfirm: async () => {
        const res = await fetch(`/clubs/${selectedClub.id}/leave`, { method: "POST" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Could not leave club.");
        }
        await refreshCurrentUser();
        joinMessage.textContent = "You left this club.";
        setStatus("You left the club.");
        return false;
      }
    });
  });

  // ===== Global Escape handling =====
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (confirmModal.classList.contains("open")) {
      closeConfirmModal();
    } else if (editClubModal.classList.contains("open")) {
      closeEditModal();
    } else if (manageMembersModal.classList.contains("open")) {
      closeMembersModal();
    }
  });

  // ===== Initialization =====
  async function loadSelectedClub() {
    const params = new URLSearchParams(window.location.search);
    const clubName = params.get("club");
    const clubId = Number(params.get("id"));
    const url = Number.isInteger(clubId) && clubId > 0
      ? `/clubs/${clubId}`
      : clubName ? `/clubs/by-name/${encodeURIComponent(clubName)}` : null;
    if (!url) return null;
    try {
      const response = await fetch(url);
      if (!response.ok) return null;
      return await response.json();
    } catch (err) {
      console.error(err);
      return null;
    }
  }

  async function refreshCurrentUser() {
    try {
      const meResponse = await fetch("/api/me");
      currentUser = meResponse.ok ? await meResponse.json() : null;
    } catch {
      currentUser = null;
    }
    applyPermissions();
  }

  joinClubButton.addEventListener("click", async () => {
    if (!selectedClub) return;
    joinClubButton.disabled = true;
    joinMessage.textContent = "";
    try {
      const response = await fetch(`/clubs/${selectedClub.id}/join-request`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        joinClubButton.hidden = true;
        joinMessage.textContent = data.message || "Join request sent — waiting for the club leader's approval.";
        setStatus("");
      } else if (response.status === 401) {
        joinMessage.textContent = "Please sign in to join this club.";
      } else {
        if (response.status === 409 && /waiting for approval/i.test(data.error || "")) {
          joinClubButton.hidden = true;
        }
        joinMessage.textContent = data.error || `Request failed: ${response.status}`;
      }
    } catch (err) {
      console.error(err);
      joinMessage.textContent = "Something went wrong.";
    } finally {
      joinClubButton.disabled = false;
    }
  });

  window.addEventListener("auth:change", (event) => {
    currentUser = event.detail || null;
    applyPermissions();
  });

  async function initialize() {
    const club = await loadSelectedClub();
    if (!club) {
      clubNotFound.hidden = false;
      document.querySelectorAll(".club-heading, .club-banner-frame, .club-overview").forEach((el) => {
        el.hidden = true;
      });
      return;
    }

    renderClub(club);
    await refreshCurrentUser();
  }

  initialize();
}
