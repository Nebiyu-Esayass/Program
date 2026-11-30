const form = document.querySelector("#application-form");
const formSteps = form.querySelector(".form-steps");
const steps = Array.from(form.querySelectorAll(".step"));
const progressSteps = Array.from(document.querySelectorAll(".progress-step"));
const progressFill = document.querySelector("#progress-fill");
const progressTrack = document.querySelector(".progress-track");
const submissionResult = document.querySelector("#submission-result");
const completionTitle = submissionResult.querySelector("h3");
const newSubmissionButton = document.querySelector("#new-submission");
const submitButton = form.querySelector(".submit-final");
const submitLabel = submitButton.querySelector(".button-label");
const totalSteps = steps.length;
let currentStep = 1;

const updateNavButtons = () => {
  form.querySelectorAll(".prev-btn").forEach((button) => {
    const from = Number(button.dataset.from);
    button.style.display = from === currentStep ? "inline-flex" : "none";
  });

  form.querySelectorAll(".next-btn").forEach((button) => {
    const from = Number(button.dataset.from);
    button.style.display = from === currentStep ? "inline-flex" : "none";
  });

  submitButton.style.display =
    currentStep === totalSteps ? "inline-flex" : "none";
};

const updateProgress = () => {
  progressFill.style.width = `${((currentStep - 1) / (totalSteps - 1)) * 100}%`;
  progressTrack.setAttribute("aria-valuenow", String(currentStep - 1));
  progressTrack.setAttribute(
    "aria-valuetext",
    `Demo step ${currentStep} of ${totalSteps}`,
  );

  progressSteps.forEach((step, index) => {
    const isActive = index + 1 === currentStep;
    step.classList.toggle("active", isActive);
    step.classList.toggle("completed", index + 1 < currentStep);
    if (isActive) {
      step.setAttribute("aria-current", "step");
    } else {
      step.removeAttribute("aria-current");
    }
  });

  steps.forEach((step, index) => {
    step.classList.toggle("active", index + 1 === currentStep);
  });
  updateNavButtons();
};

const goToStep = (step) => {
  if (step < 1 || step > totalSteps) return;
  currentStep = step;
  updateProgress();
  steps[step - 1].querySelector(".step-title").focus();
};

form.addEventListener("click", (event) => {
  const button = event.target.closest(".nav-btn");
  if (!button) return;

  if (button.classList.contains("prev-btn")) {
    goToStep(currentStep - 1);
  } else if (button.classList.contains("next-btn")) {
    goToStep(currentStep + 1);
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (currentStep !== totalSteps) return;

  submitButton.disabled = true;
  submitLabel.textContent = "Loading demo…";
  form.setAttribute("aria-busy", "true");
  formSteps.inert = true;
  progressTrack.classList.add("is-loading");
  progressTrack.setAttribute("aria-valuetext", "Loading demo preview");

  await new Promise((resolve) => setTimeout(resolve, 600));

  form.classList.add("is-complete");
  submissionResult.hidden = false;
  progressFill.style.width = "100%";
  progressTrack.setAttribute("aria-valuenow", String(totalSteps - 1));
  progressTrack.setAttribute("aria-valuetext", "Demo complete; no data sent");
  progressSteps.forEach((step) => {
    step.classList.remove("active");
    step.classList.add("completed");
    step.removeAttribute("aria-current");
  });
  steps.forEach((step) => step.classList.remove("active"));
  completionTitle.focus();

  submitButton.disabled = false;
  form.setAttribute("aria-busy", "false");
  progressTrack.classList.remove("is-loading");
  submitLabel.textContent = "Finish demo";
});

newSubmissionButton.addEventListener("click", () => {
  form.classList.remove("is-complete");
  submissionResult.hidden = true;
  formSteps.inert = false;
  goToStep(1);
});

updateProgress();
