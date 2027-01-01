import { copyText } from "./clipboard";

const status = document.querySelector<HTMLElement>("#project-share-status");

function setStatus(message: string): void {
  if (status) status.textContent = message;
}

// Uses the system share sheet where there is one, otherwise copies the link.
document.querySelectorAll<HTMLButtonElement>("[data-project-share]").forEach((button) => {
  button.addEventListener("click", async () => {
    const title = button.dataset.projectShare;
    const url = button.dataset.projectUrl;
    if (!title || !url) return;

    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        setStatus(`Shared ${title}.`);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setStatus(`Could not share ${title}.`);
      }
      return;
    }

    setStatus((await copyText(url)) ? `Copied ${title} link.` : `Could not copy the ${title} link.`);
  });
});
