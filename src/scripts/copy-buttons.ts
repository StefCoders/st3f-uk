import { copyText } from "./clipboard";

const status = document.querySelector<HTMLElement>("#copy-status");

document.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((button) => {
  const label = button.querySelector<HTMLElement>("[data-copy-label]");
  const original = label?.textContent ?? "";
  let timer = 0;

  button.addEventListener("click", async () => {
    const value = button.dataset.copy;
    if (!value) return;
    const message = (await copyText(value)) ? "Copied!" : "Copy failed";
    if (label) {
      label.textContent = message;
      label.classList.add("is-visible");
    }
    if (status) status.textContent = `${message} ${value}`;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (label) {
        label.textContent = original;
        label.classList.remove("is-visible");
      }
    }, 1600);
  });
});
