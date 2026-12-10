const APPEARANCE_STORAGE_KEY = "coventry_appearance";
const VALID_MODES = ["light", "dark", "colorblind"];
const VISION_MODES = [
  { id: "normal", label: "Normal vision", hint: "Default" },
  { id: "deuteranopia", label: "Deuteranopia", hint: "Green-blind" },
  { id: "protanopia", label: "Protanopia", hint: "Red-blind" },
  { id: "tritanopia", label: "Tritanopia", hint: "Blue-blind" }
];
const VALID_VISIONS = VISION_MODES.map((mode) => mode.id);

function normalizeAppearanceState(raw) {
  if (!raw || typeof raw !== "object") {
    return { mode: "light", vision: "normal" };
  }
  const mode = VALID_MODES.includes(raw.mode) ? raw.mode : "light";
  const vision = VALID_VISIONS.includes(raw.vision) ? raw.vision : "normal";
  return { mode, vision };
}

function resolveDocumentAttributes(state) {
  const normalized = normalizeAppearanceState(state);
  return {
    theme: normalized.mode === "dark" ? "dark" : "light",
    vision: normalized.mode === "colorblind" ? normalized.vision : "normal"
  };
}

function getInitials(name) {
  if (typeof name !== "string") return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function loadAppearanceState() {
  if (typeof localStorage === "undefined") return { mode: "light", vision: "normal" };
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    return raw ? normalizeAppearanceState(JSON.parse(raw)) : { mode: "light", vision: "normal" };
  } catch {
    return { mode: "light", vision: "normal" };
  }
}

function saveAppearanceState(state) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(normalizeAppearanceState(state)));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

let themeSwitchTimer = null;

function applyAppearanceToDocument(state, animate = false) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const { theme, vision } = resolveDocumentAttributes(state);

  if (animate) {
    root.classList.add("is-theme-switching");
    if (typeof window !== "undefined") {
      window.clearTimeout(themeSwitchTimer);
      themeSwitchTimer = window.setTimeout(() => root.classList.remove("is-theme-switching"), 320);
    }
  }

  root.dataset.theme = theme;
  root.dataset.vision = vision;
}

if (typeof document !== "undefined") {
  applyAppearanceToDocument(loadAppearanceState(), false);
}

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

function evaluatePasswordStrength(password) {
  if (typeof password !== "string" || password.length === 0) {
    return {
      level: "none",
      label: "",
      score: 0,
      valid: false,
      checks: {
        minLength: false,
        hasLower: false,
        hasUpper: false,
        hasNumber: false,
        hasSpecial: false
      }
    };
  }

  const checks = {
    minLength: password.length >= PASSWORD_MIN_LENGTH,
    hasLower: /[a-z]/.test(password),
    hasUpper: /[A-Z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password)
  };

  const classes = [checks.hasLower, checks.hasUpper, checks.hasNumber, checks.hasSpecial].filter(Boolean).length;

  if (!checks.minLength || classes <= 1) {
    return { level: "easy", label: "Easy", score: 1, valid: false, checks };
  }

  if (
    (checks.hasLower && checks.hasUpper && checks.hasNumber && checks.hasSpecial) ||
    (password.length >= 12 && classes >= 3)
  ) {
    return { level: "reliable", label: "Reliable", score: 3, valid: true, checks };
  }

  return { level: "medium", label: "Medium", score: 2, valid: true, checks };
}

function renderPasswordStrengthMeter(containerEl, password) {
  const result = evaluatePasswordStrength(password);
  if (!containerEl || typeof document === "undefined") return result;

  if (!containerEl.dataset.initialized) {
    containerEl.dataset.initialized = "true";
    containerEl.innerHTML = `
      <div class="pw-strength-head">
        <div class="pw-strength-bars" aria-hidden="true">
          <span class="pw-strength-seg"></span>
          <span class="pw-strength-seg"></span>
          <span class="pw-strength-seg"></span>
        </div>
        <span class="pw-strength-label"></span>
      </div>
      <div class="pw-criteria">
        <span class="pw-crit" data-crit="length">8+ chars</span>
        <span class="pw-crit" data-crit="case">Upper &amp; lower</span>
        <span class="pw-crit" data-crit="number">Number</span>
        <span class="pw-crit" data-crit="special">Symbol</span>
      </div>
    `;
  }

  containerEl.dataset.level = result.level;
  const labelEl = containerEl.querySelector(".pw-strength-label");
  if (labelEl) {
    labelEl.textContent = result.label ? `Strength: ${result.label}` : "Use 8+ chars with mixed types (Medium or Reliable)";
  }

  const critMap = {
    length: result.checks.minLength,
    case: result.checks.hasLower && result.checks.hasUpper,
    number: result.checks.hasNumber,
    special: result.checks.hasSpecial
  };

  containerEl.querySelectorAll(".pw-crit").forEach((el) => {
    const met = Boolean(critMap[el.dataset.crit]);
    el.classList.toggle("is-met", met);
  });

  return result;
}

if (typeof window !== "undefined") {
  window.CoventryAuth = {
    evaluatePasswordStrength,
    renderPasswordStrengthMeter
  };
}

if (typeof module !== "undefined") {
  module.exports = {
    APPEARANCE_STORAGE_KEY,
    VALID_MODES,
    VISION_MODES,
    normalizeAppearanceState,
    resolveDocumentAttributes,
    getInitials,
    evaluatePasswordStrength
  };
}

