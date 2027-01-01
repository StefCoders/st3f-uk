import { playfulCursor, playfulCursorHue } from "./cursor";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// --- Playful, pointer-reactive hero blobs ---
const hero = document.querySelector<HTMLElement>("#hero");
const heroBlobs = Array.from(document.querySelectorAll<HTMLElement>(".hero-blob"));

if (hero) {
  let typedSequence = "";
  let easterEggTimer = 0;

  function activateHeroEasterEgg(): void {
    const hue = Math.floor(Math.random() * 360);
    hero!.style.setProperty("--easter-hue", `${hue}deg`);
    hero!.classList.add("is-easter-egg");
    playfulCursor?.style.setProperty("--cursor-hue", `${hue}`);
    window.clearTimeout(easterEggTimer);
    easterEggTimer = window.setTimeout(() => {
      hero!.classList.remove("is-easter-egg");
      hero!.style.removeProperty("--easter-hue");
      playfulCursor?.style.setProperty("--cursor-hue", `${playfulCursorHue}`);
    }, 6500);
  }

  window.addEventListener("keydown", (event) => {
    const target = event.target;
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      (target instanceof HTMLElement &&
        (target.isContentEditable || target.matches("input, textarea, select")))
    ) {
      typedSequence = "";
      return;
    }

    if (event.key.length !== 1) return;
    typedSequence = `${typedSequence}${event.key.toLowerCase()}`.slice(-4);
    if (typedSequence === "st3f") {
      typedSequence = "";
      activateHeroEasterEgg();
    }
  });

  hero.addEventListener("click", (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest("#wordmark-fallback, #wordmark-field")) {
      activateHeroEasterEgg();
    }
  });
}

if (hero && heroBlobs.length && !reduceMotion.matches) {
  type BlobMotion = {
    element: HTMLElement;
    x: number;
    y: number;
    scale: number;
    rotation: number;
    direction: number;
    phase: number;
    speed: number;
    driftX: number;
    driftY: number;
    driftScale: number;
    driftRotation: number;
  };

  const blobs: BlobMotion[] = heroBlobs.map((element, index) => ({
    element,
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    direction: index % 2 === 0 ? 1 : -1,
    phase: Math.random() * Math.PI * 2,
    speed: 0.00012 + Math.random() * 0.00007,
    driftX: 35 + Math.random() * 40,
    driftY: 24 + Math.random() * 28,
    driftScale: 0.035 + Math.random() * 0.035,
    driftRotation: 5 + Math.random() * 7,
  }));

  let pointerX = 0;
  let pointerY = 0;
  let keyboardX = 0;
  let keyboardY = 0;
  let activityPulse = 0;
  let heroVisible = false;
  let blobFrame = 0;
  let previousBlobTime = 0;

  function stopBlobMotion(): void {
    if (!blobFrame) return;
    cancelAnimationFrame(blobFrame);
    blobFrame = 0;
    previousBlobTime = 0;
  }

  function animateBlobs(time: number): void {
    blobFrame = 0;
    if (!heroVisible || document.hidden) return;

    const delta = previousBlobTime ? Math.min(time - previousBlobTime, 50) : 16;
    previousBlobTime = time;
    const blend = 1 - Math.exp(-delta * 0.0022);
    const activityFade = Math.exp(-delta * 0.003);
    keyboardX *= activityFade;
    keyboardY *= activityFade;
    activityPulse *= activityFade;

    blobs.forEach((blob) => {
      const driftTime = time * blob.speed;
      const targetX = Math.sin(driftTime + blob.phase) * blob.driftX
        + pointerX * 16 * blob.direction
        + keyboardX * 28 * blob.direction + activityPulse * 8 * blob.direction;
      const targetY = Math.cos(driftTime * 0.73 + blob.phase * 1.4) * blob.driftY
        + pointerY * 14 * blob.direction
        + keyboardY * 24 * blob.direction + activityPulse * 5 * blob.direction;
      const targetScale = 1 + Math.sin(driftTime * 0.82 + blob.phase) * blob.driftScale
        + activityPulse * 0.04;
      const targetRotation = Math.sin(driftTime * 0.61 + blob.phase) * blob.driftRotation;
      blob.x += (targetX - blob.x) * blend;
      blob.y += (targetY - blob.y) * blend;
      blob.scale += (targetScale - blob.scale) * blend;
      blob.rotation += (targetRotation - blob.rotation) * blend;
      blob.element.style.transform =
        `translate3d(${blob.x}px, ${blob.y}px, 0) scale(${blob.scale}) rotate(${blob.rotation}deg)`;
    });

    blobFrame = requestAnimationFrame(animateBlobs);
  }

  function startBlobMotion(): void {
    if (!heroVisible || document.hidden || blobFrame) return;
    blobFrame = requestAnimationFrame(animateBlobs);
  }

  hero.addEventListener("pointermove", (event) => {
    const bounds = hero.getBoundingClientRect();
    pointerX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
    pointerY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
    activityPulse = Math.max(activityPulse, 0.08);
  }, { passive: true });

  hero.addEventListener("pointerleave", () => {
    pointerX = 0;
    pointerY = 0;
  });

  window.addEventListener("keydown", (event) => {
    if (!heroVisible || document.hidden) return;
    keyboardX = event.key === "ArrowLeft"
      ? -1
      : event.key === "ArrowRight"
        ? 1
        : (Math.random() - 0.5) * 1.4;
    keyboardY = event.key === "ArrowUp"
      ? -1
      : event.key === "ArrowDown"
        ? 1
        : (Math.random() - 0.5) * 1.4;
    activityPulse = 1;
    startBlobMotion();
  });

  window.addEventListener("pointerdown", () => {
    if (!heroVisible) return;
    activityPulse = Math.max(activityPulse, 0.45);
    startBlobMotion();
  }, { passive: true });

  window.addEventListener("scroll", () => {
    if (heroVisible) activityPulse = Math.max(activityPulse, 0.2);
  }, { passive: true });

  if ("IntersectionObserver" in window) {
    const heroObserver = new IntersectionObserver(([entry]) => {
      heroVisible = entry.isIntersecting;
      if (heroVisible) startBlobMotion();
      else stopBlobMotion();
    }, { threshold: 0.05 });
    heroObserver.observe(hero);
  } else {
    heroVisible = true;
    startBlobMotion();
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopBlobMotion();
    else startBlobMotion();
  });
}
