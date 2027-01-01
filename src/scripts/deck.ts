import { donateOpen, donatePanel } from "./donate";

// --- Desktop scroll drives a horizontal, pinned three-panel deck ---
const deck = document.querySelector<HTMLElement>("#journey");
const deckPin = document.querySelector<HTMLElement>("#deck-pin");
const deckTrack = document.querySelector<HTMLElement>("#deck-track");
const deckPanels = Array.from(document.querySelectorAll<HTMLElement>(".deck-panel"));
const navItems = Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-nav]"));
const sectionTargets = new Map<string, HTMLElement | null>([
  ["home", document.querySelector<HTMLElement>("#hero")],
  ["radio", document.querySelector<HTMLElement>("#radio")],
  ["projects", document.querySelector<HTMLElement>("#projects")],
  ["servers", document.querySelector<HTMLElement>("#servers")],
  ["contact", document.querySelector<HTMLElement>("#contact")],
]);

const desktopMode = window.matchMedia(
  "(min-width: 1024px) and (min-height: 720px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
);

let deckRaf = 0;
let wheelLocked = false;
let deckScrollGeneration = 0;
let deckScrollOwner = 0;
let savedScrollBehavior: string | null = null;
let activeDeckIndex = 0;

function getDeckMetrics() {
  if (!deck || !deckTrack || !deckPin) return null;
  const start = deck.getBoundingClientRect().top + window.scrollY;
  const range = Math.max(1, deck.offsetHeight - window.innerHeight);
  return { start, range };
}

function updateNavState(): void {
  const centerX = window.innerWidth / 2;
  const centerY = window.innerHeight / 2;
  const activeSection = Array.from(sectionTargets.entries()).find(([, section]) => {
    if (!section) return false;
    const bounds = section.getBoundingClientRect();
    return bounds.left <= centerX && bounds.right >= centerX
      && bounds.top <= centerY && bounds.bottom >= centerY;
  });
  const activeKey = activeSection?.[0] ?? "home";

  navItems.forEach((item) => {
    if (item.dataset.nav === activeKey) item.setAttribute("aria-current", "location");
    else item.removeAttribute("aria-current");
  });
}

function updateDeck(): void {
  deckRaf = 0;
  if (!desktopMode.matches || !deck || !deckTrack || !deckPin) {
    updateNavState();
    return;
  }

  const metrics = getDeckMetrics();
  if (!metrics) return;

  const progress = Math.max(
    0,
    Math.min(1, (window.scrollY - metrics.start) / metrics.range),
  );
  const maxShift = deckPanels.length - 1;
  const shift = progress * maxShift;

  deckTrack.style.transform = `translate3d(${-shift * 100}vw, 0, 0)`;

  const nextIndex = Math.min(maxShift, Math.round(shift));
  if (nextIndex !== activeDeckIndex) {
    activeDeckIndex = nextIndex;
    deckPanels.forEach((panel, index) => {
      panel.classList.toggle("panel-active", index === activeDeckIndex);
    });
  }

  updateNavState();
}

function requestDeckUpdate(): void {
  if (!deckRaf) deckRaf = requestAnimationFrame(updateDeck);
}

function animateDeckScroll(target: number): Promise<void> {
  return new Promise((resolve) => {
    const generation = ++deckScrollGeneration;
    const start = window.scrollY;
    const startTime = performance.now();
    if (savedScrollBehavior === null) {
      savedScrollBehavior = document.documentElement.style.scrollBehavior;
    }
    document.documentElement.style.scrollBehavior = "auto";

    function step(time: number): void {
      if (generation !== deckScrollGeneration) {
        resolve();
        return;
      }

      const progress = Math.min((time - startTime) / 800, 1);
      const eased = 0.5 - Math.cos(progress * Math.PI) / 2;
      window.scrollTo(0, start + (target - start) * eased);

      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        document.documentElement.style.scrollBehavior = savedScrollBehavior ?? "";
        savedScrollBehavior = null;
        resolve();
      }
    }

    requestAnimationFrame(step);
  });
}

function startDeckScroll(target: number): void {
  const owner = ++deckScrollOwner;
  wheelLocked = true;
  void animateDeckScroll(target).finally(() => {
    if (owner === deckScrollOwner) wheelLocked = false;
  });
}

