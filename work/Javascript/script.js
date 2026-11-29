const form = document.querySelector("#application-form");
const photo = document.querySelector("#photo");
const upload = document.querySelector(".upload");
const uploadLabel = document.querySelector("#upload-label");
const status = document.querySelector("#status");
const button = form.querySelector(".submit");
const buttonLabel = button.querySelector(".button-label");
const maxPhotoBytes = 5 * 1024 * 1024;

/* ── Multi-step state ─────────────────────────────────────────────── */
const steps = Array.from(form.querySelectorAll(".step"));
const progressSteps = Array.from(document.querySelectorAll(".progress-step"));
const progressFill = document.querySelector("#progress-fill");
const progressTrack = document.querySelector(".progress-track");
const TOTAL_STEPS = steps.length;
let currentStep = 1;

const setStatus = (message, isError = false) => {
  status.textContent = message;
  status.classList.toggle("error", isError);
  status.style.display = "block";
};

const hideStatus = () => {
  status.style.display = "none";
  status.classList.remove("error");
};

/* ── Progress ─────────────────────────────────────────────────────── */
const updateProgress = () => {
  const pct = ((currentStep - 1) / (TOTAL_STEPS - 1)) * 100;
  progressFill.style.width = `${pct}%`;
  progressTrack.setAttribute("aria-valuenow", String(currentStep - 1));
  progressTrack.setAttribute(
    "aria-valuetext",
    `Step ${currentStep} of ${TOTAL_STEPS}`,
  );
  progressSteps.forEach((step, i) => {
    const isActive = i + 1 === currentStep;
    const isCompleted = i + 1 < currentStep;
    step.classList.toggle("active", isActive);
    step.classList.toggle("completed", isCompleted);
    if (isActive) {
      step.setAttribute("aria-current", "step");
    } else {
      step.removeAttribute("aria-current");
    }
  });
  steps.forEach((step, i) => {
    step.classList.toggle("active", i + 1 === currentStep);
  });
  updateNavButtons();
};

/* ── Navigation buttons ───────────────────────────────────────────── */
const updateNavButtons = () => {
  const prevBtns = form.querySelectorAll(".nav-btn.prev-btn");
  const nextBtns = form.querySelectorAll(".nav-btn.next-btn");

  prevBtns.forEach((btn) => {
    btn.style.display = currentStep === 1 ? "none" : "inline-flex";
  });

  nextBtns.forEach((btn) => {
    const from = parseInt(btn.getAttribute("data-from"), 10);
    btn.style.display = from === currentStep ? "inline-flex" : "none";
    btn.disabled = false;
  });

  const finalBtn = form.querySelector(".submit-final");
  if (finalBtn) {
    finalBtn.style.display = currentStep === TOTAL_STEPS ? "inline-flex" : "none";
    finalBtn.disabled = false;
  }
};

/* ── Go to step ───────────────────────────────────────────────────── */
const goToStep = (step) => {
  if (step < 1 || step > TOTAL_STEPS) return;
  currentStep = step;
  updateProgress();
  steps[step - 1].querySelector(".step-title").focus();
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

/* ── Validation per step ──────────────────────────────────────────── */
const validateStep = (step) => {
  const stepEl = steps[step - 1];
  if (!stepEl) return false;

  const requiredInputs = stepEl.querySelectorAll(
    "input[required], select[required], textarea[required]"
  );
  let valid = true;

  requiredInputs.forEach((input) => {
    if (input.type === "radio") {
      const name = input.name;
      const checked = form.querySelector(`input[name="${name}"]:checked`);
      if (!checked) {
        valid = false;
        input.setAttribute("aria-invalid", "true");
      } else {
        input.removeAttribute("aria-invalid");
      }
    } else if (!input.value.trim()) {
      valid = false;
      input.setAttribute("aria-invalid", "true");
      input.focus();
    } else {
      input.removeAttribute("aria-invalid");
    }
  });

  if (step === 3) {
    const phone = form.querySelector("#phone");
    if (phone && !/^[0-9]{7,20}$/.test(phone.value.replace(/\s/g, ""))) {
      valid = false;
      phone.setAttribute("aria-invalid", "true");
      phone.focus();
      setStatus("ስልክ ቁጥሩን በትክክለኛ ቅጽ ያስገቡ።", true);
    }
  }

  if (!valid) {
    setStatus("እባክዎ ሁሉንም አስፈላጊ መረጃዎች ያሟሉ።", true);
  } else {
    hideStatus();
  }
  return valid;
};

/* ── Input masking ────────────────────────────────────────────────── */
const applyPhoneMask = (input) => {
  let value = input.value.replace(/\D/g, "");
  if (value.length > 0) {
    if (value.length > 2) {
      value = "09" + value.slice(2);
    }
    value = value.slice(0, 12);
  }
  input.value = value;
};

const initMasks = () => {
  const maskedInputs = form.querySelectorAll("input[data-mask]");
  maskedInputs.forEach((input) => {
    input.addEventListener("input", () => {
      if (input.dataset.mask === "phone") {
        applyPhoneMask(input);
      }
      input.removeAttribute("aria-invalid");
    });
  });
};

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

/* ── Step navigation click handlers ───────────────────────────────── */
form.addEventListener("click", (event) => {
  const target = event.target;
  const btn = target.closest(".nav-btn");
  if (!btn) return;

  event.preventDefault();

  if (btn.classList.contains("prev-btn")) {
    const from = parseInt(btn.getAttribute("data-from"), 10);
    hideStatus();
    goToStep(from - 1);
    return;
  }

  if (btn.classList.contains("next-btn")) {
    const from = parseInt(btn.getAttribute("data-from"), 10);
    if (from !== currentStep) return;
    if (!validateStep(currentStep)) return;
    hideStatus();
    goToStep(currentStep + 1);
    return;
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!validateStep(TOTAL_STEPS)) return;
  if (!validatePhoto(photo.files[0])) return;

  button.disabled = true;
  buttonLabel.textContent = "በመላክ ላይ…";
  hideStatus();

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
    goToStep(1);
  } catch (error) {
    const message = error instanceof Error ? error.message : "ምዝገባው አልተላከም።";
    setStatus(message, true);
  } finally {
    button.disabled = false;
    buttonLabel.textContent = "Submit Application";
  }
});

/* ── Initialize ───────────────────────────────────────────────────── */
initMasks();
updateProgress();
