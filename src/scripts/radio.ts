// --- Radio player and station metadata ---
const nowPlayingUrl = "https://azura.st3f.uk/api/nowplaying";
const noTrack = "Track unavailable";

interface Station {
  slug: string;
  name: string;
  streamUrl: string;
  logo: HTMLImageElement;
}

const player = document.querySelector<HTMLElement>("#radio-player");
const audio = document.querySelector<HTMLAudioElement>("#player-audio");
const nameLabel = document.querySelector<HTMLElement>("#player-name");
const trackLabel = document.querySelector<HTMLElement>("#player-track");
const status = document.querySelector<HTMLElement>("#player-status");
const toggle = document.querySelector<HTMLButtonElement>("#player-toggle");
const switchButton = document.querySelector<HTMLButtonElement>("#player-switch");
const playButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-play-station]"));
const radioSection = document.querySelector<HTMLElement>("#radio");
const mediaSession = "mediaSession" in navigator ? navigator.mediaSession : null;

const stations: Station[] = Array.from(
  document.querySelectorAll<HTMLImageElement>("[data-player-logo]"),
).map((logo) => ({
  slug: logo.dataset.playerLogo ?? "",
  name: logo.dataset.name ?? "",
  streamUrl: logo.dataset.streamUrl ?? "",
  logo,
}));

const tracks = new Map<string, string>();
let current: Station | undefined = stations[0];
let playbackError = "";
let sectionVisible = false;
let metadataActive = false;
let metadataInFlight = false;
let metadataInterval = 0;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : null;
}

function readText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isPlaying(): boolean {
  return Boolean(audio && !audio.paused);
}

function renderPlayer(): void {
  if (!current) return;
  const playing = isPlaying();
  const track = tracks.get(current.slug);
  const title = track && track !== noTrack ? track : "Live radio";

  stations.forEach((station) => { station.logo.hidden = station !== current; });
  if (nameLabel) nameLabel.textContent = current.name;
  if (trackLabel) trackLabel.textContent = playbackError || title;
  toggle?.classList.toggle("is-playing", playing);
  toggle?.setAttribute("aria-label", `${playing ? "Pause" : "Play"} ${current.name}`);

  playButtons.forEach((button) => {
    const active = playing && button.dataset.playStation === current?.slug;
    button.classList.toggle("is-playing", active);
    button.setAttribute("aria-label", `${active ? "Pause" : "Play"} ${button.dataset.stationName}`);
  });

  if (!mediaSession) return;
  mediaSession.playbackState = playing ? "playing" : "paused";
  if (typeof MediaMetadata !== "undefined") {
    mediaSession.metadata = new MediaMetadata({
      title,
      artist: current.name,
      album: "st3f Radio",
      artwork: [{ src: current.logo.src }],
    });
  }
}

async function play(station: Station): Promise<void> {
  if (!audio) return;
  current = station;
  playbackError = "";
  if (player) player.hidden = false;
  document.documentElement.classList.add("has-player");

  // Assigning the source again also rejoins the live stream after a pause.
  audio.src = station.streamUrl;
  try {
    await audio.play();
  } catch (error) {
    // Switching station aborts the previous request; that is not a failure.
    if (error instanceof DOMException && error.name === "AbortError") return;
    playbackError = error instanceof DOMException && error.name === "NotAllowedError"
      ? "Playback was blocked. Press play to start the stream."
      : "This stream is unavailable right now.";
    renderPlayer();
    if (status) status.textContent = playbackError;
  }
}

function toggleStation(station: Station | undefined): void {
  if (!station) return;
  if (isPlaying() && station === current) audio?.pause();
  else void play(station);
}

playButtons.forEach((button) => {
  button.addEventListener("click", () => {
    toggleStation(stations.find((station) => station.slug === button.dataset.playStation));
  });
});
toggle?.addEventListener("click", () => toggleStation(current));
switchButton?.addEventListener("click", () => {
  if (!current) return;
  const next = stations[(stations.indexOf(current) + 1) % stations.length];
  if (!next) return;
  if (isPlaying()) {
    void play(next);
  } else {
    current = next;
    playbackError = "";
    renderPlayer();
  }
});

audio?.addEventListener("play", () => {
  renderPlayer();
  if (status) status.textContent = `Playing ${current?.name}.`;
  updateMetadataPolling();
});
audio?.addEventListener("pause", () => {
  renderPlayer();
  updateMetadataPolling();
});

if (mediaSession) {
  mediaSession.setActionHandler("play", () => { if (current) void play(current); });
  mediaSession.setActionHandler("pause", () => audio?.pause());
}

function setTrack(slug: string, track: string): void {
  tracks.set(slug, track);
  const element = document.querySelector<HTMLElement>(`[data-now-playing-track="${slug}"]`);
  if (element && element.textContent !== track) element.textContent = track;
}

async function refreshNowPlaying(): Promise<void> {
  if (!metadataActive || metadataInFlight || document.hidden) return;
  metadataInFlight = true;
  const latest = new Map<string, string>();

  try {
    const response = await fetch(nowPlayingUrl, { cache: "no-store", signal: AbortSignal.timeout(7000) });
    if (!response.ok) throw new Error(`Now-playing request failed (${response.status})`);
    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) throw new Error("Now-playing response was not a station list");

    payload.forEach((value: unknown) => {
      const entry = asRecord(value);
      const slug = readText(asRecord(entry?.station)?.shortcode);
      const song = asRecord(asRecord(entry?.now_playing)?.song);
      const title = readText(song?.title) || readText(song?.text);
      const artist = readText(song?.artist);
      if (slug) latest.set(slug, artist && title ? `${artist} - ${title}` : title || artist || noTrack);
    });
  } catch {
    // Every station falls back to "Track unavailable" below.
  } finally {
    metadataInFlight = false;
  }

  stations.forEach(({ slug }) => setTrack(slug, latest.get(slug) ?? noTrack));
  renderPlayer();
}

// Only poll while the tracks are on screen or something is playing.
function updateMetadataPolling(): void {
  const active = sectionVisible || isPlaying();
  if (active === metadataActive) return;
  metadataActive = active;
  window.clearInterval(metadataInterval);
  if (active) {
    void refreshNowPlaying();
    metadataInterval = window.setInterval(() => { void refreshNowPlaying(); }, 30000);
  }
}

if (radioSection) {
  new IntersectionObserver(([entry]) => {
    sectionVisible = Boolean(entry?.isIntersecting);
    updateMetadataPolling();
  }, { threshold: 0.12 }).observe(radioSection);
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void refreshNowPlaying();
});

export {};
