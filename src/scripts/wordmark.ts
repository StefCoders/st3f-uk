import { donatePanel } from "./donate";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function getParticleStep(width: number): number {
  return width < 600 ? 5 : 7;
}

// --- Particle wordmark ---
const canvas = document.querySelector<HTMLCanvasElement>("#wordmark-field");
const fallback = document.querySelector<HTMLElement>("#wordmark-fallback");
const tiltToggle = document.querySelector<HTMLButtonElement>("#tilt-toggle");
const tiltLabel = document.querySelector<HTMLElement>("#tilt-label");
const tiltStatus = document.querySelector<HTMLElement>("#tilt-status");

if (tiltToggle && reduceMotion.matches) {
  tiltToggle.classList.add("hidden");
}

if (canvas && fallback && !reduceMotion.matches) {
  const context = canvas.getContext("2d", { alpha: true });
  const source = document.createElement("canvas");
  const sourceContext = source.getContext("2d", { willReadFrequently: true });

  if (context && sourceContext) {
    type Particle = {
      x: number; y: number; ox: number; oy: number;
      vx: number; vy: number; size: number; phase: number;
    };

    let width = 0;
    let height = 0;
    let ratio = 1;
    let particles: Particle[] = [];
    let animationFrame = 0;
    let previousTime = 0;
    let tiltX = 0;
    let tiltY = 0;

    let modalBounds: { left: number; right: number; top: number; bottom: number } | null = null;
    const pointer = { x: -2000, y: -2000, active: false, tap: 0 };

    function updateTilt(event: DeviceOrientationEvent): void {
      if (event.gamma === null || event.beta === null) return;
      tiltX = Math.max(-1, Math.min(1, event.gamma / 30));
      tiltY = Math.max(-1, Math.min(1, event.beta / 45));
      startParticles();
    }

    let tiltEnabled = false;
    const orientationApi = typeof window.DeviceOrientationEvent === "undefined"
      ? null
      : window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
          requestPermission?: () => Promise<string>;
        };

    function enableTilt(): void {
      window.addEventListener("deviceorientation", updateTilt, { passive: true });
      tiltEnabled = true;
      tiltToggle?.classList.remove("hidden");
      tiltToggle?.setAttribute("aria-pressed", "true");
      if (tiltLabel) tiltLabel.textContent = "Tilt active";
      if (tiltStatus) tiltStatus.textContent = "Tilt control enabled. Move your phone to nudge the particles.";
    }

    function disableTilt(): void {
      window.removeEventListener("deviceorientation", updateTilt);
      tiltEnabled = false;
      tiltX = 0;
      tiltY = 0;
      tiltToggle?.setAttribute("aria-pressed", "false");
      if (tiltLabel) tiltLabel.textContent = "Enable tilt";
      if (tiltStatus) tiltStatus.textContent = "Tilt control disabled.";
      startParticles();
    }

    async function requestTilt(): Promise<void> {
      if (!orientationApi) {
        if (tiltStatus) tiltStatus.textContent = "Motion sensors are not available in this browser.";
        return;
      }

      if (orientationApi.requestPermission) {
        let permission: string;
        try {
          permission = await orientationApi.requestPermission();
        } catch (error) {
          if (tiltStatus) {
            tiltStatus.textContent = error instanceof Error
              ? `Motion permission could not be requested: ${error.message}`
              : "Motion permission could not be requested.";
          }
          return;
        }
        if (permission !== "granted") {
          if (tiltStatus) tiltStatus.textContent = "Motion permission was not granted; tilt remains off.";
          return;
        }
      }

      enableTilt();
    }

    const supportsTouchInput = window.matchMedia("(hover: none), (pointer: coarse)").matches;
    if (supportsTouchInput && orientationApi) {
      if (orientationApi.requestPermission) {
        tiltToggle?.classList.remove("hidden");
      } else {
        enableTilt();
      }
    }

    tiltToggle?.addEventListener("click", () => {
      if (tiltEnabled) disableTilt();
      else void requestTilt();
    });

    function buildParticles(): void {
      const bounds = canvas!.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      const mobileCanvas = width < 600;
      ratio = Math.min(window.devicePixelRatio || 1, 1.5);

      canvas!.width = Math.max(1, Math.round(width * ratio));
      canvas!.height = Math.max(1, Math.round(height * ratio));
      context!.setTransform(ratio, 0, 0, ratio, 0, 0);

      source.width = Math.max(1, Math.round(width));
      source.height = Math.max(1, Math.round(height));
      sourceContext!.clearRect(0, 0, width, height);

      const style = getComputedStyle(fallback!);
      const fontSize = Number.parseFloat(style.fontSize) || Math.min(width * 0.26, 360);

      sourceContext!.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
      sourceContext!.textAlign = "left";
      sourceContext!.textBaseline = "alphabetic";
      sourceContext!.fillStyle = "#fff";
      sourceContext!.strokeStyle = "#fff";
      sourceContext!.lineWidth = mobileCanvas ? Math.max(1.5, fontSize * 0.018) : 1;
      sourceContext!.lineJoin = "round";
      const letters = Array.from("st3f");
      const letterSpacing = Number.parseFloat(style.letterSpacing) || 0;
      const letterWidths = letters.map((letter) => sourceContext!.measureText(letter).width);
      const wordWidth = letterWidths.reduce((total, letterWidth) => total + letterWidth, 0)
        + letterSpacing * (letters.length - 1);
      // Same baseline as the centred HTML text behind the canvas, so the two line up.
      const metrics = sourceContext!.measureText("st3f");
      const baseline = (height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
      let cursor = (width - wordWidth) / 2;
      letters.forEach((letter, index) => {
        const letterWidth = letterWidths[index] ?? 0;
        if (mobileCanvas) sourceContext!.strokeText(letter, cursor, baseline);
        sourceContext!.fillText(letter, cursor, baseline);
        cursor += letterWidth + letterSpacing;
      });

      const data = sourceContext!.getImageData(0, 0, source.width, source.height).data;
      const next: Particle[] = [];
      const step = getParticleStep(width);

      for (let y = 0; y < source.height; y += step) {
        for (let x = 0; x < source.width; x += step) {
          if (mobileCanvas) {
            const cellRight = Math.min(x + step, source.width);
            const cellBottom = Math.min(y + step, source.height);
            let visible = false;

            for (let sampleY = y; sampleY < cellBottom && !visible; sampleY += 1) {
              for (let sampleX = x; sampleX < cellRight; sampleX += 1) {
                if (data[(sampleY * source.width + sampleX) * 4 + 3] > 80) {
                  visible = true;
                  break;
                }
              }
            }

            if (visible) {
              const centerX = x + Math.min(step / 2, (cellRight - x) / 2);
              const centerY = y + Math.min(step / 2, (cellBottom - y) / 2);
              next.push({
                x: centerX,
                y: centerY,
                ox: centerX,
                oy: centerY,
                vx: 0,
                vy: 0,
                size: Math.max(0.55, Math.min(1.3, step * 0.26)),
                phase: Math.random() * Math.PI * 2,
              });
            }
          } else if (data[(y * source.width + x) * 4 + 3] > 100 && Math.random() > 0.045) {
            next.push({
              x: x + (Math.random() - 0.5) * 1.5,
              y: y + (Math.random() - 0.5) * 1.5,
              ox: x,
              oy: y,
              vx: 0,
              vy: 0,
              size: 1.1 + Math.random() * 0.7,
              phase: Math.random() * Math.PI * 2,
            });
          }
        }
      }

      particles = next;
      fallback!.style.opacity = "0.26";
      canvas!.classList.remove("opacity-0");
    }
    const rebuildWordmark = (): void => {
      buildParticles();
      startParticles();
    };

    function draw(time: number): void {
      const frameTime = previousTime ? time - previousTime : 16.67;
      const delta = Math.min(frameTime / 16.67, 2);
      previousTime = time;

      const mobileCanvas = width < 600;
      context!.clearRect(0, 0, width, height);
      const paths = mobileCanvas
        ? [new Path2D(), new Path2D(), new Path2D(), new Path2D()]
        : null;
      let needsAnotherFrame = pointer.tap > 0;

      for (const particle of particles) {
        const edgePadding = particle.size + 0.7;
        const targetX = Math.max(edgePadding, Math.min(width - edgePadding, particle.ox + tiltX * 18));
        const targetY = Math.max(edgePadding, Math.min(height - edgePadding, particle.oy + tiltY * 18));
        const dx = particle.x - pointer.x;
        const dy = particle.y - pointer.y;
        const distance = Math.max(0.001, Math.hypot(dx, dy));
        const pointerRadius = pointer.tap > 0 ? 330 : 210;

        if (pointer.active && distance < pointerRadius) {
          const force = (1 - distance / pointerRadius) ** 2;
          const strength = pointer.tap > 0 ? 5.1 : 3.4;
          const swirl = force * strength * delta;
          particle.vx += (dx / distance) * swirl - (dy / distance) * swirl * 0.62;
          particle.vy += (dy / distance) * swirl + (dx / distance) * swirl * 0.62;
          if (mobileCanvas) needsAnotherFrame = true;
        }

        if (modalBounds) {
          const inside = particle.x >= modalBounds.left &&
            particle.x <= modalBounds.right &&
            particle.y >= modalBounds.top &&
            particle.y <= modalBounds.bottom;

          if (inside) {
            let edgeDistance = particle.x - modalBounds.left;
            let edgeX = -1;
            let edgeY = 0;
            const rightDistance = modalBounds.right - particle.x;
            const topDistance = particle.y - modalBounds.top;
            const bottomDistance = modalBounds.bottom - particle.y;

            if (rightDistance < edgeDistance) {
              edgeDistance = rightDistance;
              edgeX = 1;
              edgeY = 0;
            }
            if (topDistance < edgeDistance) {
              edgeDistance = topDistance;
              edgeX = 0;
              edgeY = -1;
            }
            if (bottomDistance < edgeDistance) {
              edgeDistance = bottomDistance;
              edgeX = 0;
              edgeY = 1;
            }

            const force = (0.12 + Math.min(edgeDistance / 90, 1) * 0.22) * delta;
            particle.vx += edgeX * force;
            particle.vy += edgeY * force;
          } else {
            const closestX = Math.max(modalBounds.left, Math.min(modalBounds.right, particle.x));
            const closestY = Math.max(modalBounds.top, Math.min(modalBounds.bottom, particle.y));
            const awayX = particle.x - closestX;
            const awayY = particle.y - closestY;
            const separation = Math.hypot(awayX, awayY);
            const influence = 72;

            if (separation > 0.001 && separation < influence) {
              const force = (1 - separation / influence) ** 2 * 0.32 * delta;
              particle.vx += awayX / separation * force;
              particle.vy += awayY / separation * force;
            }
          }
        }

        particle.vx += (targetX - particle.x) * 0.021 * delta;
        particle.vy += (targetY - particle.y) * 0.021 * delta;
        particle.vx *= Math.pow(0.925, delta);
        particle.vy *= Math.pow(0.925, delta);
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        const maxX = width - edgePadding;
        const maxY = height - edgePadding;
        if (particle.x < edgePadding) {
          particle.x = edgePadding;
          if (particle.vx < 0) particle.vx *= -0.42;
        } else if (particle.x > maxX) {
          particle.x = maxX;
          if (particle.vx > 0) particle.vx *= -0.42;
        }
        if (particle.y < edgePadding) {
          particle.y = edgePadding;
          if (particle.vy < 0) particle.vy *= -0.42;
        } else if (particle.y > maxY) {
          particle.y = maxY;
          if (particle.vy > 0) particle.vy *= -0.42;
        }
        if (
          Math.hypot(particle.x - targetX, particle.y - targetY) > 0.1 ||
          Math.hypot(particle.vx, particle.vy) > 0.03
        ) {
          needsAnotherFrame = true;
        }

        const drift = pointer.active
          ? 0
          : Math.sin(time * 0.00045 + particle.phase) * (mobileCanvas ? 0 : 0.12);
        const displacement = Math.hypot(particle.x - particle.ox, particle.y - particle.oy);
        const energy = Math.min(displacement / 82, 1);
        const radius = particle.size + energy * 0.55;

        if (mobileCanvas && paths) {
          if (Math.hypot(particle.vx, particle.vy) > 0.035) needsAnotherFrame = true;
          const colorBand = Math.min(3, Math.floor(energy * 4));
          paths[colorBand]!.moveTo(particle.x + radius, particle.y);
          paths[colorBand]!.arc(particle.x, particle.y, radius, 0, Math.PI * 2);
        } else {
          const r = 157 + (183 - 157) * energy;
          const g = 179 + (211 - 179) * energy;
          const b = 215 + (240 - 215) * energy;
          context!.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},1)`;
          context!.beginPath();
          context!.arc(particle.x, particle.y + drift, radius, 0, Math.PI * 2);
          context!.fill();
        }
      }

      if (paths) {
        const colors = ["#9db3d7", "#a9bfdf", "#b5cbe9", "#c3d9f3"];
        paths.forEach((path, index) => {
          context!.fillStyle = colors[index]!;
          context!.fill(path);
        });
      }

      if (pointer.tap > 0) {
        const progress = 1 - pointer.tap;
        context!.beginPath();
        context!.arc(pointer.x, pointer.y, 8 + progress * 34, 0, Math.PI * 2);
        context!.strokeStyle = `rgba(167,186,217,${pointer.tap * 0.4})`;
        context!.lineWidth = 1;
        context!.stroke();
      }

      pointer.tap = Math.max(0, pointer.tap - delta * 0.025);
      if (needsAnotherFrame) {
        animationFrame = requestAnimationFrame(draw);
      } else {
        animationFrame = 0;
        previousTime = 0;
      }
    }

    function startParticles(): void {
      if (document.hidden || animationFrame) return;
      animationFrame = requestAnimationFrame(draw);
    }

    const avoidDonatePanel = (open: boolean): void => {
      if (!open || !donatePanel) {
        modalBounds = null;
        startParticles();
        return;
      }

      const panel = donatePanel.getBoundingClientRect();
      const field = canvas!.getBoundingClientRect();
      const padding = 18;
      modalBounds = {
        left: panel.left - field.left - padding,
        right: panel.right - field.left + padding,
        top: panel.top - field.top - padding,
        bottom: panel.bottom - field.top + padding,
      };
      startParticles();
    };

    function stopParticles(): void {
      if (!animationFrame) return;
      cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      previousTime = 0;
    }

    let pointerIdleTimer = 0;

    function updatePointer(event: PointerEvent): void {
      const bounds = canvas!.getBoundingClientRect();
      pointer.x = event.clientX - bounds.left;
      pointer.y = event.clientY - bounds.top;
      pointer.active = true;
      window.clearTimeout(pointerIdleTimer);
      pointerIdleTimer = window.setTimeout(() => {
        pointer.active = false;
        startParticles();
      }, 180);
      startParticles();
    }

    canvas.addEventListener("pointermove", updatePointer, { passive: true });

    canvas.addEventListener("pointerdown", (event) => {
      updatePointer(event);
      pointer.tap = 1;
      if (event.pointerType === "touch") navigator.vibrate?.(10);
      startParticles();
    }, { passive: true });

    canvas.addEventListener("pointerleave", () => {
      window.clearTimeout(pointerIdleTimer);
      pointer.active = false;
      pointer.x = -2000;
      pointer.y = -2000;
      startParticles();
    });

    let resizeTimer = 0;
    window.addEventListener("resize", () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => { rebuildWordmark(); }, 160);
    }, { passive: true });

    document.addEventListener("donate-panel", (event) => {
      avoidDonatePanel((event as CustomEvent<boolean>).detail);
    });

    buildParticles();
    startParticles();

    // The particles trace the real letterforms, so redraw once the font is in.
    void document.fonts.load('600 100px "JetBrains Mono Variable"').then(rebuildWordmark, () => {});

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopParticles();
      } else {
        startParticles();
      }
    });
  }
} else if (canvas && fallback) {
  canvas.classList.add("hidden");
}
