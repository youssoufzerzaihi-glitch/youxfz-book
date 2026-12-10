const HOST_TIME_ZONE = "Africa/Algiers";
const HOST_UTC_OFFSET_MINUTES = 60;
const BUSINESS_DAYS = 10;
const TIME_SLOTS = [
  { hour: 10, minute: 0 },
  { hour: 11, minute: 30 },
  { hour: 13, minute: 0 },
  { hour: 14, minute: 30 },
  { hour: 16, minute: 0 },
];
const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DIAL_LABELS = {
  "+213": "DZ",
  "+33": "FR",
  "+44": "UK",
  "+1": "US",
  "+1-ca": "CA",
  "+971": "AE",
  "+966": "SA",
  "+974": "QA",
  "+49": "DE",
  "+34": "ES",
  "+39": "IT",
  "+32": "BE",
  "+41": "CH",
  "+31": "NL",
  "+46": "SE",
  "+90": "TR",
  "+212": "MA",
  "+216": "TN",
  "+20": "EG",
  "+91": "IN",
  "+61": "AU",
  "+65": "SG",
  "+27": "ZA",
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function getVisitorTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function getPartsInZone(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  return parts.reduce((acc, part) => {
    if (part.type !== "literal") acc[part.type] = part.value;
    return acc;
  }, {});
}

function formatTime(timestamp, timeZone) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(timestamp));
  const hour = parts.find((part) => part.type === "hour")?.value || "00";
  const minute = parts.find((part) => part.type === "minute")?.value || "00";
  return `${hour}:${minute}`;
}

function formatFullDate(timestamp) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(timestamp));
}

function getTimeZoneLabel(timeZone) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "short",
    }).formatToParts(new Date());
    return parts.find((part) => part.type === "timeZoneName")?.value || "local time";
  } catch {
    return "local time";
  }
}

