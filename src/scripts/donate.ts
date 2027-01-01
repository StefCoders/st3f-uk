import { copyText } from "./clipboard";

// --- Donation panel animation ---
const donateToggle = document.querySelector<HTMLButtonElement>("#donate-toggle");
const donateClose = document.querySelector<HTMLButtonElement>("#donate-close");
export const donatePanel = document.querySelector<HTMLElement>("#donate-panel");
const donateBackdrop = document.querySelector<HTMLElement>("#donate-backdrop");
const walletButtonLabel = document.querySelector<HTMLElement>("#wallet-button-label");
const genericWalletIcon = document.querySelector<SVGElement>("#wallet-icon-generic");
const walletProviderIcon = document.querySelector<HTMLImageElement>("#wallet-icon-provider");

type EthereumProvider = {
  isMetaMask?: boolean;
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

type Eip6963ProviderInfo = {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
};

type Eip6963Announcement = {
  info: Eip6963ProviderInfo;
  provider: EthereumProvider;
};

const announcedProviders: Eip6963Announcement[] = [];
let walletDiscoveryStarted = false;

function getEthereumProvider(): EthereumProvider | undefined {
  return (window as Window & { ethereum?: EthereumProvider }).ethereum;
}

function updateWalletButton(): void {
  const injectedProvider = getEthereumProvider();
  const announcement = announcedProviders.find(({ provider }) => provider === injectedProvider)
    ?? (injectedProvider?.isMetaMask
      ? announcedProviders.find(({ info }) => info.rdns.toLowerCase() === "io.metamask")
      : undefined);
  const providerIcon = announcement?.info.icon;
  const hasProviderIcon = Boolean(providerIcon?.startsWith("data:image/svg+xml"));
  const providerName = hasProviderIcon ? announcement?.info.name : undefined;

  if (walletButtonLabel) {
    walletButtonLabel.textContent = providerName
      ? `Continue with ${providerName}`
      : "Continue with wallet";
  }
  genericWalletIcon?.classList.toggle("hidden", hasProviderIcon);
  walletProviderIcon?.classList.toggle("hidden", !hasProviderIcon);
  if (walletProviderIcon) {
    if (hasProviderIcon && providerIcon) walletProviderIcon.src = providerIcon;
    else walletProviderIcon.removeAttribute("src");
  }
}

function startWalletDiscovery(): void {
  if (walletDiscoveryStarted) return;
  walletDiscoveryStarted = true;

  window.addEventListener("eip6963:announceProvider", (event) => {
    const announcement = (event as CustomEvent<Eip6963Announcement>).detail;
    if (
      !announcement?.provider ||
      !announcement.info?.uuid ||
      !announcement.info.name ||
      !announcement.info.rdns ||
      !announcement.info.icon?.startsWith("data:image/svg+xml")
    ) return;
    if (!announcedProviders.some(({ info }) => info.uuid === announcement.info.uuid)) {
      announcedProviders.push(announcement);
    }
    updateWalletButton();
  });

  updateWalletButton();
  window.addEventListener("ethereum#initialized", () => {
    updateWalletButton();
    window.dispatchEvent(new Event("eip6963:requestProvider"));
  }, { once: true });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
}

export let donateOpen = false;
let donateBusy = false;

// The wordmark particles move out of the panel's way.
function announceDonatePanel(open: boolean): void {
  document.dispatchEvent(new CustomEvent("donate-panel", { detail: open }));
}

// Stripe is only needed once someone opens the panel.
let stripeRequested = false;
function loadStripeButton(): void {
  if (stripeRequested) return;
  stripeRequested = true;
  const script = document.createElement("script");
  script.src = "https://js.stripe.com/v3/buy-button.js";
  script.async = true;
  document.head.appendChild(script);
}

let panelAnimation: Animation | null = null;

function setDonateBackdrop(open: boolean): void {
  if (!donateBackdrop) return;
  if (open) {
    donateBackdrop.style.visibility = "visible";
    requestAnimationFrame(() => { donateBackdrop.style.opacity = "1"; });
  } else {
    donateBackdrop.style.opacity = "0";
    window.setTimeout(() => {
      if (!donateOpen) donateBackdrop.style.visibility = "hidden";
    }, 320);
  }
}

function positionDonatePanel(): void {
  if (!donatePanel) return;

  donatePanel.style.visibility = "visible";
  const rect = donatePanel.getBoundingClientRect();
  const left = Math.max(14, (window.innerWidth - rect.width) / 2);
  const top = Math.max(
    14,
    Math.min((window.innerHeight - rect.height) / 2, window.innerHeight - rect.height - 14),
  );

  donatePanel.style.left = `${left}px`;
  donatePanel.style.top = `${top}px`;
}

async function runDonateAnimation(opening: boolean): Promise<void> {
  if (!donatePanel || !donateToggle) return;

  positionDonatePanel();
  announceDonatePanel(opening);

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    donatePanel.style.opacity = opening ? "1" : "0";
    return;
  }

  const frames: Keyframe[] = opening
    ? [
        { opacity: 0, boxShadow: "0 10px 30px rgba(0,0,0,.12)" },
        { opacity: 1, boxShadow: "0 30px 90px rgba(0,0,0,.68)" },
      ]
    : [
        { opacity: 1, boxShadow: "0 30px 90px rgba(0,0,0,.68)" },
        { opacity: 0, boxShadow: "0 10px 30px rgba(0,0,0,.12)" },
      ];

  donatePanel.style.visibility = "visible";
  donatePanel.style.willChange = "opacity, box-shadow";

  try {
    panelAnimation?.cancel();
    panelAnimation = donatePanel.animate(frames, {
      duration: opening ? 260 : 180,
      easing: "ease-out",
      fill: "both",
    });

    await panelAnimation.finished;
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) throw error;
  } finally {
    panelAnimation?.cancel();
    panelAnimation = null;
    donatePanel.style.willChange = "";
  }
}

