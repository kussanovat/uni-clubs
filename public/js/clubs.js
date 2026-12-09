/*-- List of available university clubs. Each club has a name, category, description, banner and list of activities.
--*/

const DEFAULT_CLUB_BANNER = '/images/logo/placeholder-club.png';
let clubs = [];

// Fill a number in the hero stats panel (no-op on pages without it).
function setHeroStat(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// Load all clubs from the server and display them.
async function loadClubs() {
  try {
    const response = await fetch('/clubs');
    if (!response.ok) throw new Error(`Failed to load clubs: ${response.status}`);
    clubs = await response.json();
    setHeroStat('heroClubs', clubs.length);
  } catch (err) {
    console.error(err);
  }
  renderClubs();
}

// Load categories from the server and add a tab button for each one.
async function loadCategories() {
  try {
    const response = await fetch('/categories');
    if (!response.ok) throw new Error(`Failed to load categories: ${response.status}`);
    const categories = await response.json();
    setHeroStat('heroCategories', categories.length);
    categories.forEach((category) => {
      const button = document.createElement('button');
      button.className = 'category-tab';
      button.type = 'button';
      button.role = 'tab';
      button.setAttribute('aria-selected', 'false');
      button.dataset.category = category.name;
      button.textContent = category.name;
      dom.categoriesContainer.append(button);
    });
    dom.categoryTabs = dom.categoriesContainer.querySelectorAll('.category-tab');
  } catch (err) {
    console.error(err);
  }
}

/* --Get references to HTML elements used by JavaScript.
   This allows the script to update the page and respond to user actions.
--*/
const dom = typeof document !== 'undefined' ? {
  categoriesContainer: document.getElementById('categories'),
  categoryTabs: document.querySelectorAll('.category-tab'),
  clearSearch: document.getElementById('clearSearch'),
  clubCount: document.getElementById('clubCount'),
  clubGrid: document.getElementById('clubGrid'),
  emptyState: document.getElementById('emptyState'),
  mainNavLinks: document.querySelectorAll('.main-nav a'),
  placeholderButtons: document.querySelectorAll('[data-placeholder]'),
  searchInput: document.getElementById('clubSearch'),
  toast: document.getElementById('toast')
} : null;

// Store the currently selected category and other interface information.
let selectedCategory = 'All Clubs';
let toastTimeout;

// Filter clubs by their selected category and the text entered in the search bar.
function filterClubs(items, category, searchTerm) {
  const query = searchTerm.trim().toLowerCase();

  return items.filter((club) => {
    const matchesCategory = category === 'All Clubs' || club.category_name === category;
    const searchableText = `${club.name} ${club.category_name} ${club.description}`.toLowerCase();

    return matchesCategory && searchableText.includes(query);
  });
}

// Display the clubs that match the current search and category.
function renderClubs() {
  const visibleClubs = filterClubs(clubs, selectedCategory, dom.searchInput.value);

  // Create a card for each club and display it on the page.
  dom.clubGrid.innerHTML = visibleClubs.map((club, index) => `
    <article class="club-card" style="--i:${index}">
      <div class="club-card-media">
        <img src="${club.banner || DEFAULT_CLUB_BANNER}" alt="${club.name} members and activities" loading="lazy">
      </div>
      <div class="club-card-body">
        <h2>${escapeHtml(club.name)}</h2>
        <p class="club-category">${escapeHtml(club.category_name)}</p>
        <p class="club-description">${escapeHtml(club.description)}</p>
        <button class="details-button" type="button" data-club="${escapeHtml(club.name)}">View Details</button>
      </div>
    </article>
  `).join('');

  dom.emptyState.hidden = visibleClubs.length !== 0;
  dom.clubCount.textContent = `${visibleClubs.length} ${visibleClubs.length === 1 ? 'club' : 'clubs'} shown`;
  dom.clearSearch.hidden = !dom.searchInput.value;
}

// Change the selected category and update the active tab.
function setActiveCategory(categoryTab) {
  selectedCategory = categoryTab.dataset.category;

  dom.categoryTabs.forEach((tab) => {
    const isActive = tab === categoryTab;

    tab.classList.toggle('active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
  });

  renderClubs();
}

// Display a temporary notification message on the page.
function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.add('show');

  // Remove the notification automatically after a short delay.
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => {
    dom.toast.classList.remove('show');
  }, 2800);
}

function handleCategoryKeydown(event, tab = event.currentTarget) {
  const navigationKeys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];

  if (!navigationKeys.includes(event.key)) {
    return;
  }

  event.preventDefault();

  const tabs = Array.from(dom.categoryTabs);
  const currentIndex = tabs.indexOf(tab);
  let nextIndex = currentIndex;

  // Move to the previous or next tab, or jump to the first or last tab.
  if (event.key === 'ArrowLeft') {
    nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
  } else if (event.key === 'ArrowRight') {
    nextIndex = (currentIndex + 1) % tabs.length;
  } else if (event.key === 'Home') {
    nextIndex = 0;
  } else if (event.key === 'End') {
    nextIndex = tabs.length - 1;
  }

  tabs[nextIndex].focus();
  setActiveCategory(tabs[nextIndex]);
}

// Clear the search field and display all clubs again.
function clearSearch() {
  dom.searchInput.value = '';
  renderClubs();
  dom.searchInput.focus();
}

// Update the active navigation link when the user selects another section.
function setActiveNavigationLink(activeLink) {
  dom.mainNavLinks.forEach((link) => {
    link.classList.toggle('active', link === activeLink);
  });
}

// Open the details page for the club whose button was clicked.
function handleClubGridClick(event) {
  const detailsButton = event.target.closest('.details-button');

  if (!detailsButton) {
    return;
  }

  const selectedClub = clubs.find((club) => club.name === detailsButton.dataset.club);

  if (selectedClub) {
    window.location.href = `club-details.html?club=${encodeURIComponent(selectedClub.name)}`;
  }
}

// Set up event listeners to handle user interactions across the website.
function initializeEventListeners() {
  // Handle category selection and keyboard navigation.
  dom.categoriesContainer.addEventListener('click', (event) => {
    const tab = event.target.closest('.category-tab');
    if (tab) setActiveCategory(tab);
  });
  dom.categoriesContainer.addEventListener('keydown', (event) => {
    const tab = event.target.closest('.category-tab');
    if (tab) handleCategoryKeydown(event, tab);
  });

  // Handle search and club selection.
  dom.clubGrid.addEventListener('click', handleClubGridClick);
  dom.searchInput.addEventListener('input', renderClubs);
  dom.clearSearch.addEventListener('click', clearSearch);

  // Display notification messages for buttons that are not fully implemented yet.
  dom.placeholderButtons.forEach((button) => {
    button.addEventListener('click', () => showToast(button.dataset.placeholder));
  });

  // Update the active navigation link when a section is selected.
  dom.mainNavLinks.forEach((link) => {
    link.addEventListener('click', () => setActiveNavigationLink(link));
  });
}

// Start the club directory by setting up events and loading the data.
function initializeClubDirectory() {
  initializeEventListeners();
  loadClubs();
  loadCategories();
}

// Export the filtering function so it can also be tested separately.
if (typeof module !== 'undefined') {
  module.exports = { filterClubs };
}

// Initialize the website only when the required HTML elements are available.
if (dom) {
  initializeClubDirectory();
}