function makeBusinessDays(visitorTimeZone) {
  const now = new Date();
  const host = getPartsInZone(now, HOST_TIME_ZONE);
  let cursor = Date.UTC(Number(host.year), Number(host.month) - 1, Number(host.day));
  const days = [];
  let guard = 0;

  while (days.length < BUSINESS_DAYS && guard < 40) {
    guard += 1;
    cursor += 86_400_000;
    const date = new Date(cursor);
    const weekday = date.getUTCDay();
    if (weekday === 0 || weekday === 6) continue;

    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const dayNumber = date.getUTCDate();
    const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNumber).padStart(2, "0")}`;
    const slots = TIME_SLOTS.map((slot) => {
      const utcTimestamp = Date.UTC(
        year,
        month,
        dayNumber,
        slot.hour - HOST_UTC_OFFSET_MINUTES / 60,
        slot.minute
      );
      const localParts = getPartsInZone(new Date(utcTimestamp), visitorTimeZone);
      const localDateKey = Date.UTC(Number(localParts.year), Number(localParts.month) - 1, Number(localParts.day));
      const hostDateKey = Date.UTC(year, month, dayNumber);
      const dayShift = Math.round((localDateKey - hostDateKey) / 86_400_000);
      return {
        key: `${key}-${slot.hour}-${slot.minute}`,
        utcTimestamp,
        localLabel: formatTime(utcTimestamp, visitorTimeZone),
        hostLabel: formatTime(utcTimestamp, HOST_TIME_ZONE),
        dayShift,
      };
    });

    days.push({
      key,
      weekdayShort: WEEKDAYS_SHORT[weekday],
      weekdayLong: new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(date),
      monthShort: MONTHS_SHORT[month],
      monthLong: new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(date),
      dayNumber,
      full: formatFullDate(cursor),
      slots,
    });
  }

  return days;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function getTimezoneSuffix(timestamp, timeZone) {
  const label = getTimeZoneLabel(timeZone);
  return label === "UTC" ? "UTC" : label;
}

function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand("copy");
      resolve();
    } catch (error) {
      reject(error);
    } finally {
      textarea.remove();
    }
  });
}

export function initBooking() {
  const form = $("#booking-form");
  const book = $("#book");
  const emailLink = $("[data-email-link]");
  const waLink = $("[data-wa-link]");
  const copyButton = $("[data-copy]");
  const backEditButton = $("[data-back-edit]");
  const nextButton = $("[data-next]");
  const backButton = $("[data-back]");
  const footnote = $("[data-footnote]");
  const progressBar = $(".progress i");
  const stepButtons = $$("[data-step-target]");
  const panels = $$("[data-panel]");
  const paidStepLabel = $("[data-step-target='2'] .steps-t");
  const timezoneLabel = $("[data-tz-label]");
  const daysContainer = $("[data-days]");
  const timesContainer = $("[data-times]");
  const picked = $("[data-picked]");
  const toast = $("[data-toast]");

  if (!form || !book) return;

  const visitorTimeZone = getVisitorTimeZone();
  const timezoneLabelText = getTimeZoneLabel(visitorTimeZone);
  if (timezoneLabel) timezoneLabel.textContent = timezoneLabelText;
  if (paidStepLabel) {
    paidStepLabel.textContent = "Your project";
  }

  const fields = {
    name: $("#f-name"),
    email: $("#f-email"),
    phone: $("#f-phone"),
    company: $("#f-company"),
    website: $("#f-website"),
    brief: $("#f-brief"),
    dial: $("[data-dial-select]"),
    dialLabel: $("[data-dial-label]"),
    count: $("[data-count]"),
    summary: $("[data-summary]"),
    sumEmpty: $(".sum-empty"),
    sumName: $("[data-sum-name]"),
    sumProject: $("[data-sum-project]"),
    sumTime: $("[data-sum-time]"),
    rowName: $("[data-sum-row='name']"),
    rowProject: $("[data-sum-row='project']"),
    rowTime: $("[data-sum-row='time']"),
  };

  const state = {
    step: 1,
    days: makeBusinessDays(visitorTimeZone),
    selectedDay: null,
    selectedTime: null,
    reviewing: false,
    requestText: "",
    requestSubject: "",
  };

  state.selectedDay = state.days[0] || null;

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => {
      toast.classList.remove("show");
    }, 3200);
  }

  function getField(name) {
    return form.querySelector(`[data-field='${name}']`);
  }

  function setFieldError(name, message) {
    const container = getField(name);
    if (!container) return;
    container.classList.add("bad");
    const error = container.querySelector(".f-err");
    const control = container.querySelector(
      "input:not([type='radio']):not([type='checkbox']), textarea, select, input[type='checkbox'], input[type='radio']"
    );
    if (error) {
      if (message) error.textContent = message;
      error.hidden = false;
      if (!error.id) error.id = `booking-${name}-error`;
      if (control) control.setAttribute("aria-describedby", error.id);
    }
    if (control) control.setAttribute("aria-invalid", "true");
  }

  function clearFieldError(name) {
    const container = getField(name);
    if (!container) return;
    container.classList.remove("bad");
    const error = container.querySelector(".f-err");
    if (error) error.hidden = true;
    const controls = container.querySelectorAll("input, textarea, select");
    controls.forEach((control) => control.removeAttribute("aria-invalid"));
  }

  function readForm() {
    return {
      name: fields.name?.value.trim() || "",
      email: fields.email?.value.trim() || "",
      phone: fields.phone?.value.trim() || "",
      countryCode: fields.dial?.value || "+213",
      company: fields.company?.value.trim() || "",
      website: fields.website?.value.trim() || "",
      brief: fields.brief?.value.trim() || "",
      types: $$("input[name='projectType']:checked", form).map((input) => input.value),
      budget: form.querySelector("input[name='budget']:checked")?.value || "",
      timeline: form.querySelector("input[name='timeline']:checked")?.value || "",
    };
  }

  function updateCharCount() {
    if (!fields.brief || !fields.count) return;
    fields.count.textContent = `${fields.brief.value.length} / 1200`;
  }

  function summaryProjectLabel(data) {
    if (!data.types.length) return "";
    if (data.types.length > 2) return `${data.types.slice(0, 2).join(" · ")} +${data.types.length - 2}`;
    return data.types.join(" · ");
  }

  function localTimeLabel(slot) {
    if (!slot) return "";
    if (slot.dayShift > 0) return `${slot.localLabel} +1d`;
    if (slot.dayShift < 0) return `${slot.localLabel} −1d`;
    return slot.localLabel;
  }

  function selectedTimeLabel() {
    if (!state.selectedDay || !state.selectedTime) return "";
    return `${state.selectedDay.monthShort} ${state.selectedDay.dayNumber} · ${localTimeLabel(state.selectedTime)}`;
  }

  function updateSummary() {
    if (!fields.summary) return;
    const data = readForm();
    const projectLabel = summaryProjectLabel(data);
    const whenLabel = selectedTimeLabel();
    let hasAny = false;

    if (fields.rowName) {
      const hasName = Boolean(data.name);
      fields.rowName.hidden = !hasName;
      if (fields.sumName) fields.sumName.textContent = data.name;
      hasAny ||= hasName;
    }
    if (fields.rowProject) {
      const hasProject = Boolean(projectLabel);
      fields.rowProject.hidden = !hasProject;
      if (fields.sumProject) fields.sumProject.textContent = projectLabel;
      hasAny ||= hasProject;
    }
    if (fields.rowTime) {
      const hasTime = Boolean(whenLabel);
      fields.rowTime.hidden = !hasTime;
      if (fields.sumTime) fields.sumTime.textContent = whenLabel;
      hasAny ||= hasTime;
    }

    fields.summary.hidden = !hasAny;
    if (fields.sumEmpty) fields.sumEmpty.hidden = hasAny;
  }

  function renderDays() {
    if (!daysContainer) return;
    daysContainer.innerHTML = state.days
      .map((day) => {
        const checked = state.selectedDay?.key === day.key;
        const label = `${day.weekdayLong}, ${day.monthLong} ${day.dayNumber}`;
        return `
          <label class="day">
            <input type="radio" name="booking-day" value="${day.key}" ${checked ? "checked" : ""} aria-label="${escapeHtml(label)}" />
            <span>${day.weekdayShort}</span>
            <b>${day.dayNumber}</b>
            <span>${day.monthShort}</span>
          </label>
        `;
      })
      .join("");

    $$("input[name='booking-day']", daysContainer).forEach((input) => {
      input.addEventListener("change", () => {
        const day = state.days.find((entry) => entry.key === input.value);
        if (!day) return;
        state.selectedDay = day;
        state.selectedTime = null;
        renderTimes();
        renderPicked();
        clearFieldError("day");
        clearFieldError("time");
        updateSummary();
      });
    });
  }

  function renderTimes() {
    if (!timesContainer || !state.selectedDay) return;
    timesContainer.innerHTML = state.selectedDay.slots
      .map(
        (slot) => `
          <label class="time" title="${localTimeLabel(slot)} your time · ${slot.hostLabel} in Algiers">
            <input type="radio" name="booking-time" value="${slot.key}" aria-label="${localTimeLabel(slot)} your time, ${slot.hostLabel} in Algiers" />
            <span>${localTimeLabel(slot)}</span>
          </label>
        `
      )
      .join("");

    $$("input[name='booking-time']", timesContainer).forEach((input) => {
      input.addEventListener("change", () => {
        const slot = state.selectedDay?.slots.find((entry) => entry.key === input.value);
        if (!slot) return;
        state.selectedTime = slot;
        renderPicked();
        clearFieldError("time");
        updateSummary();
      });
    });
  }

  function renderPicked() {
    if (!picked) return;
    if (!state.selectedTime || !state.selectedDay) {
      picked.hidden = true;
      picked.innerHTML = "";
      return;
    }
    picked.hidden = false;
    picked.innerHTML = `
      <b>${escapeHtml(state.selectedDay.weekdayLong)}, ${escapeHtml(state.selectedDay.monthLong)} ${state.selectedDay.dayNumber} · ${escapeHtml(localTimeLabel(state.selectedTime))}</b>
      <span>${escapeHtml(state.selectedTime.hostLabel)} in Algiers · 30 minutes · ${escapeHtml(timezoneLabelText)}</span>
    `;
  }

  function clearInvalidStates() {
    ["name", "email", "phone", "types", "brief", "day", "time"].forEach(clearFieldError);
  }

  function validationForStep(step, { focus = false } = {}) {
    clearInvalidStates();
    const data = readForm();
    let firstInvalid = null;

    if (step === 1) {
      if (data.name.length < 2) {
        setFieldError("name", "Please tell me your name.");
        firstInvalid ||= getField("name");
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) {
        setFieldError("email", "Please enter a valid email address.");
        firstInvalid ||= getField("email");
      }
      const phoneDigits = data.phone.replace(/\D/g, "");
      if (data.phone && phoneDigits.length < 6) {
        setFieldError("phone", "That phone number looks a little short.");
        firstInvalid ||= getField("phone");
      }
    }

    if (step === 2) {
      if (!data.types.length) {
        setFieldError("types", "Pick at least one kind of project.");
        firstInvalid ||= getField("types");
      }
      if (data.brief.length < 8) {
        setFieldError("brief", "A sentence or two is plenty.");
        firstInvalid ||= getField("brief");
      }
    }

    if (step === 3) {
      if (!state.selectedDay) {
        setFieldError("day", "Choose a day.");
        firstInvalid ||= getField("day");
      }
      if (!state.selectedTime) {
        setFieldError("time", "Pick a time that suits you.");
        firstInvalid ||= getField("time");
      }
    }

    if (focus && firstInvalid) {
      const control = firstInvalid.querySelector(
        "input:not([type='radio']):not([type='checkbox']), textarea, input[type='checkbox'], input[type='radio']"
      );
      control?.focus({ preventScroll: false });
      firstInvalid.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth", block: "center" });
    }

    return !firstInvalid;
  }

  function updateStepUI() {
    stepButtons.forEach((button) => {
      const step = Number(button.dataset.stepTarget);
      const item = button.closest("li");
      if (!item) return;
      item.classList.toggle("on", step === state.step);
      item.classList.toggle("done", step < state.step);
      if (step === state.step) {
        button.setAttribute("aria-current", "step");
      } else {
        button.removeAttribute("aria-current");
      }
    });

    if (progressBar) {
      progressBar.style.transform = `scaleX(${state.step / 3})`;
    }

    if (backButton) backButton.hidden = state.step === 1;
    if (footnote) {
      footnote.hidden = state.step !== 1;
      footnote.textContent = "Takes about a minute.";
    }

    if (nextButton) {
      const label = nextButton.querySelector("span");
      if (label) label.textContent = state.step === 3 ? "Review request" : "Continue";
    }
  }

  function goToStep(step, { focus = true } = {}) {
    const nextStep = Math.min(3, Math.max(1, step));
    const direction = nextStep > state.step ? "fwd" : "back";
    state.step = nextStep;

    panels.forEach((panel) => {
      const panelStep = Number(panel.dataset.panel);
      if (panelStep === nextStep) {
        panel.hidden = false;
        panel.classList.remove("fwd", "back");
        void panel.offsetWidth;
        panel.classList.add(direction);
      } else {
        panel.hidden = true;
      }
    });

    updateStepUI();

    if (focus) {
      const heading = form.querySelector(`[data-panel='${nextStep}'] h3`);
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      const scrollBehaviour = reducedMotion.matches ? "auto" : "smooth";
      if (window.scrollY > book.offsetTop - 80) {
        window.scrollTo({
          top: Math.max(0, book.getBoundingClientRect().top + window.scrollY - 86),
          behavior: scrollBehaviour,
        });
      }
    }
  }

  function buildMessage() {
    const data = readForm();
    const lines = ["Hi Youssouf,", "", "I'd like to book a 30-minute discovery call.", ""];
    lines.push(`Name: ${data.name}`);
    lines.push(`Email: ${data.email}`);
    if (data.phone) {
      const code = data.countryCode.replace("-ca", "");
      lines.push(`Phone: ${code} ${data.phone}`);
    }
    if (data.company) lines.push(`Company: ${data.company}`);
    if (data.website) lines.push(`Website: ${data.website}`);
    if (data.types.length) lines.push(`Project: ${data.types.join(", ")}`);
    if (data.budget) lines.push(`Budget: ${data.budget}`);
    if (data.timeline) lines.push(`Timeline: ${data.timeline}`);
    if (state.selectedDay && state.selectedTime) {
      lines.push("");
      lines.push(`Preferred time: ${state.selectedDay.full} at ${state.selectedTime.hostLabel} Africa/Algiers`);
      lines.push(`Your local time: ${localTimeLabel(state.selectedTime)} (${timezoneLabelText})`);
    }
    lines.push("", "About the project:", data.brief, "", `Thanks,`, data.name.split(" ")[0] || "");
    return lines.join("\n");
  }

  function setSuccessContent() {
    const data = readForm();
    const summary = $("[data-landed-summary]");
    if (summary) {
      summary.replaceChildren();
      const items = [
        data.name,
        data.types.slice(0, 2).join(" · ") + (data.types.length > 2 ? ` +${data.types.length - 2}` : ""),
        state.selectedDay && state.selectedTime
          ? `${state.selectedDay.weekdayShort} ${state.selectedDay.dayNumber} · ${localTimeLabel(state.selectedTime)}`
          : "",
      ].filter(Boolean);
      for (const label of items) {
        const item = document.createElement("span");
        item.textContent = label;
        summary.appendChild(item);
      }
    }

    state.requestText = buildMessage();
    state.requestSubject = `Discovery call request — ${data.name}`;
    const encodedSubject = encodeURIComponent(state.requestSubject);
    const encodedBody = encodeURIComponent(state.requestText);
    if (emailLink) emailLink.href = `mailto:youssoufzerzaihi@gmail.com?subject=${encodedSubject}&body=${encodedBody}`;
    if (waLink) waLink.href = `https://wa.me/213558070609?text=${encodedBody}`;
  }

  function finishReview() {
    if (state.reviewing) return;
    const valid1 = validationForStep(1);
    const valid2 = validationForStep(2);
    const valid3 = validationForStep(3);
    if (!valid1) {
      goToStep(1);
      window.requestAnimationFrame(() => validationForStep(1, { focus: true }));
      return;
    }
    if (!valid2) {
      goToStep(2);
      window.requestAnimationFrame(() => validationForStep(2, { focus: true }));
      return;
    }
    if (!valid3) {
      goToStep(3);
      window.requestAnimationFrame(() => validationForStep(3, { focus: true }));
      return;
    }

    state.reviewing = true;
    setSuccessContent();
    form.inert = true;
    form.setAttribute("inert", "");
    const complete = () => {
      book.classList.remove("flying");
      book.classList.add("sent");
      form.inert = true;
      state.reviewing = false;
      const landed = $("[data-landed]");
      landed?.focus({ preventScroll: true });
      landed?.scrollIntoView({
        behavior: reducedMotion.matches ? "auto" : "smooth",
        block: "center",
      });
    };

    if (reducedMotion.matches) {
      complete();
    } else {
      book.classList.add("flying");
      window.setTimeout(complete, 900);
    }
  }

  function nextStep() {
    if (state.step === 3) {
      finishReview();
      return;
    }
    if (!validationForStep(state.step, { focus: true })) return;
    goToStep(state.step + 1);
  }

  nextButton?.addEventListener("click", nextStep);

  backButton?.addEventListener("click", () => {
    if (state.step > 1) goToStep(state.step - 1);
  });

  stepButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const target = Number(button.dataset.stepTarget);
      if (target === state.step) return;
      if (target > state.step && !validationForStep(state.step)) return;
      goToStep(target);
    });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    nextStep();
  });

  form.addEventListener("input", (event) => {
    const wrapper = event.target.closest(".f");
    if (wrapper) {
      const key = wrapper.getAttribute("data-field");
      if (key) clearFieldError(key);
    }
    if (event.target === fields.brief) updateCharCount();
    updateSummary();
  });

  form.addEventListener("change", (event) => {
    const wrapper = event.target.closest(".f");
    if (wrapper) {
      const key = wrapper.getAttribute("data-field");
      if (key) clearFieldError(key);
    }
    if (event.target.matches("input[name='projectType']")) {
      updateSummary();
    }
    if (event.target === fields.dial) {
      updateDialLabel();
    }
  });

  function updateDialLabel() {
    if (!fields.dial || !fields.dialLabel) return;
    const value = fields.dial.value;
    const code = value.replace("-ca", "");
    fields.dialLabel.textContent = `${DIAL_LABELS[value] || value.replace("+", "")} ${code}`;
  }

  backEditButton?.addEventListener("click", () => {
    book.classList.remove("sent", "flying");
    form.inert = false;
    form.removeAttribute("inert");
    state.reviewing = false;
    goToStep(3);
    window.setTimeout(() => {
      timesContainer?.querySelector("input:checked")?.focus({ preventScroll: true });
    }, 60);
  });

  copyButton?.addEventListener("click", async () => {
    try {
      await copyText(state.requestText);
      showToast("Request copied — paste it wherever you like.");
    } catch {
      showToast("Couldn't copy automatically. Select the request text and copy it.");
    }
  });

  emailLink?.addEventListener("click", () => {
    showToast("Opening your email app — press send and I'll confirm by reply.");
  });

  updateDialLabel();
  updateCharCount();
  renderDays();
  renderTimes();
  renderPicked();
  updateSummary();
  updateStepUI();
}