async function openDonate(): Promise<void> {
  if (donateBusy || donateOpen || !donatePanel || !donateToggle) return;

  loadStripeButton();
  startWalletDiscovery();
  void loadEthPrice();
  donateBusy = true;
  donateOpen = true;

  donatePanel.inert = true;
  donatePanel.setAttribute("aria-hidden", "false");
  donatePanel.style.visibility = "visible";
  donatePanel.style.pointerEvents = "none";
  setDonateBackdrop(true);

  donateToggle.setAttribute("aria-expanded", "true");

  try {
    await runDonateAnimation(true);
  } finally {
    donatePanel.style.opacity = "1";
    donatePanel.style.pointerEvents = "auto";
    donatePanel.inert = false;
    donateClose?.focus({ preventScroll: true });
    donateBusy = false;
  }
}

async function closeDonate(): Promise<void> {
  if (donateBusy || !donateOpen || !donatePanel || !donateToggle) return;

  donateBusy = true;
  donateOpen = false;
  setDonateBackdrop(false);

  donatePanel.style.pointerEvents = "none";
  donatePanel.inert = true;
  donatePanel.setAttribute("aria-hidden", "true");

  donateToggle.setAttribute("aria-expanded", "false");

  try {
    await runDonateAnimation(false);
  } finally {
    donatePanel.style.visibility = "hidden";
    donatePanel.style.opacity = "0";
    donateToggle.focus({ preventScroll: true });
    donateBusy = false;
  }
}

donateToggle?.addEventListener("click", () => {
  if (donateOpen) void closeDonate();
  else void openDonate();
});

donateClose?.addEventListener("click", () => void closeDonate());

