const FALLBACK_EVENT_BANNER = "/images/logo/placeholder-club.png";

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

function showNotFound() {
  if (eventHero) eventHero.hidden = true;
  if (eventContent) eventContent.hidden = true;
  if (eventNotFound) eventNotFound.hidden = false;
}

async function initializeEventDetails() {
  const params = new URLSearchParams(window.location.search);
  const eventId = Number(params.get("id"));
  if (!Number.isInteger(eventId) || eventId <= 0) {
    showNotFound();
    return;
  }

  let event = null;
  try {
    const res = await fetch(`/events/${eventId}`);
    if (!res.ok) {
      showNotFound();
      return;
    }
    event = await res.json();
  } catch {
    showNotFound();
    return;
  }

  if (!event || !event.id) {
    showNotFound();
    return;
  }

  let club = null;
  if (event.club_id) {
    try {
      const clubRes = await fetch(`/clubs/${event.club_id}`);
      if (clubRes.ok) club = await clubRes.json();
    } catch {
      club = null;
    }
  }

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

  bannerEl.src = event.banner || club?.banner || FALLBACK_EVENT_BANNER;
  bannerEl.alt = `${event.title} banner`;
  bannerEl.hidden = false;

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
