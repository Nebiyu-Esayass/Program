const form = document.querySelector("#application-form");
const formSections = form.querySelector(".form-sections");
const submissionResult = document.querySelector("#submission-result");
const completionTitle = submissionResult.querySelector("h3");
const completionMessage = document.querySelector("#completion-message");
const newSubmissionButton = document.querySelector("#new-submission");
const submitButton = form.querySelector(".submit-final");
const submitLabel = submitButton.querySelector(".button-label");
const themeToggle = document.querySelector("#theme-toggle");
const photoDropzone = document.querySelector("#photo-dropzone");
const photoInput = document.querySelector("#photo-file");
const photoStatus = document.querySelector("#photo-status");
const photoPreview = document.querySelector("#photo-preview");
const photoPreviewImage = document.querySelector("#photo-preview-image");
const photoFileName = document.querySelector("#photo-file-name");
const removePhotoButton = document.querySelector("#remove-photo");
const allowedPhotoTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);
const maxPhotoSize = 5 * 1024 * 1024;
let selectedPhoto = null;
let photoObjectUrl = null;
const preferredTheme = window.matchMedia("(prefers-color-scheme: dark)").matches
  ? "dark"
  : "light";
let currentTheme = localStorage.getItem("theme") || preferredTheme;

const applyTheme = (theme) => {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  const isDark = theme === "dark";
  const label = isDark
    ? "ወደ ብርሃን ሁነታ ቀይር"
    : "ወደ ጨለማ ሁነታ ቀይር";
  themeToggle.setAttribute("aria-label", label);
  themeToggle.title = label;
};

applyTheme(currentTheme);

themeToggle.addEventListener("click", () => {
  currentTheme = currentTheme === "dark" ? "light" : "dark";
  localStorage.setItem("theme", currentTheme);
  applyTheme(currentTheme);
});

const showPhotoError = (message) => {
  photoInput.value = "";
  photoStatus.textContent = message;
  photoStatus.dataset.state = "error";
  photoInput.setAttribute("aria-invalid", "true");
  photoDropzone.classList.add("is-invalid");
};

const choosePhoto = (file) => {
  if (!allowedPhotoTypes.has(file.type)) {
    showPhotoError("የሚደገፉት JPG፣ PNG፣ GIF እና WEBP ፎቶዎች ብቻ ናቸው።");
    return;
  }

  if (file.size > maxPhotoSize) {
    showPhotoError("ፎቶው ከ5 ሜባ መብለጥ የለበትም።");
    return;
  }

  if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl);
  photoObjectUrl = URL.createObjectURL(file);
  selectedPhoto = file;
  photoPreviewImage.src = photoObjectUrl;
  photoFileName.textContent = file.name;
  photoPreview.hidden = false;
  photoStatus.textContent = "ፎቶው ተመርጧል። በአሳሹ ውስጥ ብቻ ይታያል።";
  photoStatus.dataset.state = "success";
  photoInput.removeAttribute("aria-invalid");
  photoDropzone.classList.remove("is-invalid");
};

const clearPhoto = () => {
  if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl);
  photoObjectUrl = null;
  selectedPhoto = null;
  photoInput.value = "";
  photoPreviewImage.removeAttribute("src");
  photoFileName.textContent = "";
  photoPreview.hidden = true;
  photoStatus.textContent = "ምንም ፎቶ አልተመረጠም።";
  photoStatus.removeAttribute("data-state");
  photoInput.removeAttribute("aria-invalid");
  photoDropzone.classList.remove("is-invalid", "dragging");
};

photoInput.addEventListener("change", () => {
  const [file] = photoInput.files;
  if (file) choosePhoto(file);
});

photoDropzone.addEventListener("dragover", (event) => {
  event.preventDefault();
  photoDropzone.classList.add("dragging");
});

photoDropzone.addEventListener("dragleave", () => {
  photoDropzone.classList.remove("dragging");
});

photoDropzone.addEventListener("drop", (event) => {
  event.preventDefault();
  photoDropzone.classList.remove("dragging");
  const [file] = event.dataTransfer.files;
  if (file) choosePhoto(file);
});

removePhotoButton.addEventListener("click", clearPhoto);

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  submitButton.disabled = true;
  submitLabel.textContent = "ማሳያው በመጫን ላይ…";
  form.setAttribute("aria-busy", "true");
  formSections.inert = true;

  await new Promise((resolve) => setTimeout(resolve, 600));

  completionMessage.textContent = selectedPhoto
    ? "ማሳያው ተጠናቋል። ፎቶው በአሳሹ ውስጥ ብቻ ታይቷል፤ ምንም መረጃ አልተላከም ወይም አልተቀመጠም።"
    : "ማሳያው ተጠናቋል። ፎቶ አልተመረጠም። ምንም መረጃ አልተላከም ወይም አልተቀመጠም።";
  form.classList.add("is-complete");
  submissionResult.hidden = false;
  completionTitle.focus();

  submitButton.disabled = false;
  form.setAttribute("aria-busy", "false");
  submitLabel.textContent = "ማሳያውን አጠናቅቅ";
});

newSubmissionButton.addEventListener("click", () => {
  form.classList.remove("is-complete");
  submissionResult.hidden = true;
  formSections.inert = false;
  form.reset();
  clearPhoto();
});
