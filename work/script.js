const form = document.querySelector("#application-form");
const photo = document.querySelector("#photo");
const upload = document.querySelector(".upload");
const uploadLabel = document.querySelector("#upload-label");
const status = document.querySelector("#status");
const button = form.querySelector(".submit");
const buttonLabel = button.querySelector(".button-label");
const maxPhotoBytes = 5 * 1024 * 1024;

const setStatus = (message, isError = false) => {
  status.textContent = message;
  status.classList.toggle("error", isError);
  status.style.display = "block";
};

form.addEventListener(
  "invalid",
  (event) => {
    const control = event.target;
    if (control instanceof HTMLElement) {
      control.setAttribute("aria-invalid", "true");
      setStatus("እባክዎ ሁሉንም አስፈላጊ መረጃዎች ያሟሉ።", true);
    }
  },
  true,
);

form.addEventListener("input", (event) => {
  const control = event.target;
  if (control instanceof HTMLInputElement) {
    control.removeAttribute("aria-invalid");
  }
});

const validatePhoto = (file) => {
  if (!file) return false;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    photo.value = "";
    uploadLabel.textContent = "JPG, PNG ወይም WEBP ብቻ ይምረጡ";
    setStatus("የፎቶው ፋይል አይነት ትክክል አይደለም።", true);
    return false;
  }
  if (file.size > maxPhotoBytes) {
    photo.value = "";
    uploadLabel.textContent = "ፎቶው ከ5MB በታች መሆን አለበት";
    setStatus("ፎቶው ከ5MB በታች መሆን አለበት።", true);
    return false;
  }
  uploadLabel.textContent = file.name;
  status.style.display = "none";
  status.classList.remove("error");
  return true;
};

photo.addEventListener("change", () => validatePhoto(photo.files[0]));

for (const eventName of ["dragenter", "dragover"]) {
  upload.addEventListener(eventName, (event) => {
    event.preventDefault();
    upload.classList.add("dragging");
  });
}

for (const eventName of ["dragleave", "drop"]) {
  upload.addEventListener(eventName, (event) => {
    event.preventDefault();
    upload.classList.remove("dragging");
  });
}

upload.addEventListener("drop", (event) => {
  const file = event.dataTransfer?.files[0];
  if (!file) return;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  photo.files = transfer.files;
  validatePhoto(file);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!validatePhoto(photo.files[0])) return;

  button.disabled = true;
  buttonLabel.textContent = "በመላክ ላይ…";
  status.style.display = "none";
  status.classList.remove("error");

  try {
    const response = await fetch(form.action, {
      method: "POST",
      body: new FormData(form),
    });
    const responseText = await response.text();
    let result;
    try {
      result = JSON.parse(responseText);
    } catch {
      throw new Error(
        `የኢሜይል አገልጋዩ ትክክለኛ ምላሽ አልሰጠም (HTTP ${response.status})።`,
      );
    }

    if (!response.ok || !result.ok || !result.receipt) {
      throw new Error(result.message || "ምዝገባው አልተላከም።");
    }
    setStatus(`ምዝገባው ተልኳል። የማረጋገጫ ቁጥር: ${result.receipt}`);
    form.reset();
    uploadLabel.textContent = "ፎቶ ይምረጡ";
  } catch (error) {
    const message = error instanceof Error ? error.message : "ምዝገባው አልተላከም።";
    setStatus(message, true);
  } finally {
    button.disabled = false;
    buttonLabel.textContent = "ይመዝገቡ";
  }
});
