export const playfulCursor = document.querySelector<HTMLElement>("#playful-cursor");
const finePointer = window.matchMedia(
  "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
);
export const playfulCursorHue = Math.floor(Math.random() * 360);

if (playfulCursor && finePointer.matches && !window.matchMedia("(max-width: 600px)").matches) {
  const cursor = playfulCursor;
  let cursorX = 0;
  let cursorY = 0;
  let targetX = 0;
  let targetY = 0;
  let cursorFrame = 0;
  let cursorReady = false;

  cursor.style.setProperty("--cursor-hue", `${playfulCursorHue}`);
  document.documentElement.classList.add("has-playful-cursor");

  function movePlayfulCursor(): void {
    cursorFrame = 0;
    cursorX += (targetX - cursorX) * 0.42;
    cursorY += (targetY - cursorY) * 0.42;
    cursor.style.setProperty("--cursor-x", `${cursorX}px`);
    cursor.style.setProperty("--cursor-y", `${cursorY}px`);
    if (Math.abs(targetX - cursorX) > 0.4 || Math.abs(targetY - cursorY) > 0.4) {
      cursorFrame = requestAnimationFrame(movePlayfulCursor);
    }
  }

  document.addEventListener("pointermove", (event) => {
    targetX = event.clientX;
    targetY = event.clientY;
    if (!cursorReady) {
      cursorX = targetX;
      cursorY = targetY;
      cursorReady = true;
    }
    const target = event.target;
    const interactive = target instanceof Element
      && Boolean(target.closest("a, button, input, textarea, select, [role='button']"));
    cursor.classList.toggle("is-interactive", interactive);
    cursor.classList.add("is-visible");
    if (!cursorFrame) cursorFrame = requestAnimationFrame(movePlayfulCursor);
  }, { passive: true });

  document.addEventListener("pointerdown", () => cursor.classList.add("is-pressed"));
  document.addEventListener("pointerup", () => cursor.classList.remove("is-pressed"));
  window.addEventListener("pointerout", (event) => {
    if (!event.relatedTarget) cursor.classList.remove("is-visible");
  });
  window.addEventListener("blur", () => cursor.classList.remove("is-visible"));
}
