// Upcoming events carousel: loads /events, keeps future ones, and displays news-style cards.
const TICKER_REFRESH_MS = 60000;
const FALLBACK_EVENT_IMAGE = '/images/logo/placeholder-club.png';

// Future events only, soonest first.
function upcomingEvents(events, now = Date.now()) {
  return events
    .filter((event) => {
      if (!event?.event_date) return false;
      const t = new Date(event.event_date).getTime();
      return !Number.isNaN(t) && t >= now;
    })
    .sort((a, b) => new Date(a.event_date) - new Date(b.event_date));
}

if (typeof module !== 'undefined') {
  module.exports = { upcomingEvents };
}

if (typeof document !== 'undefined' && document.getElementById('eventsList')) {
  const viewport = document.getElementById('eventsViewport');
  const list = document.getElementById('eventsList');
  const prevBtn = document.getElementById('eventsPrev');
  const nextBtn = document.getElementById('eventsNext');
  const timeFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'short' });

  let clubsById = new Map();
  let upcoming = [];
  let lastSignature = null;

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function updateCarouselButtons() {
    if (!viewport || !prevBtn || !nextBtn) return;
    const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    prevBtn.disabled = viewport.scrollLeft <= 2;
    nextBtn.disabled = maxScroll <= 2 || viewport.scrollLeft >= maxScroll - 2;
  }

  function scrollCarousel(direction) {
    if (!viewport) return;
    const firstCard = list.querySelector('.event-news-item');
    const step = firstCard ? firstCard.getBoundingClientRect().width + 16 : Math.max(280, viewport.clientWidth * 0.75);
    viewport.scrollBy({ left: direction * step, behavior: 'smooth' });
  }

  // Database strings only ever go through textContent.
  function buildNewsCard(event) {
    const date = new Date(event.event_date);
    const club = clubsById.get(Number(event.club_id));
    const clubName = club?.name || 'Campus event';

    const link = element('a', 'event-news-card');
    link.href = `./event-details.html?id=${encodeURIComponent(event.id)}`;

    const media = element('div', 'event-news-media');
    const img = document.createElement('img');
    img.onerror = () => {
      if (img.dataset.fallbackApplied === '2') return;
      if (img.dataset.fallbackApplied !== '1' && club?.banner && !img.src.endsWith(club.banner)) {
        img.dataset.fallbackApplied = '1';
        img.src = club.banner;
      } else {
        img.dataset.fallbackApplied = '2';
        img.src = FALLBACK_EVENT_IMAGE;
      }
    };
    img.src = event.banner || club?.banner || FALLBACK_EVENT_IMAGE;
    img.alt = `${event.title || 'Event'} banner`;
    img.loading = 'lazy';

    const dateBadge = element('span', 'event-news-date-pill');
    dateBadge.append(
      element('b', '', String(date.getDate())),
      element('small', '', monthFormat.format(date))
    );
    media.append(img, dateBadge);

    const body = element('div', 'event-news-body');

    const kicker = element('div', 'event-news-kicker');
    kicker.append(
      element('span', 'event-news-club', clubName),
      element('span', 'event-news-time', timeFormat.format(date))
    );

    const title = element('h3', 'event-news-title', event.title);
    const excerpt = element('p', 'event-news-excerpt', event.description || 'Open this event to view full details and register.');

    const footer = element('div', 'event-news-footer');
    const location = element('span', 'event-news-location');
    location.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 14s4.5-4 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 10 8 14 8 14z"/><circle cx="8" cy="6.5" r="1.5"/></svg>`;
    location.append(element('span', '', event.location || 'Campus'));

    const cta = element('span', 'event-news-cta', 'Read more');
    footer.append(location, cta);

    body.append(kicker, title, excerpt, footer);
    link.append(media, body);

    const item = element('li', 'event-news-item');
    item.append(link);
    return item;
  }

  function render() {
    if (!upcoming.length) {
      list.replaceChildren(element('li', 'events-news-empty', 'No upcoming events scheduled yet.'));
      updateCarouselButtons();
      return;
    }

    list.replaceChildren(...upcoming.map(buildNewsCard));
    updateCarouselButtons();
  }

  async function loadEvents() {
    try {
      if (clubsById.size === 0) {
        const clubsResponse = await fetch('/clubs');
        if (clubsResponse.ok) {
          const clubs = await clubsResponse.json();
          clubsById = new Map(clubs.map((club) => [Number(club.id), club]));
        }
      }

      const response = await fetch('/events?upcoming=1');
      if (!response.ok) throw new Error(`Failed to load events: ${response.status}`);
      upcoming = upcomingEvents(await response.json());

      const heroEvents = document.getElementById('heroEvents');
      if (heroEvents) heroEvents.textContent = upcoming.length;

      // Re-render only on change so scroll position is preserved during refreshes.
      const signature = JSON.stringify(upcoming.map((event) => [
        event.id,
        event.event_date,
        event.title,
        event.description,
        event.location,
        event.banner,
        event.is_registration_open
      ]));
      if (signature !== lastSignature) {
        lastSignature = signature;
        render();
      } else {
        updateCarouselButtons();
      }
    } catch (err) {
      console.error(err);
      if (lastSignature === null) {
        list.replaceChildren(element('li', 'events-news-empty', 'Events are unavailable right now.'));
        updateCarouselButtons();
      }
    }
  }

  prevBtn?.addEventListener('click', () => scrollCarousel(-1));
  nextBtn?.addEventListener('click', () => scrollCarousel(1));
  viewport?.addEventListener('scroll', updateCarouselButtons, { passive: true });
  window.addEventListener('resize', updateCarouselButtons);

  loadEvents();
  setInterval(loadEvents, TICKER_REFRESH_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) loadEvents();
  });
}
