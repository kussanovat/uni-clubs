const DEFAULT_CLUB_BANNER = "/images/logo/placeholder-club.png";

const ROLE_BADGE_LABELS = {
  leader: "Leader",
  assistant: "Assistant",
  member: "Member",
  admin: "Admin access"
};

const manageTabs = document.getElementById("manageTabs");
const manageStatus = document.getElementById("manageStatus");
const manageSubtitle = document.getElementById("manageSubtitle");
const manageClubGrid = document.getElementById("manageClubGrid");
const manageEmpty = document.getElementById("manageEmpty");
const manageEmptyText = document.getElementById("manageEmptyText");
const manageCreateEventBtn = document.getElementById("manageCreateEventBtn");

let activeFilter = "all";
let loadedClubs = [];

function filterManagedClubs(items, filter) {
  if (filter === "leading") {
    return items.filter((club) => club.userRole === "leader" || club.userRole === "assistant");
  }
  if (filter === "member") {
    return items.filter((club) => club.userRole === "member");
  }
  return items;
}

function buildClubCard(club, index) {
  const card = document.createElement("article");
  card.className = "club-card";
  card.style.setProperty("--i", String(index));

  const media = document.createElement("div");
  media.className = "club-card-media";
  const img = document.createElement("img");
  img.src = club.banner || DEFAULT_CLUB_BANNER;
  img.alt = `${club.name} banner`;
  img.loading = "lazy";
  media.append(img);

  const body = document.createElement("div");
  body.className = "club-card-body";

  const meta = document.createElement("div");
  meta.className = "club-card-meta";

  const category = document.createElement("p");
  category.className = "club-category";
  category.textContent = club.category_name || "Club";

  const badge = document.createElement("span");
  badge.className = "club-role-badge";
  badge.dataset.role = club.userRole || "member";
  badge.textContent = ROLE_BADGE_LABELS[club.userRole] || club.userRole || "Member";

  meta.append(category, badge);

  const title = document.createElement("h2");
  title.textContent = club.name;

  const description = document.createElement("p");
  description.className = "club-description";
  description.textContent = club.description || "Open this club to view details, activities, and upcoming events.";

  const actions = document.createElement("div");
  actions.className = "manage-card-actions";

  const viewLink = document.createElement("a");
  viewLink.className = "manage-card-link";
  viewLink.href = `./club-details.html?club=${encodeURIComponent(club.name)}`;
  viewLink.textContent = club.userRole === "leader" || club.userRole === "assistant" || club.userRole === "admin"
    ? "Open & manage"
    : "View club";

  actions.append(viewLink);
  body.append(title, meta, description, actions);
  card.append(media, body);
  return card;
}

function renderManagedClubs() {
  manageClubGrid.innerHTML = "";
  const visible = filterManagedClubs(loadedClubs, activeFilter);

  if (visible.length === 0) {
    manageEmpty.hidden = false;
    manageEmptyText.textContent = loadedClubs.length === 0
      ? "You haven't joined or created any clubs yet."
      : "No clubs match this filter.";
    return;
  }

  manageEmpty.hidden = true;
  visible.forEach((club, index) => {
    manageClubGrid.append(buildClubCard(club, index));
  });
}

function setActiveTab(tab) {
  activeFilter = tab.dataset.filter || "all";
  manageTabs.querySelectorAll(".category-tab").forEach((button) => {
    const isSelected = button === tab;
    button.classList.toggle("active", isSelected);
    button.setAttribute("aria-selected", String(isSelected));
  });
  renderManagedClubs();
}

function buildUserClubList(user, allClubs) {
  const clubById = new Map(allClubs.map((club) => [Number(club.id), club]));
  const memberships = Array.isArray(user.clubs) ? user.clubs : [];
  const membershipById = new Map(memberships.map((club) => [Number(club.id), club]));

  if (user.role === "administrator") {
    return allClubs.map((club) => {
      const membership = membershipById.get(Number(club.id));
      return {
        ...club,
        userRole: membership ? membership.role : "admin"
      };
    });
  }

  return memberships.map((membership) => {
    const fullClub = clubById.get(Number(membership.id)) || {};
    return {
      ...fullClub,
      id: membership.id,
      name: membership.name || fullClub.name,
      userRole: membership.role || "member"
    };
  });
}

async function loadManageClubs(providedUser) {
  manageStatus.textContent = "Loading your clubs...";
  manageClubGrid.innerHTML = "";
  manageEmpty.hidden = true;
  manageTabs.hidden = true;

  let user = providedUser;
  if (user === undefined) {
    try {
      const meRes = await fetch("/api/me");
      user = meRes.ok ? await meRes.json() : null;
    } catch {
      user = null;
    }
  }

  if (!user) {
    loadedClubs = [];
    if (manageCreateEventBtn) manageCreateEventBtn.hidden = true;
    manageStatus.textContent = "Please sign in to manage your clubs.";
    return;
  }

  const ownsClubs = Array.isArray(user.managedClubIds) && user.managedClubIds.length > 0;
  if (manageCreateEventBtn) manageCreateEventBtn.hidden = !ownsClubs;

  try {
    const clubsRes = await fetch("/clubs");
    const allClubs = clubsRes.ok ? await clubsRes.json() : [];
    loadedClubs = buildUserClubList(user, Array.isArray(allClubs) ? allClubs : []);

    manageSubtitle.textContent = user.role === "administrator"
      ? "Administrator overview of all registered university clubs."
      : "View clubs you lead, assist, or belong to.";

    manageTabs.hidden = loadedClubs.length === 0;
    manageStatus.textContent = loadedClubs.length > 0
      ? `${loadedClubs.length} ${loadedClubs.length === 1 ? "club" : "clubs"} available`
      : "";

    renderManagedClubs();
  } catch {
    manageStatus.textContent = "Could not load your clubs right now.";
  }
}

if (manageTabs) {
  manageTabs.addEventListener("click", (event) => {
    const tab = event.target.closest(".category-tab");
    if (tab) setActiveTab(tab);
  });

  manageTabs.addEventListener("keydown", (event) => {
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const tab = event.target.closest(".category-tab");
    if (!tab) return;
    event.preventDefault();
    const tabs = Array.from(manageTabs.querySelectorAll(".category-tab"));
    const index = tabs.indexOf(tab);
    let next = index;
    if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    tabs[next].focus();
    setActiveTab(tabs[next]);
  });
}

window.addEventListener("auth:change", (event) => loadManageClubs(event.detail));
loadManageClubs();

