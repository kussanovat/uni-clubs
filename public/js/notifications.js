function parseEventNotification(message) {
  if (typeof message !== "string") return { eventId: null, text: "" };
  const match = /\s*\[event:(\d+)\]\s*$/.exec(message);
  if (!match) return { eventId: null, text: message };
  return {
    eventId: Number(match[1]),
    text: message.slice(0, match.index).trim()
  };
}

if (typeof module !== "undefined") {
  module.exports = { parseEventNotification };
}

if (typeof document !== "undefined" && document.getElementById("notificationsList")) {
  const notificationsList = document.getElementById("notificationsList");
  const notificationsStatus = document.getElementById("notificationsStatus");

  const CLUB_REQUEST_ICON = `
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M24 6l4.6 9.3 10.3 1.5-7.4 7.2 1.8 10.2L24 29.4l-9.3 4.8 1.8-10.2-7.4-7.2 10.3-1.5L24 6z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
    </svg>
  `;

  const JOIN_REQUEST_ICON = `
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="20" cy="16" r="6.5" stroke="currentColor" stroke-width="2.6"/>
      <path d="M8 38c0-6.6 5.4-11 12-11s12 4.4 12 11" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M36 17v10M31 22h10" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
    </svg>
  `;

  const EVENT_NOTIFICATION_ICON = `
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="7" y="10" width="34" height="30" rx="5" stroke="currentColor" stroke-width="2.6"/>
      <path d="M16 6v8M32 6v8M7 19h34" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M17 28l4.5 4.5L31 23" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;

  const GENERAL_ICON = `
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M24 6l14 6v11c0 9.4-6 16.7-14 19-8-2.3-14-9.6-14-19V12l14-6z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M18 24l4.2 4.2L30 20" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;

  function createCardElement({ prefix, highlight, suffix, bodyText, iconSvg, actions, href }) {
    const card = document.createElement("article");
    card.className = "notification-card";

    const tab = document.createElement("div");
    tab.className = "notification-tab";
    if (prefix) tab.append(document.createTextNode(prefix));
    if (highlight) {
      const accent = document.createElement("span");
      accent.className = "notification-highlight";
      accent.textContent = highlight;
      tab.append(accent);
    }
    if (suffix) tab.append(document.createTextNode(suffix));

    const body = document.createElement("div");
    body.className = "notification-body";

    const iconWrap = document.createElement("div");
    iconWrap.className = "notification-icon";
    iconWrap.innerHTML = iconSvg;

    const text = document.createElement("p");
    text.className = "notification-text";
    text.textContent = bodyText;

    body.append(iconWrap, text);
    if (actions) {
      body.append(actions);
    } else if (href) {
      const viewPill = document.createElement("span");
      viewPill.className = "notification-view-pill";
      viewPill.setAttribute("aria-hidden", "true");
      viewPill.innerHTML = "View event &rarr;";
      body.append(viewPill);
    }

    if (href) {
      const link = document.createElement("a");
      link.className = "notification-card-link";
      link.href = href;
      link.append(tab, body);
      card.append(link);
    } else {
      card.append(tab, body);
    }

    return card;
  }

  function buildPendingClubCard(application) {
    const actions = document.createElement("div");
    actions.className = "notification-actions";

    const acceptBtn = document.createElement("button");
    acceptBtn.type = "button";
    acceptBtn.className = "btn-accept";
    acceptBtn.textContent = "Accept";

    const declineBtn = document.createElement("button");
    declineBtn.type = "button";
    declineBtn.className = "btn-decline";
    declineBtn.textContent = "Decline";

    actions.append(acceptBtn, declineBtn);

    const vpNote = application.vice_president_name
      ? ` Vice-president: ${application.vice_president_name}.`
      : "";

    const card = createCardElement({
      prefix: "! ",
      highlight: `New club request: ${application.proposed_name}`,
      suffix: " !",
      bodyText: `${application.applicant_name} submitted a request to create ${application.proposed_name} (${application.category_name}). Purpose: ${application.purpose}${vpNote}`,
      iconSvg: CLUB_REQUEST_ICON,
      actions
    });

    async function review(action) {
      acceptBtn.disabled = true;
      declineBtn.disabled = true;
      notificationsStatus.textContent = "";

      try {
        const response = await fetch(`/api/club-applications/${application.id}/${action}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({})
        });
        const result = await response.json();

        if (!response.ok) {
          notificationsStatus.textContent = result.error || "Action failed. Please try again.";
          acceptBtn.disabled = false;
          declineBtn.disabled = false;
          return;
        }

        card.remove();
        notificationsStatus.textContent = result.message;
        if (notificationsList.children.length === 0) {
          const empty = document.createElement("p");
          empty.className = "notifications-empty";
          empty.textContent = "No notifications right now.";
          notificationsList.append(empty);
        }
      } catch {
        notificationsStatus.textContent = "Could not reach the server. Please try again.";
        acceptBtn.disabled = false;
        declineBtn.disabled = false;
      }
    }

    acceptBtn.addEventListener("click", () => review("approve"));
    declineBtn.addEventListener("click", () => review("decline"));

    return card;
  }

  function buildPendingJoinRequestCard(request) {
    const actions = document.createElement("div");
    actions.className = "notification-actions";

    const approveBtn = document.createElement("button");
    approveBtn.type = "button";
    approveBtn.className = "btn-accept";
    approveBtn.textContent = "Approve";

    const declineBtn = document.createElement("button");
    declineBtn.type = "button";
    declineBtn.className = "btn-decline";
    declineBtn.textContent = "Decline";

    actions.append(approveBtn, declineBtn);

    const card = createCardElement({
      prefix: "! ",
      highlight: `Join request: ${request.club_name}`,
      suffix: " !",
      bodyText: `${request.requester_name} wants to join ${request.club_name}!`,
      iconSvg: JOIN_REQUEST_ICON,
      actions
    });

    async function review(action) {
      approveBtn.disabled = true;
      declineBtn.disabled = true;
      notificationsStatus.textContent = "";

      try {
        const response = await fetch(`/clubs/join-requests/${request.id}/${action}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({})
        });
        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
          notificationsStatus.textContent = result.error || "Action failed. Please try again.";
          approveBtn.disabled = false;
          declineBtn.disabled = false;
          return;
        }

        card.remove();
        notificationsStatus.textContent = result.message;
        if (notificationsList.children.length === 0) {
          const empty = document.createElement("p");
          empty.className = "notifications-empty";
          empty.textContent = "No notifications right now.";
          notificationsList.append(empty);
        }
      } catch {
        notificationsStatus.textContent = "Could not reach the server. Please try again.";
        approveBtn.disabled = false;
        declineBtn.disabled = false;
      }
    }

    approveBtn.addEventListener("click", () => review("approve"));
    declineBtn.addEventListener("click", () => review("decline"));

    return card;
  }

  async function loadNotifications(providedUser) {
    notificationsStatus.textContent = "";
    notificationsList.innerHTML = "";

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
      notificationsStatus.textContent = "Please sign in to view your notifications.";
      return;
    }

    try {
      const isLeader = Array.isArray(user.managedClubIds) && user.managedClubIds.length > 0;
      const notifPromise = fetch("/api/me/notifications");
      const pendingClubAppsPromise = user.role === "administrator"
        ? fetch("/api/club-applications/pending")
        : Promise.resolve(null);
      const pendingJoinReqsPromise = isLeader
        ? fetch("/clubs/join-requests/pending")
        : Promise.resolve(null);

      const [notifRes, pendingRes, joinReqRes] = await Promise.all([
        notifPromise,
        pendingClubAppsPromise,
        pendingJoinReqsPromise
      ]);

      const notifications = notifRes.ok ? await notifRes.json() : [];
      const pendingApps = pendingRes && pendingRes.ok ? await pendingRes.json() : [];
      const pendingJoinReqs = joinReqRes && joinReqRes.ok ? await joinReqRes.json() : [];

      pendingApps.forEach((app) => {
        notificationsList.append(buildPendingClubCard(app));
      });

      pendingJoinReqs.forEach((req) => {
        notificationsList.append(buildPendingJoinRequestCard(req));
      });

      notifications
        .filter((n) => !(user.role === "administrator" && n.type === "new request" && n.title === "New club application"))
        .filter((n) => !(isLeader && n.type === "new request" && n.title === "New join request"))
        .forEach((n) => {
          const parsed = parseEventNotification(n.message);
          const eventId = n.event_id || parsed.eventId;
          const text = parsed.text;
          notificationsList.append(createCardElement({
            prefix: "! ",
            highlight: n.title,
            suffix: " !",
            bodyText: text,
            iconSvg: eventId ? EVENT_NOTIFICATION_ICON : GENERAL_ICON,
            href: eventId ? `./event-details.html?id=${encodeURIComponent(eventId)}` : null
          }));
        });

      if (notificationsList.children.length === 0) {
        const empty = document.createElement("p");
        empty.className = "notifications-empty";
        empty.textContent = "No notifications right now.";
        notificationsList.append(empty);
      }

      try {
        const readRes = await fetch("/api/me/notifications/read", { method: "POST" });
        if (readRes.ok) window.dispatchEvent(new Event("notifications:read"));
      } catch {
        // Keep displaying notifications if marking them read is temporarily unavailable.
      }
    } catch {
      notificationsStatus.textContent = "Could not load notifications.";
    }
  }

  window.addEventListener("auth:change", (event) => loadNotifications(event.detail));
  loadNotifications();
}