document.addEventListener("keydown", (event) => {
  if (!donateOpen || !donatePanel) return;
  if (event.key === "Escape") {
    void closeDonate();
    return;
  }
  if (event.key !== "Tab") return;

  const focusable = Array.from(donatePanel.querySelectorAll<HTMLElement>(
    "button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex='-1'])",
  ));
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first || !last) return;

  if (!donatePanel.contains(document.activeElement)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  } else if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

document.addEventListener("pointerdown", (event) => {
  if (
    donateOpen &&
    event.target instanceof Node &&
    !donatePanel?.contains(event.target) &&
    !donateToggle?.contains(event.target)
  ) {
    void closeDonate();
  }
});

window.addEventListener("resize", () => {
  if (!donateOpen || donateBusy || !donatePanel) return;
  positionDonatePanel();
  announceDonatePanel(true);
});

// --- Donation amount and conversion rate ---
const amountButtons = document.querySelectorAll<HTMLButtonElement>(".amount-option");
const customAmountInput = document.querySelector<HTMLInputElement>("#custom-amount");
const donateStatus = document.querySelector<HTMLElement>("#donate-status");
const sendDonation = document.querySelector<HTMLButtonElement>("#send-donation");
const walletAddressDisplay = document.querySelector<HTMLElement>("#wallet-address-display");
const copyWalletAddress = document.querySelector<HTMLButtonElement>("#copy-wallet-address");
const walletAddress = "0xeEF6CDF25ddCe70b7bF529111913047e7F5Fb999";
if (walletAddressDisplay) walletAddressDisplay.textContent = walletAddress;

copyWalletAddress?.addEventListener("click", async () => {
  const copied = await copyText(walletAddress);
  if (donateStatus) {
    donateStatus.textContent = copied
      ? "Ethereum wallet address copied."
      : "Unable to copy the address. Select it above to copy manually.";
  }
});

let selectedAmount = 5;
let ethPrice = 0;
let ethPriceLoading = false;

function setAmount(amount: number, custom = false): void {
  selectedAmount = amount;
  if (!custom && customAmountInput) {
    customAmountInput.value = "";
    customAmountInput.setAttribute("aria-invalid", "false");
  }
  if (donateStatus) donateStatus.textContent = "";

  amountButtons.forEach((button) => {
    const selected = !custom && Number(button.dataset.amount) === amount;
    button.classList.toggle("border-[#9aacc8]", selected);
    button.classList.toggle("bg-[#dce6f5]", selected);
    button.classList.toggle("text-[#0b101a]", selected);
    button.classList.toggle("shadow-[0_8px_24px_rgba(154,172,200,.16)]", selected);
    button.classList.toggle("border-white/10", !selected);
    button.classList.toggle("bg-white/[0.035]", !selected);
    button.classList.toggle("text-white/80", !selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

amountButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const amount = Number(button.dataset.amount);
    if (Number.isFinite(amount)) setAmount(amount);
  });
});

customAmountInput?.addEventListener("input", () => {
  const value = customAmountInput.value.trim();
  const amount = Number(value);
  const valid = value !== "" && Number.isFinite(amount) && customAmountInput.validity.valid;
  customAmountInput.setAttribute("aria-invalid", String(value !== "" && !valid));

  if (!valid) {
    setAmount(0, true);
    if (value && donateStatus) donateStatus.textContent = "Enter $1–$1,000, up to two decimal places.";
    return;
  }

  setAmount(amount, true);
});

async function loadEthPrice(): Promise<void> {
  if (ethPriceLoading || ethPrice) return;
  ethPriceLoading = true;
  try {
    if (donateStatus) donateStatus.textContent = "Loading exchange rate…";
    const response = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd",
      { signal: AbortSignal.timeout(7000), cache: "no-store" },
    );
    if (!response.ok) throw new Error("Rate unavailable");
    const data = await response.json() as { ethereum?: { usd?: number } };
    ethPrice = Number(data?.ethereum?.usd);
    if (!Number.isFinite(ethPrice) || ethPrice <= 0) throw new Error("Invalid rate");
  } catch {
    ethPrice = 0;
    if (donateStatus) donateStatus.textContent = "Exchange rate unavailable.";
  } finally {
    ethPriceLoading = false;
  }
}

// Explicit user click only. No transaction is sent automatically.
sendDonation?.addEventListener("click", async () => {
  if (selectedAmount < 1 || selectedAmount > 1000) {
    if (donateStatus) donateStatus.textContent = "Enter $1–$1,000, up to two decimal places.";
    return;
  }
  const ethereum = getEthereumProvider();

  if (!ethereum) {
    if (donateStatus) donateStatus.textContent = "No compatible wallet detected.";
    return;
  }
  if (!ethPrice) {
    if (donateStatus) donateStatus.textContent = "The exchange rate is unavailable. Try again shortly.";
    return;
  }

  try {
    if (donateStatus) donateStatus.textContent = "Confirm the connection in your wallet.";
    const accounts = await ethereum.request({ method: "eth_requestAccounts" }) as string[];
    if (!accounts?.[0]) throw new Error("No wallet account selected.");

    const chainId = await ethereum.request({ method: "eth_chainId" });
    if (chainId !== "0x1") {
      if (donateStatus) donateStatus.textContent = "Switch to Ethereum Mainnet in your wallet.";
      return;
    }

    const ethAmount = (selectedAmount / ethPrice).toFixed(8);
    const [whole, fraction = ""] = ethAmount.split(".");
    const wei = BigInt(whole) * 1000000000000000000n
      + BigInt(fraction.padEnd(18, "0").slice(0, 18));
    const value = `0x${wei.toString(16)}`;

    if (donateStatus) donateStatus.textContent = "Review and confirm in your wallet.";
    await ethereum.request({
      method: "eth_sendTransaction",
      params: [{ from: accounts[0], to: walletAddress, value }],
    });
    if (donateStatus) donateStatus.textContent = "Transaction submitted. Thank you.";
  } catch (error) {
    const providerError = error as { code?: number; message?: string };
    const message = providerError.code === 4001
      ? "Wallet request rejected."
      : providerError.message || "Transaction cancelled or failed.";
    if (donateStatus) donateStatus.textContent = message.slice(0, 120);
  }
});

// The About page links here with /#donate.
if (window.location.hash === "#donate") void openDonate();
