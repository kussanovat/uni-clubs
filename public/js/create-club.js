const form = document.getElementById("clubForm");
const applyButton = document.getElementById("applyButton");
const categorySelect = document.getElementById("category");
const presidentName = document.getElementById("presidentName");
const formError = document.getElementById("formError");
const successMessage = document.getElementById("successMessage");

const fieldNames = ["clubName", "category", "logo", "vpEmail", "purpose", "activities", "consent"];
const maxLogoBytes = 2 * 1024 * 1024;
const allowedLogoTypes = ["image/png", "image/jpeg", "image/webp"];

function applyUser(user) {
  if (user?.role === "administrator") {
    form.hidden = true;
    formError.textContent = "Only students can apply to create a club.";
    presidentName.textContent = "Administrators review club applications.";
    return;
  }

  form.hidden = false;
  formError.textContent = "";
  presidentName.textContent = user ? user.name : "Please log in to apply.";
  applyButton.disabled = !user;
}

// Show the logged-in user as the president.
fetch("/api/me")
  .then((response) => response.ok ? response.json() : null)
  .then((user) => applyUser(user))
  .catch(() => {
    presidentName.textContent = "Could not load your name.";
  });

window.addEventListener("auth:change", (event) => applyUser(event.detail));

// Fill the category dropdown from the server.
fetch("/categories")
  .then((response) => response.json())
  .then((categories) => {
    categorySelect.innerHTML = '<option value="">Choose a category</option>';
    categories.forEach((category) => {
      const option = document.createElement("option");
      option.value = category.id;
      option.textContent = category.name;
      categorySelect.append(option);
    });
  })
  .catch(() => {
    categorySelect.innerHTML = '<option value="">Could not load categories</option>';
  });

function showError(field, message) {
  document.getElementById(field + "Error").textContent = message;
  const input = document.getElementById(field);
  if (input) input.setAttribute("aria-invalid", message ? "true" : "false");
}

function clearErrors() {
  fieldNames.forEach((field) => showError(field, ""));
  formError.textContent = "";
}

// Quick checks in the browser. The server checks everything again.
function checkForm() {
  const errors = {};
  const logo = form.logo.files[0];

  if (!form.clubName.value.trim()) errors.clubName = "Enter a club name.";
  if (!form.category.value) errors.category = "Choose a category.";
  if (logo && !allowedLogoTypes.includes(logo.type)) errors.logo = "The logo must be a PNG, JPG or WebP image.";
  else if (logo && logo.size > maxLogoBytes) errors.logo = "The logo must be smaller than 2 MB.";
  if (form.vpEmail.value.trim() && !form.vpEmail.validity.valid) errors.vpEmail = "Enter a valid email address.";
  if (!form.purpose.value.trim()) errors.purpose = "Describe the purpose of the club.";
  if (!form.activities.value.trim()) errors.activities = "Add at least one activity (one per line).";
  if (!form.consent.checked) errors.consent = "You must tick this box to apply.";

  return errors;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearErrors();

  const errors = checkForm();
  if (Object.keys(errors).length > 0) {
    Object.keys(errors).forEach((field) => showError(field, errors[field]));
    document.querySelector('[aria-invalid="true"]')?.focus();
    return;
  }

  // Disable the button so nobody can submit twice.
  applyButton.disabled = true;
  applyButton.textContent = "Sending...";

  try {
    const response = await fetch("/api/club-applications", {
      method: "POST",
      body: new FormData(form)
    });
    const result = await response.json();

    if (response.ok) {
      form.hidden = true;
      successMessage.textContent = result.message;
      successMessage.hidden = false;
      return;
    }

    if (result.errors) {
      Object.keys(result.errors).forEach((field) => showError(field, result.errors[field]));
      document.querySelector('[aria-invalid="true"]')?.focus();
    } else {
      formError.textContent = result.error || "Something went wrong. Please try again.";
    }
  } catch {
    formError.textContent = "Could not reach the server. Please try again.";
  }

  // Only reached when something failed, so let them fix it and try again.
  applyButton.disabled = false;
  applyButton.textContent = "Apply";
});

function autoSizeTextarea(el) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

[form.purpose, form.activities].forEach((textarea) => {
  if (!textarea) return;
  autoSizeTextarea(textarea);
  textarea.addEventListener("input", () => autoSizeTextarea(textarea));
});
