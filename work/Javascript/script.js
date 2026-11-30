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
const phoneInput = document.querySelector("#phone");
const touchedFields = new Set();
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

const getFieldKey = (input) => (input.type === "radio" ? input.name : input.id);

const getFieldError = (input) => {
  if (input.type === "radio") return "እባክዎ አንዱን ይምረጡ።";
  if (input.validity.valueMissing) return "ይህን መስክ ይሙሉ።";
  if (input.validity.patternMismatch) {
    return input.title || "የገቡትን መረጃ ቅርጽ ያረጋግጡ።";
  }
  if (input.validity.badInput || input.validity.typeMismatch) {
    return "ትክክለኛ ቅርጽ ያስገቡ።";
  }
  return "";
};

const updateFieldValidation = (input) => {
  const key = getFieldKey(input);
  if (!touchedFields.has(key)) return;

  const isRadioGroup = input.type === "radio";
  const groupInputs = isRadioGroup
    ? [...form.querySelectorAll(`input[name="${key}"]`)]
    : [input];
  const isInvalid = isRadioGroup
    ? groupInputs.every((radio) => !radio.checked)
    : !input.validity.valid;
  const error = form.querySelector(`#${key}-error`);

  groupInputs.forEach((field) => {
    if (isInvalid) {
      field.setAttribute("aria-invalid", "true");
      field.classList.remove("is-valid");
    } else {
      field.removeAttribute("aria-invalid");
      field.classList.add("is-valid");
    }
  });
  error.textContent = isInvalid ? getFieldError(input) : "";
};

const formatPhoneNumber = (value) => {
  const trimmedValue = value.trim();
  let digits = value.replace(/\D/g, "");

  if (trimmedValue === "0") return "0";
  if (/^\+?251/.test(trimmedValue)) {
    digits = digits.slice(3);
  } else if (digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  digits = digits.slice(0, 9);
  if (!digits) return trimmedValue.startsWith("+251") ? "+251" : "";

  const groups = [
    digits.slice(0, 2),
    digits.slice(2, 5),
    digits.slice(5, 9),
  ].filter(Boolean);
  return `+251 ${groups.join(" ")}`;
};

phoneInput.addEventListener("input", () => {
  const previousValue = phoneInput.value;
  const cursorPosition = phoneInput.selectionStart ?? previousValue.length;
  const digitsBeforeCursor = previousValue
    .slice(0, cursorPosition)
    .replace(/\D/g, "").length;
  const digits = previousValue.replace(/\D/g, "");
  const hasCountryCode = /^\+?251/.test(previousValue.trim());
  const hasLocalPrefix = !hasCountryCode && digits.startsWith("0") && digits.length > 1;
  const localPrefixBeforeCursor =
    hasLocalPrefix &&
    previousValue.slice(0, cursorPosition).replace(/\D/g, "").startsWith("0");
  const nationalDigitsBeforeCursor = Math.max(
    0,
    digitsBeforeCursor - (hasCountryCode ? 3 : localPrefixBeforeCursor ? 1 : 0),
  );
  const formattedPhone = formatPhoneNumber(previousValue);

  if (formattedPhone !== previousValue) {
    phoneInput.value = formattedPhone;
    let position = 0;
    let digitCount = 0;
    const targetDigitCount =
      3 +
      Math.min(
        nationalDigitsBeforeCursor,
        Math.max(0, formattedPhone.replace(/\D/g, "").length - 3),
      );
    while (position < formattedPhone.length && digitCount < targetDigitCount) {
      if (/\d/.test(formattedPhone[position])) digitCount += 1;
      position += 1;
    }
    phoneInput.setSelectionRange(position, position);
  }
});

form.addEventListener(
  "blur",
  (event) => {
    if (!(event.target instanceof HTMLInputElement) || event.target.type === "file") {
      return;
    }
    touchedFields.add(getFieldKey(event.target));
    updateFieldValidation(event.target);
  },
  true,
);

form.addEventListener("input", (event) => {
  if (event.target instanceof HTMLInputElement) {
    updateFieldValidation(event.target);
  }
});

form.addEventListener("change", (event) => {
  if (event.target instanceof HTMLInputElement && event.target.type === "radio") {
    touchedFields.add(getFieldKey(event.target));
    updateFieldValidation(event.target);
  }
});

form.addEventListener(
  "invalid",
  (event) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    touchedFields.add(getFieldKey(event.target));
    updateFieldValidation(event.target);
  },
  true,
);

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
  touchedFields.clear();
  form.querySelectorAll("input.is-valid, input[aria-invalid]").forEach((input) => {
    input.classList.remove("is-valid");
    input.removeAttribute("aria-invalid");
  });
  form.querySelectorAll(".field-error").forEach((error) => {
    error.textContent = "";
  });
  clearPhoto();
});