if (typeof document !== "undefined" && typeof window !== "undefined") {
  const isInsidePagesFolder = window.location.pathname.includes("/pages/");
  const filePrefix = isInsidePagesFolder ? "../" : "";
  const COVENTRY_EMAIL_PATTERN = /^[^\s@]+@coventry\.ac\.uk$/i;
  const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,30}$/;

  const ROLE_LABELS = {
    student: "Student",
    club_leader: "Club Leader",
    administrator: "Administrator"
  };

  const PROFILE_ICON = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="5.2" r="2.7"/><path d="M2.8 13.8a5.2 5.2 0 0 1 10.4 0"/></svg>`;
  const CLUBS_ICON = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.2" y="2.2" width="4.8" height="4.8" rx="1.2"/><rect x="9" y="2.2" width="4.8" height="4.8" rx="1.2"/><rect x="2.2" y="9" width="4.8" height="4.8" rx="1.2"/><rect x="9" y="9" width="4.8" height="4.8" rx="1.2"/></svg>`;
  const EVENT_ICON = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.2" y="3" width="11.6" height="10.8" rx="1.8"/><path d="M5.2 1.8v2.4M10.8 1.8v2.4M2.2 6.2h11.6M8 8.4v3.4M6.3 10.1h3.4"/></svg>`;
  const ANNOUNCEMENT_ICON = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.8 3.2v9.6L6.8 9.8H3.4a1.2 1.2 0 0 1-1.2-1.2V7.4a1.2 1.2 0 0 1 1.2-1.2h3.4l6-3z"/><path d="M5.2 9.8 6 13.2"/></svg>`;
  const SUN_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
  const MOON_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/></svg>`;
  const SIGNOUT_ICON = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.2 2.5H3.5a1.2 1.2 0 0 0-1.2 1.2v8.6a1.2 1.2 0 0 0 1.2 1.2h2.7"/><path d="M10.5 11.2 13.7 8l-3.2-3.2"/><path d="M6.2 8h7.5"/></svg>`;

  const header = document.getElementById("siteHeader");

  // Fade sections in as they scroll into view. Content stays visible without JS or IntersectionObserver.
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.documentElement.classList.add("has-motion");
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -10% 0px" });
    document.querySelectorAll("[data-reveal]").forEach((element) => revealObserver.observe(element));
  }

  if (header) {
    header.innerHTML = `
      <header class="site-header" id="home">
        <div class="topbar">
          <a class="brand" href="${filePrefix}pages/clubs.html" aria-label="Coventry University home">
            <img class="brand-mark" src="${filePrefix}images/logo/coventry-logo.png" alt="Coventry University logo">
            <span>Coventry University</span>
          </a>
          <label class="header-search">
            <span class="search-icon" aria-hidden="true"></span>
            <span class="sr-only">Search clubs</span>
            <input id="clubSearch" type="search" placeholder="Search for a club" autocomplete="off">
            <button id="clearSearch" class="clear-search" type="button" aria-label="Clear search" hidden>&times;</button>
          </label>
          <div class="header-actions">
            <button class="notification-button" id="notificationButton" type="button" aria-label="Notifications"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg><span class="notification-badge" id="notificationBadge" aria-hidden="true" hidden></span></button>
            <div class="auth-buttons" id="authButtons">
              <button class="account-button auth-login-btn" id="loginButton" type="button">Log in</button>
              <button class="account-button auth-signup-btn" id="signupButton" type="button">Sign up</button>
            </div>
            <div class="account-menu" id="accountMenu" hidden>
              <button class="account-button" id="accountButton" type="button" aria-expanded="false"></button>
              <div class="account-dropdown" id="accountDropdown" hidden></div>
            </div>
          </div>
        </div>
        <nav class="main-nav" aria-label="Primary navigation">
          <a class="nav-link" id="clubsNavLink" href="${filePrefix}pages/clubs.html#clubs">Clubs</a>
          <a class="nav-link" href="${filePrefix}pages/clubs.html#events">Upcoming events</a>
          <a class="nav-link" href="${filePrefix}pages/clubs.html#announcements">Announcements</a>
          <a class="nav-link" href="${filePrefix}pages/clubs.html#categories">Categories</a>
          <a class="nav-link" id="createClubLink" href="${filePrefix}pages/create-club.html" hidden>Create club</a>
          <a class="nav-link support" href="${filePrefix}pages/support.html">Support</a>
        </nav>
      </header>
      <div class="modal login-modal" id="loginModal" aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="loginTitle">
        <div class="login-card">
          <button class="modal-close login-close" id="loginClose" type="button" aria-label="Close authentication dialog">&times;</button>

          <div class="auth-tabs" id="authTabs" role="tablist" aria-label="Authentication mode">
            <button class="auth-tab is-active" id="authTabLogin" type="button" role="tab" aria-selected="true" data-auth-tab="login">Log in</button>
            <button class="auth-tab" id="authTabSignup" type="button" role="tab" aria-selected="false" data-auth-tab="signup">Sign up</button>
          </div>

          <h2 id="loginTitle">Log in to Coventry Clubs</h2>
          <p class="login-subtitle" id="authSubtitle">Use your @coventry.ac.uk email and password.</p>

          <!-- Log in panel -->
          <div id="loginPanel">
            <p class="login-success" id="loginSuccess" role="status" hidden></p>
            <form id="loginForm" novalidate>
              <div class="login-field">
                <label for="loginEmail">e-mail</label>
                <input id="loginEmail" name="email" type="email" autocomplete="email" placeholder="example@coventry.ac.uk" required>
              </div>
              <div class="login-field">
                <label for="loginPassword">password</label>
                <input id="loginPassword" name="password" type="password" autocomplete="current-password" required>
              </div>
              <div class="auth-forgot-row">
                <button class="auth-link-btn" id="forgotPasswordBtn" type="button">Forgot password?</button>
              </div>
              <p class="login-error" id="loginError" role="alert"></p>
              <button class="login-submit" id="loginSubmit" type="submit">Log in</button>
            </form>
          </div>

          <!-- Sign up panel -->
          <div id="signupPanel" hidden>
            <form id="signupForm" novalidate>
              <div class="auth-name-row">
                <div class="login-field is-stacked">
                  <label for="signupFirstName">First name</label>
                  <input id="signupFirstName" name="first_name" type="text" autocomplete="given-name" placeholder= "Ruby" maxlength="100" required>
                </div>
                <div class="login-field is-stacked">
                  <label for="signupLastName">Last name</label>
                  <input id="signupLastName" name="last_name" type="text" autocomplete="family-name" placeholder="Jane" maxlength="100" required>
                </div>
              </div>
              <div class="login-field is-stacked">
                <label for="signupUsername">Nickname</label>
                <input id="signupUsername" name="username" type="text" autocomplete="username" placeholder="e.g. Ruby" maxlength="30" required>
              </div>
              <div class="login-field is-stacked">
                <label for="signupEmail">University e-mail</label>
                <input id="signupEmail" name="email" type="email" autocomplete="email" placeholder="example@coventry.ac.uk" required>
              </div>
              <div class="login-field is-stacked">
                <label for="signupPassword">Password</label>
                <input id="signupPassword" name="password" type="password" autocomplete="new-password" maxlength="128" required>
                <div class="pw-strength" id="signupStrengthMeter" data-level="none" aria-live="polite"></div>
              </div>
              <div class="login-field is-stacked">
                <label for="signupConfirmPassword">Confirm password</label>
                <input id="signupConfirmPassword" name="confirmPassword" type="password" autocomplete="new-password" maxlength="128" required>
              </div>
              <p class="login-error" id="signupError" role="alert"></p>
              <button class="login-submit" id="signupContinueBtn" type="submit">Continue</button>
            </form>

            <form id="signupVerifyForm" hidden novalidate>
              <p class="login-success" id="signupSentMessage" role="status" hidden>A verification code has been sent to your university email.</p>
              <div class="auth-code-hint" id="signupCodeHintBox" role="note" hidden>
                <span class="auth-code-hint-label">If you would sign up actually, you would receive this code on your email</span>
                <strong class="auth-code-hint-value" id="signupHintCode"></strong>
              </div>
              <p class="auth-verify-desc">Enter the 6-digit verification code for <strong id="signupVerifyEmail"></strong> to finish creating your account.</p>
              <div class="login-field is-stacked">
                <label for="signupCodeInput">Verification code</label>
                <input id="signupCodeInput" name="code" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6-digit code" required>
              </div>
              <p class="login-error" id="signupVerifyError" role="alert"></p>
              <button class="login-submit" id="signupVerifyBtn" type="submit">Verify &amp; Create account</button>
              <div class="auth-secondary-actions">
                <button class="auth-link-btn" id="signupResendBtn" type="button">Resend code</button>
                <button class="auth-link-btn" id="signupBackBtn" type="button">Back</button>
              </div>
            </form>
          </div>

          <!-- Forgot password panel -->
          <div id="forgotPanel" hidden>
            <form id="forgotForm" novalidate>
              <div class="login-field is-stacked">
                <label for="forgotEmail">University e-mail</label>
                <input id="forgotEmail" name="email" type="email" autocomplete="email" placeholder="example@coventry.ac.uk" required>
              </div>
              <p class="login-error" id="forgotError" role="alert"></p>
              <button class="login-submit" id="forgotSendBtn" type="submit">Send code to your email</button>
              <div class="auth-secondary-actions">
                <button class="auth-link-btn" id="forgotBackToLoginBtn" type="button">Back to log in</button>
              </div>
            </form>

            <form id="forgotResetForm" hidden novalidate>
              <p class="login-success" id="forgotSentMessage" role="status" hidden>A verification code has been sent to your university email.</p>
              <div class="auth-code-hint" id="forgotCodeHintBox" role="note" hidden>
                <span class="auth-code-hint-label">If you had a real email, this is a code</span>
                <strong class="auth-code-hint-value" id="forgotHintCode"></strong>
              </div>
              <p class="auth-verify-desc">Enter the 6-digit verification code for <strong id="forgotVerifyEmail"></strong> and choose a new password.</p>
              <div class="login-field is-stacked">
                <label for="forgotCodeInput">Verification code</label>
                <input id="forgotCodeInput" name="code" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6-digit code" required>
              </div>
              <div class="login-field is-stacked">
                <label for="forgotNewPassword">New password</label>
                <input id="forgotNewPassword" name="newPassword" type="password" autocomplete="new-password" maxlength="128" required>
                <div class="pw-strength" id="forgotStrengthMeter" data-level="none" aria-live="polite"></div>
              </div>
              <div class="login-field is-stacked">
                <label for="forgotConfirmPassword">Confirm new password</label>
                <input id="forgotConfirmPassword" name="confirmPassword" type="password" autocomplete="new-password" maxlength="128" required>
              </div>
              <p class="login-error" id="forgotResetError" role="alert"></p>
              <button class="login-submit" id="forgotResetBtn" type="submit">Reset password</button>
              <div class="auth-secondary-actions">
                <button class="auth-link-btn" id="forgotResendBtn" type="button">Resend code</button>
                <button class="auth-link-btn" id="forgotBackToLoginBtn2" type="button">Back to log in</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    `;

    const authButtons = document.getElementById("authButtons");
    const loginButton = document.getElementById("loginButton");
    const signupButton = document.getElementById("signupButton");
    const accountMenu = document.getElementById("accountMenu");
    const accountButton = document.getElementById("accountButton");
    const accountDropdown = document.getElementById("accountDropdown");
    const notificationButton = document.getElementById("notificationButton");
    const notificationBadge = document.getElementById("notificationBadge");
    const createClubLink = document.getElementById("createClubLink");
    const clubsNavLink = document.getElementById("clubsNavLink");
    const supportNavLink = header.querySelector(".main-nav .support");
    const currentPage = window.location.pathname.split("/").pop();
    if (currentPage === "create-club.html") createClubLink?.classList.add("active");
    else if (currentPage === "support.html" || currentPage === "contact.html") supportNavLink?.classList.add("active");
    else if (currentPage === "clubs.html" || currentPage === "club-details.html") clubsNavLink?.classList.add("active");

    const loginModal = document.getElementById("loginModal");
    const loginClose = document.getElementById("loginClose");
    const authTabs = document.getElementById("authTabs");
    const authTabLogin = document.getElementById("authTabLogin");
    const authTabSignup = document.getElementById("authTabSignup");
    const loginTitle = document.getElementById("loginTitle");
    const authSubtitle = document.getElementById("authSubtitle");

    const loginPanel = document.getElementById("loginPanel");
    const loginSuccess = document.getElementById("loginSuccess");
    const loginForm = document.getElementById("loginForm");
    const loginEmail = document.getElementById("loginEmail");
    const loginPassword = document.getElementById("loginPassword");
    const forgotPasswordBtn = document.getElementById("forgotPasswordBtn");
    const loginError = document.getElementById("loginError");
    const loginSubmit = document.getElementById("loginSubmit");

    const signupPanel = document.getElementById("signupPanel");
    const signupForm = document.getElementById("signupForm");
    const signupFirstName = document.getElementById("signupFirstName");
    const signupLastName = document.getElementById("signupLastName");
    const signupUsername = document.getElementById("signupUsername");
    const signupEmail = document.getElementById("signupEmail");
    const signupPassword = document.getElementById("signupPassword");
    const signupStrengthMeter = document.getElementById("signupStrengthMeter");
    const signupConfirmPassword = document.getElementById("signupConfirmPassword");
    const signupError = document.getElementById("signupError");
    const signupContinueBtn = document.getElementById("signupContinueBtn");

    const signupVerifyForm = document.getElementById("signupVerifyForm");
    const signupSentMessage = document.getElementById("signupSentMessage");
    const signupCodeHintBox = document.getElementById("signupCodeHintBox");
    const signupHintCode = document.getElementById("signupHintCode");
    const signupVerifyEmail = document.getElementById("signupVerifyEmail");
    const signupCodeInput = document.getElementById("signupCodeInput");
    const signupVerifyError = document.getElementById("signupVerifyError");
    const signupVerifyBtn = document.getElementById("signupVerifyBtn");
    const signupResendBtn = document.getElementById("signupResendBtn");
    const signupBackBtn = document.getElementById("signupBackBtn");

    const forgotPanel = document.getElementById("forgotPanel");
    const forgotForm = document.getElementById("forgotForm");
    const forgotEmail = document.getElementById("forgotEmail");
    const forgotError = document.getElementById("forgotError");
    const forgotSendBtn = document.getElementById("forgotSendBtn");
    const forgotBackToLoginBtn = document.getElementById("forgotBackToLoginBtn");

    const forgotResetForm = document.getElementById("forgotResetForm");
    const forgotSentMessage = document.getElementById("forgotSentMessage");
    const forgotCodeHintBox = document.getElementById("forgotCodeHintBox");
    const forgotVerifyEmail = document.getElementById("forgotVerifyEmail");
    const forgotHintCode = document.getElementById("forgotHintCode");
    const forgotCodeInput = document.getElementById("forgotCodeInput");
    const forgotNewPassword = document.getElementById("forgotNewPassword");
    const forgotStrengthMeter = document.getElementById("forgotStrengthMeter");
    const forgotConfirmPassword = document.getElementById("forgotConfirmPassword");
    const forgotResetError = document.getElementById("forgotResetError");
    const forgotResetBtn = document.getElementById("forgotResetBtn");
    const forgotResendBtn = document.getElementById("forgotResendBtn");
    const forgotBackToLoginBtn2 = document.getElementById("forgotBackToLoginBtn2");

    let currentUser = null;
    let badgeRefreshVersion = 0;
    let appearanceState = loadAppearanceState();
    let isVisionDrawerOpen = appearanceState.mode === "colorblind";
    let lastAuthTrigger = null;
    let pendingSignupPayload = null;
    let pendingForgotEmail = "";

    async function updateNotificationBadge() {
      const refreshVersion = ++badgeRefreshVersion;
      if (!currentUser) {
        notificationBadge.hidden = true;
        notificationButton.setAttribute("aria-label", "Notifications");
        return;
      }

      try {
        let response = await fetch("/api/me/notifications/unread-count");
        let result;
        if (response.ok) {
          result = await response.json();
        } else {
          response = await fetch("/api/me/notifications");
          result = response.ok ? await response.json() : [];
        }

        if (refreshVersion !== badgeRefreshVersion || !currentUser) return;

        const unreadCount = Array.isArray(result)
          ? result.filter((notification) => notification.is_read === false || Number(notification.is_read) === 0).length
          : Number(result.count);
        const hasUnread = unreadCount > 0;
        notificationBadge.hidden = !hasUnread;
        notificationButton.setAttribute("aria-label", hasUnread ? "Notifications, unread" : "Notifications");
      } catch {
        if (refreshVersion === badgeRefreshVersion) {
          notificationBadge.hidden = true;
          notificationButton.setAttribute("aria-label", "Notifications");
        }
      }
    }

    function syncAppearanceUI() {
      const themeSwitch = accountDropdown.querySelector(".theme-switch");
      const statusEl = document.getElementById("appearanceStatus");
      const visionOrb = accountDropdown.querySelector(".vision-orb");
      const visionDrawer = document.getElementById("visionDrawer");
      if (!themeSwitch || !statusEl || !visionDrawer) return;

      const activeIndex = VALID_MODES.indexOf(appearanceState.mode);
      themeSwitch.style.setProperty("--active-index", String(activeIndex >= 0 ? activeIndex : 0));

      themeSwitch.querySelectorAll(".theme-switch-btn").forEach((btn) => {
        const isSelected = btn.dataset.mode === appearanceState.mode;
        btn.setAttribute("aria-checked", String(isSelected));
        if (btn.dataset.mode === "colorblind") {
          btn.setAttribute("aria-expanded", String(isVisionDrawerOpen));
        }
      });

      if (visionOrb) {
        visionOrb.dataset.wheel = appearanceState.vision;
      }

      if (appearanceState.mode === "light") {
        statusEl.textContent = "Light";
      } else if (appearanceState.mode === "dark") {
        statusEl.textContent = "Dark";
      } else {
        const match = VISION_MODES.find((item) => item.id === appearanceState.vision);
        statusEl.textContent = match ? match.label : "Color blind";
      }

      visionDrawer.classList.toggle("is-open", isVisionDrawerOpen);
      visionDrawer.setAttribute("aria-hidden", String(!isVisionDrawerOpen));

      visionDrawer.querySelectorAll(".vision-option").forEach((optionBtn) => {
        const isSelected = appearanceState.mode === "colorblind" && optionBtn.dataset.vision === appearanceState.vision;
        optionBtn.classList.toggle("is-selected", isSelected);
        optionBtn.setAttribute("aria-pressed", String(isSelected));
      });
    }

    function updateAppearance(nextState, { openDrawer } = {}) {
      appearanceState = normalizeAppearanceState(nextState);
      if (typeof openDrawer === "boolean") {
        isVisionDrawerOpen = openDrawer;
      }
      saveAppearanceState(appearanceState);
      if (currentUser) {
        fetch("/api/me/preferences", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(appearanceState)
        }).catch(() => { });
      }
      applyAppearanceToDocument(appearanceState, true);
      syncAppearanceUI();
    }

    async function loadServerAppearance() {
      if (!currentUser) return;
      try {
        const res = await fetch("/api/me/preferences");
        if (!res.ok) return;
        const saved = await res.json();
        if (!saved.mode) return;
        appearanceState = normalizeAppearanceState(saved);
        isVisionDrawerOpen = false;
        saveAppearanceState(appearanceState);
        applyAppearanceToDocument(appearanceState, false);
        syncAppearanceUI();
      } catch { }
    }

    function bindAppearanceControls() {
      const themeSwitch = accountDropdown.querySelector(".theme-switch");
      const visionDrawer = document.getElementById("visionDrawer");
      if (!themeSwitch || !visionDrawer) return;

      themeSwitch.querySelectorAll(".theme-switch-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const mode = btn.dataset.mode;
          if (mode === "colorblind") {
            const shouldOpen = appearanceState.mode !== "colorblind" ? true : !isVisionDrawerOpen;
            updateAppearance({ ...appearanceState, mode: "colorblind" }, { openDrawer: shouldOpen });
            return;
          }
          updateAppearance({ ...appearanceState, mode }, { openDrawer: false });
        });
      });

      visionDrawer.querySelectorAll(".vision-option").forEach((optionBtn) => {
        optionBtn.addEventListener("click", () => {
          updateAppearance({ mode: "colorblind", vision: optionBtn.dataset.vision }, { openDrawer: true });
        });
      });

      syncAppearanceUI();
    }

    function renderUser(user) {
      currentUser = user || null;
      const isAdmin = currentUser?.role === "administrator";
      createClubLink.hidden = !currentUser || isAdmin;
      document.querySelectorAll("[data-hide-for-admin]").forEach((element) => {
        const requiresAuth = element.hasAttribute("data-require-auth");
        element.hidden = isAdmin || (requiresAuth && !currentUser);
      });
      updateNotificationBadge();
      if (!currentUser) {
        authButtons.hidden = false;
        accountMenu.hidden = true;
        accountButton.textContent = "";
        accountButton.setAttribute("aria-expanded", "false");
        accountDropdown.hidden = true;
        accountDropdown.innerHTML = "";
        return;
      }

      authButtons.hidden = true;
      accountMenu.hidden = false;
      accountButton.textContent = currentUser.displayName || currentUser.first_name || currentUser.name;
      const canCreateEvent = Array.isArray(currentUser.managedClubIds) && currentUser.managedClubIds.length > 0;
      const canCreateAnnouncement =
        isAdmin ||
        canCreateEvent ||
        (Array.isArray(currentUser.clubs) && currentUser.clubs.some((c) => c.role === "leader" || c.role === "assistant"));
      // Only fixed markup goes into innerHTML; database strings use textContent.
      const visionTilesMarkup = VISION_MODES.map((vision) => `
        <button class="vision-option" type="button" data-vision="${vision.id}" aria-pressed="false">
          <span class="vision-wheel" data-wheel="${vision.id}" aria-hidden="true"></span>
          <span class="vision-option-name">${vision.label}</span>
          <span class="vision-option-hint">${vision.hint}</span>
        </button>
      `).join("");

      accountDropdown.innerHTML = `
        <div class="dropdown-profile">
          <div class="dropdown-avatar" id="dropdownAvatar"></div>
          <div class="dropdown-identity">
            <strong id="dropdownPrimaryName"></strong>
            <span id="dropdownSecondaryMeta"></span>
          </div>
        </div>
        <hr class="dropdown-divider">
        <div class="dropdown-group" role="menu">
          <a class="dropdown-item" href="${filePrefix}pages/profile.html" role="menuitem">${PROFILE_ICON}<span>My profile</span></a>
          <a class="dropdown-item" href="${filePrefix}pages/manage-clubs.html" role="menuitem">${CLUBS_ICON}<span>Manage clubs</span></a>
          ${canCreateEvent ? `<a class="dropdown-item" href="${filePrefix}pages/create-event.html" role="menuitem">${EVENT_ICON}<span>Create event</span></a>` : ""}
          ${canCreateAnnouncement ? `<a class="dropdown-item" href="${filePrefix}pages/create-announcement.html" role="menuitem">${ANNOUNCEMENT_ICON}<span>Create announcement</span></a>` : ""}
        </div>
        <hr class="dropdown-divider">
        <div class="dropdown-appearance">
          <div class="appearance-header">
            <span class="appearance-label">Appearance</span>
            <span class="appearance-status" id="appearanceStatus">Light</span>
          </div>
          <div class="theme-switch" role="radiogroup" aria-label="Appearance mode">
            <span class="theme-switch-thumb" aria-hidden="true"></span>
            <button class="theme-switch-btn" type="button" role="radio" data-mode="light" aria-checked="true" aria-label="Light mode" title="Light mode">${SUN_ICON}</button>
            <button class="theme-switch-btn" type="button" role="radio" data-mode="dark" aria-checked="false" aria-label="Dark mode" title="Dark mode">${MOON_ICON}</button>
            <button class="theme-switch-btn" type="button" role="radio" data-mode="colorblind" aria-checked="false" aria-expanded="false" aria-controls="visionDrawer" aria-label="Color blind mode" title="Color blind mode"><span class="vision-orb" data-wheel="normal" aria-hidden="true"></span></button>
          </div>
          <div class="vision-drawer" id="visionDrawer" aria-hidden="true">
            <div class="vision-drawer-inner">
              <div class="vision-grid" role="group" aria-label="Color vision modes">
                ${visionTilesMarkup}
              </div>
            </div>
          </div>
        </div>
        <hr class="dropdown-divider">
        <button class="dropdown-item dropdown-signout" id="logoutButton" type="button">${SIGNOUT_ICON}<span>Sign out</span></button>
      `;

      const primaryName = currentUser.username || currentUser.name;
      const roleLabel = ROLE_LABELS[currentUser.role] || currentUser.role || "";
      const secondaryText = currentUser.username && currentUser.name
        ? `${currentUser.name} · ${roleLabel}`
        : roleLabel;

      document.getElementById("dropdownPrimaryName").textContent = primaryName;
      document.getElementById("dropdownSecondaryMeta").textContent = secondaryText;

      const avatarEl = document.getElementById("dropdownAvatar");
      if (currentUser.profile_picture) {
        const avatarImg = document.createElement("img");
        avatarImg.src = currentUser.profile_picture;
        avatarImg.alt = "";
        avatarEl.append(avatarImg);
      } else {
        avatarEl.textContent = getInitials(currentUser.name || currentUser.username);
      }

      bindAppearanceControls();
      document.getElementById("logoutButton")?.addEventListener("click", handleLogout);
    }

    function setAuthView(view) {
      loginError.textContent = "";
      signupError.textContent = "";
      signupVerifyError.textContent = "";
      forgotError.textContent = "";
      forgotResetError.textContent = "";

      const showTabs = view === "login" || view === "signup";
      authTabs.hidden = !showTabs;
      authTabLogin.classList.toggle("is-active", view === "login");
      authTabLogin.setAttribute("aria-selected", String(view === "login"));
      authTabSignup.classList.toggle("is-active", view === "signup");
      authTabSignup.setAttribute("aria-selected", String(view === "signup"));

      loginPanel.hidden = view !== "login";
      signupPanel.hidden = view !== "signup";
      forgotPanel.hidden = view !== "forgot";

      if (view === "login") {
        loginTitle.textContent = "Log in to Coventry Clubs";
        authSubtitle.textContent = "Use your @coventry.ac.uk university email and password.";
      } else if (view === "signup") {
        loginTitle.textContent = "Create your account";
        authSubtitle.textContent = "Register with your @coventry.ac.uk university email.";
      } else {
        loginTitle.textContent = "Reset your password";
        authSubtitle.textContent = "Enter your @coventry.ac.uk email and we will send a code to your email.";
      }
    }

    function applyCodeHintUI(hintBoxEl, hintCodeEl, sentMessageEl, demoCode) {
      const hasDemoCode = typeof demoCode === "string" && demoCode.trim().length > 0;
      if (hasDemoCode) {
        hintCodeEl.textContent = demoCode.trim();
        hintBoxEl.hidden = false;
        hintBoxEl.style.display = "";
        if (sentMessageEl) sentMessageEl.hidden = true;
      } else {
        hintCodeEl.textContent = "";
        hintBoxEl.hidden = true;
        hintBoxEl.style.display = "none";
        if (sentMessageEl) {
          sentMessageEl.textContent = "A verification code has been sent to your university email.";
          sentMessageEl.hidden = false;
        }
      }
    }

    function resetSignupSteps() {
      pendingSignupPayload = null;
      signupForm.hidden = false;
      signupVerifyForm.hidden = true;
      signupVerifyError.textContent = "";
      signupCodeInput.value = "";
      signupHintCode.textContent = "";
      signupCodeHintBox.hidden = true;
      signupCodeHintBox.style.display = "none";
      signupSentMessage.hidden = true;
    }

    function resetForgotSteps() {
      pendingForgotEmail = "";
      forgotForm.hidden = false;
      forgotResetForm.hidden = true;
      forgotError.textContent = "";
      forgotResetError.textContent = "";
      forgotCodeInput.value = "";
      forgotNewPassword.value = "";
      forgotConfirmPassword.value = "";
      forgotHintCode.textContent = "";
      forgotCodeHintBox.hidden = true;
      forgotCodeHintBox.style.display = "none";
      forgotSentMessage.hidden = true;
      renderPasswordStrengthMeter(forgotStrengthMeter, "");
    }

    function openAuthModal(view = "login", triggerEl = null) {
      lastAuthTrigger = triggerEl || document.activeElement;
      loginSuccess.hidden = true;
      loginSuccess.textContent = "";
      resetSignupSteps();
      resetForgotSteps();
      renderPasswordStrengthMeter(signupStrengthMeter, signupPassword.value);
      setAuthView(view);
      loginModal.classList.add("open");
      loginModal.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
      if (view === "signup") {
        signupFirstName.focus();
      } else if (view === "forgot") {
        forgotEmail.focus();
      } else {
        loginEmail.focus();
      }
    }

    function closeLoginModal() {
      if (!loginModal.classList.contains("open")) return;
      loginModal.classList.remove("open");
      loginModal.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
      if (lastAuthTrigger && typeof lastAuthTrigger.focus === "function" && document.contains(lastAuthTrigger)) {
        lastAuthTrigger.focus();
      }
    }

    async function handleLogout() {
      try {
        await fetch("/api/auth/logout", { method: "POST" });
      } catch {
        // Clear local session state even if network request fails.
      }
      window.location.href = `${filePrefix}pages/clubs.html`;
    }

    loginButton?.addEventListener("click", () => openAuthModal("login", loginButton));
    signupButton?.addEventListener("click", () => openAuthModal("signup", signupButton));

    authTabLogin?.addEventListener("click", () => {
      loginSuccess.hidden = true;
      setAuthView("login");
      loginEmail.focus();
    });

    authTabSignup?.addEventListener("click", () => {
      loginSuccess.hidden = true;
      setAuthView("signup");
      renderPasswordStrengthMeter(signupStrengthMeter, signupPassword.value);
      if (signupVerifyForm.hidden) signupFirstName.focus();
      else signupCodeInput.focus();
    });

    forgotPasswordBtn?.addEventListener("click", () => {
      loginSuccess.hidden = true;
      resetForgotSteps();
      if (loginEmail.value.trim()) {
        forgotEmail.value = loginEmail.value.trim();
      }
      setAuthView("forgot");
      forgotEmail.focus();
    });

    forgotBackToLoginBtn?.addEventListener("click", () => {
      setAuthView("login");
      loginEmail.focus();
    });

    forgotBackToLoginBtn2?.addEventListener("click", () => {
      setAuthView("login");
      loginEmail.focus();
    });

    accountButton?.addEventListener("click", () => {
      if (!currentUser) {
        openAuthModal("login", loginButton);
        return;
      }
      const isOpen = !accountDropdown.hidden;
      accountDropdown.hidden = isOpen;
      accountButton.setAttribute("aria-expanded", String(!isOpen));
    });

    document.addEventListener("click", (event) => {
      if (currentUser && !accountDropdown.hidden && !accountMenu.contains(event.target)) {
        accountDropdown.hidden = true;
        accountButton.setAttribute("aria-expanded", "false");
      }
    });

    loginClose?.addEventListener("click", closeLoginModal);

    loginModal?.addEventListener("click", (event) => {
      if (event.target === loginModal) closeLoginModal();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (loginModal.classList.contains("open")) {
        closeLoginModal();
      } else if (currentUser && !accountDropdown.hidden) {
        accountDropdown.hidden = true;
        accountButton.setAttribute("aria-expanded", "false");
        accountButton.focus();
      }
    });

    loginForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      loginError.textContent = "";
      loginSuccess.hidden = true;

      const email = loginEmail.value.trim();
      const password = loginPassword.value;

      if (!COVENTRY_EMAIL_PATTERN.test(email)) {
        loginError.textContent = "Please use your @coventry.ac.uk university email.";
        loginEmail.focus();
        return;
      }
      if (!password) {
        loginError.textContent = "Please enter your password.";
        loginPassword.focus();
        return;
      }

      loginSubmit.disabled = true;
      loginSubmit.textContent = "Logging in...";

      try {
        const response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password })
        });
        const data = await response.json();

        if (!response.ok) {
          loginError.textContent = data.error || "Log in failed. Please try again.";
          return;
        }

        renderUser(data);
        loadServerAppearance();
        loginForm.reset();
        closeLoginModal();
        window.dispatchEvent(new CustomEvent("auth:change", { detail: data }));
      } catch {
        loginError.textContent = "Could not reach the server. Please try again.";
      } finally {
        loginSubmit.disabled = false;
        loginSubmit.textContent = "Log in";
      }
    });

    signupPassword?.addEventListener("input", () => {
      renderPasswordStrengthMeter(signupStrengthMeter, signupPassword.value);
    });

    async function requestSignupCode(payload) {
      const response = await fetch("/api/auth/register/request-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not start registration. Please try again.");
      }
      return data;
    }

    signupForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      signupError.textContent = "";

      const first_name = signupFirstName.value.trim();
      const last_name = signupLastName.value.trim();
      const username = signupUsername.value.trim();
      const email = signupEmail.value.trim();
      const password = signupPassword.value;
      const confirmPassword = signupConfirmPassword.value;

      if (!first_name) {
        signupError.textContent = "Please enter your first name.";
        signupFirstName.focus();
        return;
      }
      if (!last_name) {
        signupError.textContent = "Please enter your last name.";
        signupLastName.focus();
        return;
      }
      if (!USERNAME_PATTERN.test(username)) {
        signupError.textContent = "Nickname must be 3-30 characters and use only letters, numbers, dots, underscores, or hyphens.";
        signupUsername.focus();
        return;
      }
      if (!COVENTRY_EMAIL_PATTERN.test(email)) {
        signupError.textContent = "Please use your @coventry.ac.uk university email.";
        signupEmail.focus();
        return;
      }

      const strength = evaluatePasswordStrength(password);
      if (!strength.valid) {
        signupError.textContent = "Password is too easy. Use at least 8 characters with a mix of letters, numbers, or symbols (Medium or Reliable).";
        signupPassword.focus();
        return;
      }
      if (password !== confirmPassword) {
        signupError.textContent = "Passwords do not match.";
        signupConfirmPassword.focus();
        return;
      }

      signupContinueBtn.disabled = true;
      signupContinueBtn.textContent = "Preparing code...";

      try {
        const payload = { first_name, last_name, username, email, password };
        const data = await requestSignupCode(payload);
        pendingSignupPayload = payload;
        applyCodeHintUI(signupCodeHintBox, signupHintCode, signupSentMessage, data.demoCode);
        signupVerifyEmail.textContent = data.email || email;
        signupVerifyError.textContent = "";
        signupCodeInput.value = "";
        signupForm.hidden = true;
        signupVerifyForm.hidden = false;
        signupCodeInput.focus();
      } catch (err) {
        signupError.textContent = err.message || "Could not reach the server. Please try again.";
      } finally {
        signupContinueBtn.disabled = false;
        signupContinueBtn.textContent = "Continue";
      }
    });

    signupBackBtn?.addEventListener("click", () => {
      signupVerifyError.textContent = "";
      signupVerifyForm.hidden = true;
      signupForm.hidden = false;
      signupEmail.focus();
    });

    signupResendBtn?.addEventListener("click", async () => {
      if (!pendingSignupPayload) return;
      signupVerifyError.textContent = "";
      signupResendBtn.disabled = true;
      try {
        const data = await requestSignupCode(pendingSignupPayload);
        applyCodeHintUI(signupCodeHintBox, signupHintCode, signupSentMessage, data.demoCode);
        signupCodeInput.value = "";
        signupCodeInput.focus();
      } catch (err) {
        signupVerifyError.textContent = err.message || "Could not resend code.";
      } finally {
        signupResendBtn.disabled = false;
      }
    });

    signupVerifyForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      signupVerifyError.textContent = "";

      if (!pendingSignupPayload) {
        resetSignupSteps();
        return;
      }

      const code = signupCodeInput.value.trim();
      if (!code) {
        signupVerifyError.textContent = "Please enter the verification code.";
        signupCodeInput.focus();
        return;
      }

      signupVerifyBtn.disabled = true;
      signupVerifyBtn.textContent = "Verifying...";

      try {
        const response = await fetch("/api/auth/register/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: pendingSignupPayload.email, code })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          signupVerifyError.textContent = data.error || "Verification failed. Please try again.";
          return;
        }

        renderUser(data);
        signupForm.reset();
        resetSignupSteps();
        renderPasswordStrengthMeter(signupStrengthMeter, "");
        closeLoginModal();
        window.dispatchEvent(new CustomEvent("auth:change", { detail: data }));
      } catch {
        signupVerifyError.textContent = "Could not reach the server. Please try again.";
      } finally {
        signupVerifyBtn.disabled = false;
        signupVerifyBtn.textContent = "Verify & Create account";
      }
    });

    forgotNewPassword?.addEventListener("input", () => {
      renderPasswordStrengthMeter(forgotStrengthMeter, forgotNewPassword.value);
    });

    async function requestForgotCode(email) {
      const response = await fetch("/api/auth/forgot-password/request-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Could not send code. Please try again.");
      }
      return data;
    }

    forgotForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      forgotError.textContent = "";

      const email = forgotEmail.value.trim();
      if (!COVENTRY_EMAIL_PATTERN.test(email)) {
        forgotError.textContent = "Please use your @coventry.ac.uk university email.";
        forgotEmail.focus();
        return;
      }

      forgotSendBtn.disabled = true;
      forgotSendBtn.textContent = "Sending code...";

      try {
        const data = await requestForgotCode(email);
        pendingForgotEmail = data.email || email;
        forgotVerifyEmail.textContent = data.email || email;
        applyCodeHintUI(forgotCodeHintBox, forgotHintCode, forgotSentMessage, data.demoCode);
        forgotResetError.textContent = "";
        forgotCodeInput.value = "";
        forgotForm.hidden = true;
        forgotResetForm.hidden = false;
        forgotCodeInput.focus();
      } catch (err) {
        forgotError.textContent = err.message || "Could not reach the server. Please try again.";
      } finally {
        forgotSendBtn.disabled = false;
        forgotSendBtn.textContent = "Send code to your email";
      }
    });

    forgotResendBtn?.addEventListener("click", async () => {
      if (!pendingForgotEmail) return;
      forgotResetError.textContent = "";
      forgotResendBtn.disabled = true;
      try {
        const data = await requestForgotCode(pendingForgotEmail);
        applyCodeHintUI(forgotCodeHintBox, forgotHintCode, forgotSentMessage, data.demoCode);
        forgotCodeInput.value = "";
        forgotCodeInput.focus();
      } catch (err) {
        forgotResetError.textContent = err.message || "Could not resend code.";
      } finally {
        forgotResendBtn.disabled = false;
      }
    });

    forgotResetForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      forgotResetError.textContent = "";

      const code = forgotCodeInput.value.trim();
      const newPassword = forgotNewPassword.value;
      const confirmPassword = forgotConfirmPassword.value;

      if (!code) {
        forgotResetError.textContent = "Please enter the verification code.";
        forgotCodeInput.focus();
        return;
      }
      const strength = evaluatePasswordStrength(newPassword);
      if (!strength.valid) {
        forgotResetError.textContent = "Password is too easy. Use at least 8 characters with a mix of letters, numbers, or symbols (Medium or Reliable).";
        forgotNewPassword.focus();
        return;
      }
      if (newPassword !== confirmPassword) {
        forgotResetError.textContent = "Passwords do not match.";
        forgotConfirmPassword.focus();
        return;
      }

      forgotResetBtn.disabled = true;
      forgotResetBtn.textContent = "Resetting...";

      try {
        const response = await fetch("/api/auth/forgot-password/reset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: pendingForgotEmail, code, newPassword })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          forgotResetError.textContent = data.error || "Could not reset password. Please try again.";
          return;
        }

        const resetEmail = pendingForgotEmail;
        resetForgotSteps();
        setAuthView("login");
        loginEmail.value = resetEmail;
        loginPassword.value = "";
        loginSuccess.textContent = "Password reset successfully. Log in with your new password.";
        loginSuccess.hidden = false;
        loginPassword.focus();
      } catch {
        forgotResetError.textContent = "Could not reach the server. Please try again.";
      } finally {
        forgotResetBtn.disabled = false;
        forgotResetBtn.textContent = "Reset password";
      }
    });

    notificationButton?.addEventListener("click", () => {
      window.location.href = `${filePrefix}pages/notifications.html`;
    });

    window.addEventListener("notifications:read", () => {
      badgeRefreshVersion += 1;
      notificationBadge.hidden = true;
      notificationButton.setAttribute("aria-label", "Notifications");
    });

    window.addEventListener("profile:updated", (event) => {
      if (event.detail) renderUser(event.detail);
    });

    window.setInterval(updateNotificationBadge, 30000);

    // Sticky header gets a shadow once the page scrolls.
    const siteHeader = header.querySelector(".site-header");
    const updateHeaderShadow = () => siteHeader.classList.toggle("is-scrolled", window.scrollY > 8);
    window.addEventListener("scroll", updateHeaderShadow, { passive: true });
    updateHeaderShadow();

    fetch("/api/me")
      .then((response) => (response.ok ? response.json() : null))
      .then((user) => { renderUser(user); loadServerAppearance(); })
      .catch(() => renderUser(null));
  }
}
