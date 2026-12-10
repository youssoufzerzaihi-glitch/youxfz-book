import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@fontsource/instrument-serif/400-italic.css";
import "./styles.css";

import { initFlight } from "./flight.js";
import { initBooking } from "./booking.js";

const root = document.documentElement;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

function splitDisplayTitles() {
  $$("[data-split]").forEach((title) => {
    const readable = $$(".title-line", title)
      .map((line) => line.textContent.trim())
      .join(" ")
      .replace(/\s+/g, " ");

    if (readable) title.setAttribute("aria-label", readable);

    $$(".title-line", title).forEach((line) => {
      const words = line.textContent.trim().split(/\s+/);
      let index = 0;
      line.textContent = "";

      words.forEach((word, wordIndex) => {
        const wordElement = document.createElement("span");
        wordElement.className = "word";

        for (const character of word) {
          const characterElement = document.createElement("span");
          characterElement.className = "char";
          characterElement.style.setProperty("--i", String(index));
          characterElement.textContent = character;
          wordElement.appendChild(characterElement);
          index += 1;
        }

        line.appendChild(wordElement);
        if (wordIndex < words.length - 1) line.appendChild(document.createTextNode(" "));
      });
    });
  });
}

function initReveals() {
  const elements = $$("[data-reveal]");
  if (!elements.length) return;

  if (!("IntersectionObserver" in window) || reducedMotion.matches) {
    elements.forEach((element) => element.classList.add("in"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("in");
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.16, rootMargin: "0px 0px -7% 0px" }
  );

  elements.forEach((element) => observer.observe(element));
}

function initScrollChrome() {
  const sky = $("[data-sky-stage]");
  const altitude = $("[data-altitude]");
  const status = $("[data-status]");
  const sections = {
    takeoff: $("#takeoff"),
    plan: $("#plan"),
    board: $("#board"),
  };
  const railItems = $$(".rail li");
  const railList = $(".rail ol");
  const themeMeta = $("meta[name='theme-color']");
  const chapterOrder = ["takeoff", "plan", "board"];
  const stageColours = ["#ece4ec", "#dce8f4", "#f4dfcd", "#f4d4c0"];
  let lastChapter = "";

  function offsetTop(element) {
    if (!element) return 0;
    return element.getBoundingClientRect().top + window.scrollY;
  }

  function update() {
    const scrollTop = window.scrollY;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const progress = Math.min(1, Math.max(0, scrollTop / maxScroll));
    const viewport = window.innerHeight;

    root.classList.toggle("scrolled", scrollTop > 18);

    if (altitude) {
      const feet = Math.round((3200 + progress * 37800) / 10) * 10;
      altitude.textContent = new Intl.NumberFormat("en-US").format(feet);
    }

    const boardStart = offsetTop(sections.board) - viewport * 0.58;
    const clearStart = offsetTop($(".clear")) - viewport * 0.68;
    const planStart = offsetTop(sections.plan) - viewport * 0.64;

    let stage = 0;
    if (scrollTop >= boardStart) stage = 3;
    else if (scrollTop >= clearStart) stage = 2;
    else if (scrollTop >= planStart) stage = 1;

    if (sky && sky.dataset.skyStage !== String(stage)) {
      sky.dataset.skyStage = String(stage);
      themeMeta?.setAttribute("content", stageColours[stage]);
    }

    if (status) {
      const statusText = ["In the clouds", "Climbing", "Clear skies", "Booking open"][stage];
      if (status.textContent !== statusText) status.textContent = statusText;
    }

    let chapter = "takeoff";
    if (scrollTop >= boardStart) chapter = "board";
    else if (scrollTop >= planStart) chapter = "plan";

    if (chapter !== lastChapter) {
      lastChapter = chapter;
      railItems.forEach((item) => {
        item.classList.toggle("on", item.dataset.chapter === chapter);
      });
      if (railList) {
        const index = chapterOrder.indexOf(chapter);
        railList.style.setProperty("--m", String(index / (chapterOrder.length - 1)));
      }
    }
  }

  let ticking = false;
  function requestUpdate() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      ticking = false;
      update();
    });
  }

  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate, { passive: true });
  window.addEventListener("load", requestUpdate);
  update();

  $$("[data-scroll-to]").forEach((button) => {
    button.addEventListener("click", () => {
      const target = $(button.dataset.scrollTo);
      if (!target) return;
      target.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth", block: "start" });
    });
  });

  const board = sections.board;
  if (board && "IntersectionObserver" in window) {
    const boardObserver = new IntersectionObserver(
      (entries) => {
        root.classList.toggle("booking-open", entries.some((entry) => entry.isIntersecting));
      },
      { threshold: 0.18 }
    );
    boardObserver.observe(board);
  }
}

function boot() {
  splitDisplayTitles();
  initReveals();
  initScrollChrome();
  initBooking();

  const canvas = $("#flight");
  try {
    initFlight(canvas);
  } catch (error) {
    console.warn("The cloud scene could not start.", error);
    root.classList.remove("has-webgl");
  }

  const delay = reducedMotion.matches ? 80 : 900;
  window.setTimeout(() => {
    root.classList.add("ready");
  }, delay);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
