const form = document.querySelector("#application-form");
const formSections = form.querySelector(".form-sections");
const submissionResult = document.querySelector("#submission-result");
const completionTitle = submissionResult.querySelector("h3");
const newSubmissionButton = document.querySelector("#new-submission");
const submitButton = form.querySelector(".submit-final");
const submitLabel = submitButton.querySelector(".button-label");
const themeToggle = document.querySelector("#theme-toggle");
const preferredTheme = window.matchMedia("(prefers-color-scheme: dark)").matches
  ? "dark"
  : "light";
let currentTheme = localStorage.getItem("theme") || preferredTheme;

const applyTheme = (theme) => {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  const isDark = theme === "dark";
  const label = isDark
    ? "Switch to light color scheme"
    : "Switch to dark color scheme";
  themeToggle.setAttribute(
    "aria-label",
    label,
  );
  themeToggle.title = label;
};

applyTheme(currentTheme);

themeToggle.addEventListener("click", () => {
  currentTheme = currentTheme === "dark" ? "light" : "dark";
  localStorage.setItem("theme", currentTheme);
  applyTheme(currentTheme);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  submitButton.disabled = true;
  submitLabel.textContent = "Loading demo…";
  form.setAttribute("aria-busy", "true");
  formSections.inert = true;

  await new Promise((resolve) => setTimeout(resolve, 600));

  form.classList.add("is-complete");
  submissionResult.hidden = false;
  completionTitle.focus();

  submitButton.disabled = false;
  form.setAttribute("aria-busy", "false");
  submitLabel.textContent = "Finish demo";
});

newSubmissionButton.addEventListener("click", () => {
  form.classList.remove("is-complete");
  submissionResult.hidden = true;
  formSections.inert = false;
});
