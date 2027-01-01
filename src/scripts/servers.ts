// --- Browser HTTP response-time checks (not ICMP ping) ---
// The /ping handler needs CORS headers on both VPSes.
const pingHosts = Array.from(
  document.querySelectorAll<HTMLElement>("[data-ping-dot]"),
  (dot) => dot.dataset.pingDot ?? "",
).filter(Boolean);
const serverSection = document.querySelector<HTMLElement>("#servers");
const pingRefresh = document.querySelector<HTMLButtonElement>("#refresh-pings");
const pingInFlight = new Set<string>();
const pingHistory = new Map<string, Array<number | null>>();
const pingValueTimers = new Map<string, number>();
let serverSectionVisible = false;
let pingInterval = 0;
let pingStartTimer = 0;
performance.setResourceTimingBufferSize(1000);

function transitionPingValue(host: string, label: HTMLElement, value: string): void {
  if (label.textContent === value) return;
  const currentTimer = pingValueTimers.get(host);
  if (currentTimer) window.clearTimeout(currentTimer);

  label.classList.add("is-blurred");
  pingValueTimers.set(host, window.setTimeout(() => {
    label.textContent = value;
    requestAnimationFrame(() => label.classList.remove("is-blurred"));
    pingValueTimers.delete(host);
  }, 150));
}

function renderPingMonitor(
  host: string,
  sample: number | null | undefined,
  status: "checking" | "online" | "offline",
): void {
  const monitor = document.querySelector<SVGElement>(`[data-ping-monitor="${host}"]`);
  const trace = document.querySelector<SVGPolylineElement>(`[data-ping-trace="${host}"]`);
  if (!monitor || !trace) return;

  const history = pingHistory.get(host) ?? [];
  if (sample !== undefined) {
    history.push(sample);
    if (history.length > 12) history.shift();
    pingHistory.set(host, history);
  }

  const slots = 12;
  const leadingSlots = slots - history.length;
  const points: string[] = [];
  for (let index = 0; index < slots; index += 1) {
    const x = index * 10;
    const latency = history[index - leadingSlots];
    if (index < leadingSlots || latency === null || latency === undefined) {
      points.push(`${x},16`, `${x + 10},16`);
      continue;
    }

    const amplitude = 4 + Math.min(latency, 250) / 250 * 7;
    points.push(
      `${x},16`,
      `${x + 2.5},16`,
      `${x + 3.5},${16 - amplitude}`,
      `${x + 4.5},${16 + amplitude * 0.65}`,
      `${x + 5.5},${16 - amplitude * 0.4}`,
      `${x + 7},16`,
      `${x + 10},16`,
    );
  }

  trace.setAttribute("points", points.join(" "));
  monitor.classList.toggle("is-checking", status === "checking");
  monitor.classList.toggle("is-online", status === "online");
  monitor.classList.toggle("is-offline", status === "offline");
}

async function requestPing(host: string): Promise<number> {
  const url = `https://${host}/ping?t=${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const startedAt = performance.now();
  const response = await fetch(url, {
    mode: "cors",
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  const body = (await response.text()).trim();
  const elapsed = performance.now() - startedAt;

  if (!response.ok || body !== "pong") {
    throw new Error(`Invalid health response (${response.status})`);
  }

  // requestStart is 0 unless the server sends Timing-Allow-Origin.
  const timing = performance.getEntriesByName(url, "resource")[0] as PerformanceResourceTiming | undefined;
  return timing && timing.requestStart > 0 && timing.responseStart >= timing.requestStart
    ? timing.responseStart - timing.requestStart
    : elapsed;
}

// The first request also pays for DNS, TCP and TLS, which can take several times
// longer than the ping itself. It only opens the connection; the fastest of the
// next three is the result, so a busy page can't inflate it either.
async function measureResponseTime(host: string): Promise<number> {
  await requestPing(host);
  let best = Infinity;
  for (let sample = 0; sample < 3; sample += 1) {
    best = Math.min(best, await requestPing(host));
  }
  return best;
}

async function pingServer(host: string): Promise<void> {
  if (!serverSectionVisible || pingInFlight.has(host)) return;
  pingInFlight.add(host);

  const label = document.querySelector<HTMLElement>(`[data-ping-label="${host}"]`);
  const state = document.querySelector<HTMLElement>(`[data-ping-state="${host}"]`);
  const dot = document.querySelector<HTMLElement>(`[data-ping-dot="${host}"]`);
  const checked = document.querySelector<HTMLElement>(`[data-ping-checked="${host}"]`);

  if (!label || !state || !dot || !checked) {
    pingInFlight.delete(host);
    return;
  }

  state.textContent = "Checking";
  dot.className = "ping-dot is-checking";
  renderPingMonitor(host, undefined, "checking");

  try {
    const elapsed = await measureResponseTime(host);

    transitionPingValue(host, label, `${elapsed.toFixed(1)} ms`);
    state.textContent = "Online";
    dot.className = "ping-dot is-online";
    checked.title = "Browser HTTP response check; not a full uptime guarantee.";
    renderPingMonitor(host, elapsed, "online");
  } catch (error) {
    transitionPingValue(host, label, "—");
    state.textContent = "Unavailable";
    checked.title = error instanceof Error
      ? `HTTP check failed: ${error.message}`
      : "HTTP check failed.";
    dot.className = "ping-dot is-offline";
    renderPingMonitor(host, null, "offline");
  } finally {
    const checkedAt = new Date();
    checked.textContent = `Last checked ${checkedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
    if (!checked.title) checked.title = "Browser HTTP response check; not a full uptime guarantee.";
    pingInFlight.delete(host);
  }
}

function pingAllServers(): void {
  if (!serverSectionVisible) return;
  pingHosts.forEach((host) => void pingServer(host));
}

pingRefresh?.addEventListener("click", () => {
  pingAllServers();
});

if (serverSection && "IntersectionObserver" in window) {
  const serverObserver = new IntersectionObserver(([entry]) => {
    serverSectionVisible = entry.isIntersecting;
    window.clearTimeout(pingStartTimer);
    if (serverSectionVisible) {
      // Let the page load and the scroll animation settle before measuring.
      pingStartTimer = window.setTimeout(pingAllServers, 600);
      if (!pingInterval) {
        pingInterval = window.setInterval(() => {
          if (serverSectionVisible && !document.hidden) pingAllServers();
        }, 20000);
      }
    }
  }, { threshold: 0.12 });
  serverObserver.observe(serverSection);
} else if (serverSection) {
  serverSectionVisible = true;
  pingAllServers();
  pingInterval = window.setInterval(pingAllServers, 20000);
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && serverSectionVisible) pingAllServers();
});

export {};