function configureDeck(): void {
  if (!deck || !deckPin || !deckTrack) return;

  if (desktopMode.matches) {
    deck.style.height = `${deckPanels.length * window.innerHeight}px`;
    deckPin.style.position = "sticky";
    deckPin.style.top = "0";
    deckPin.style.height = `${window.innerHeight}px`;
    deckPin.style.overflow = "hidden";
    deckTrack.style.display = "flex";
    deckTrack.style.flexDirection = "row";
    deckTrack.style.width = `${deckPanels.length * 100}vw`;
    deckTrack.style.height = "100%";
    deckPanels.forEach((panel) => {
      panel.style.width = "100vw";
      panel.style.height = "100%";
      panel.style.minHeight = "0";
    });
    requestDeckUpdate();
  } else {
    deck.style.height = "auto";
    deckPin.style.position = "relative";
    deckPin.style.top = "auto";
    deckPin.style.height = "auto";
    deckPin.style.overflow = "visible";
    deckTrack.style.display = "flex";
    deckTrack.style.flexDirection = "column";
    deckTrack.style.width = "100%";
    deckTrack.style.height = "auto";
    deckTrack.style.transform = "none";
    deckPanels.forEach((panel) => {
      panel.style.width = "100%";
      panel.style.height = "auto";
      panel.style.minHeight = "84svh";
    });
  }

  requestDeckUpdate();
}

window.addEventListener("scroll", requestDeckUpdate, { passive: true });
window.addEventListener("resize", configureDeck);
desktopMode.addEventListener("change", configureDeck);
configureDeck();

function getSectionScrollTop(key: string): number | null {
  const section = sectionTargets.get(key);
  if (!section) return null;
  if (key === "home") return 0;
  const panelIndex = deckPanels.indexOf(section);
  if (panelIndex < 0) return section.getBoundingClientRect().top + window.scrollY;
  const metrics = getDeckMetrics();
  return metrics ? metrics.start + panelIndex * window.innerHeight : null;
}

function navigateToSection(key: string): void {
  const section = sectionTargets.get(key);
  if (!section) return;

  if (desktopMode.matches) {
    const target = getSectionScrollTop(key);
    if (target !== null) startDeckScroll(target);
    return;
  }

  section.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    block: "start",
  });
}

navItems.forEach((item) => {
  item.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const key = item.dataset.nav;
    if (!key) return;
    event.preventDefault();
    navigateToSection(key);
    history.replaceState(null, "", key === "home" ? "/" : `#${key}`);
  });
});

// The pinned deck moves sideways, so the browser can't scroll to /#projects by itself.
const initialKey = window.location.hash.slice(1);
if (desktopMode.matches && initialKey !== "home" && sectionTargets.has(initialKey)) {
  const jump = (): void => {
    const target = getSectionScrollTop(initialKey);
    if (target !== null) window.scrollTo({ top: target, behavior: "instant" });
  };
  jump();
  window.addEventListener("load", jump, { once: true });
}

// Hash links and focus can make the browser scroll the clipped deck sideways on top
// of its own transform, which shows the wrong panel.
deckPin?.addEventListener("scroll", () => {
  if (deckPin.scrollLeft === 0) return;
  deckPin.scrollLeft = 0;
  requestDeckUpdate();
}, { passive: true });

// Tabbing into an off-screen panel brings that panel into view.
deckTrack?.addEventListener("focusin", (event) => {
  if (!desktopMode.matches || !(event.target instanceof Element)) return;
  const index = deckPanels.findIndex((panel) => panel.contains(event.target as Element));
  if (index >= 0 && index !== activeDeckIndex && !wheelLocked) {
    const target = getSectionScrollTop(deckPanels[index]!.id);
    if (target !== null) startDeckScroll(target);
  }
});

// One deliberate wheel gesture advances one full scene. At the last scene
// normal document scrolling continues down to Contact.
let wheelTimer = 0;
let wheelDistance = 0;

window.addEventListener("wheel", (event) => {
  if (!desktopMode.matches || !deck || !event.cancelable) return;
  if (donateOpen && donatePanel?.contains(event.target as Node)) return;

  const metrics = getDeckMetrics();
  if (!metrics) return;

  const deckStart = metrics.start;
  const deckEnd = deckStart + metrics.range;
  if (window.scrollY < deckStart - 3 || window.scrollY > deckEnd + 3) return;

  const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX)
    ? event.deltaY
    : event.deltaX;
  if (!delta) return;

  const progress = Math.max(0, Math.min(1, (window.scrollY - deckStart) / metrics.range));
  const scene = Math.round(progress * (deckPanels.length - 1));
  const direction = Math.sign(delta);

  // At the two ends, let the browser naturally enter the hero or Contact.
  const canMove = (direction > 0 && scene < deckPanels.length - 1)
    || (direction < 0 && scene > 0);
  if (!canMove) return;

  // While a snap is moving, consume the rest of that wheel gesture rather
  // than letting inertial trackpad events leak into the document scroll.
  event.preventDefault();
  if (wheelLocked) return;

  wheelDistance += delta;
  window.clearTimeout(wheelTimer);
  wheelTimer = window.setTimeout(() => { wheelDistance = 0; }, 220);
  if (Math.abs(wheelDistance) < 48) return;

  const next = Math.max(0, Math.min(deckPanels.length - 1, scene + direction));
  wheelDistance = 0;
  startDeckScroll(deckStart + next * window.innerHeight);
}, { passive: false });
