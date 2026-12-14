function initColorTheme() {
  const root = document.documentElement;
  const button = document.querySelector(".theme-toggle");
  if (!button) return;
  const label = button.querySelector(".theme-toggle-label");
  const icon = button.querySelector(".theme-toggle-icon");
  const themeColor = document.querySelector('meta[name="theme-color"]');

  const applyTheme = (theme) => {
    root.dataset.theme = theme;
    const isDark = theme === "dark";
    button.setAttribute("aria-pressed", String(isDark));
    button.title = isDark ? "Switch to light mode" : "Switch to dark mode";
    if (label) label.textContent = isDark ? "Light mode" : "Dark mode";
    if (icon) icon.textContent = isDark ? "☼" : "☾";
    if (themeColor) themeColor.content = isDark ? "#0c0a10" : "#f5f3ee";
  };

  applyTheme(root.dataset.theme === "dark" ? "dark" : "light");
  button.addEventListener("click", () => {
    const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(nextTheme);
    try { localStorage.setItem("davidkalu:theme", nextTheme); } catch {}
  });
}

initColorTheme();
const currentYear = new Date().getFullYear();
document.querySelector("#year")?.replaceChildren(String(currentYear));
document.querySelector("#footer-year")?.replaceChildren(String(currentYear));

const updateKey = "davidkalu:last-seen-write-up";
const reloadKey = "davidkalu:write-up-reload-at";
const pollEvery = 30000;

function scheduleRefresh(deadline, countdown) {
  const tick = () => {
    const secondsLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    if (countdown) countdown.textContent = String(secondsLeft);
    if (secondsLeft === 0) {
      try { sessionStorage.removeItem(reloadKey); } catch {}
      window.location.reload();
    }
  };
  tick();
  window.setInterval(tick, 250);
}

function showNewWriteUp(update) {
  const deadline = Date.now() + 10000;
  try {
    if (localStorage.getItem(updateKey) === update.id) return;
    localStorage.setItem(updateKey, update.id);
    sessionStorage.setItem(reloadKey, String(deadline));
  } catch {
    return;
  }

  const notice = document.createElement("aside");
  notice.className = "new-writeup-notice";
  notice.setAttribute("role", "status");
  notice.setAttribute("aria-live", "polite");
  const mark = document.createElement("span");
  mark.className = "notice-mark";
  mark.setAttribute("aria-hidden", "true");
  mark.textContent = "✳";
  const copy = document.createElement("div");
  copy.className = "notice-copy";
  const kicker = document.createElement("span");
  kicker.className = "notice-kicker";
  kicker.textContent = "FRESH FROM THE NOTEBOOK";
  const title = document.createElement("strong");
  title.className = "notice-title";
  title.textContent = update.title;
  const refresh = document.createElement("span");
  refresh.className = "notice-refresh";
  refresh.append("Page refreshes in ");
  const countdown = document.createElement("b");
  countdown.textContent = "10";
  refresh.append(countdown, " seconds");
  copy.append(kicker, title, refresh);
  const link = document.createElement("a");
  link.className = "notice-link";
  link.href = update.url;
  link.append("Read it now ");
  const arrow = document.createElement("span");
  arrow.setAttribute("aria-hidden", "true");
  arrow.textContent = "↗";
  link.append(arrow);
  const progress = document.createElement("span");
  progress.className = "notice-progress";
  progress.setAttribute("aria-hidden", "true");
  notice.append(mark, copy, link, progress);
  document.body.append(notice);
  scheduleRefresh(deadline, countdown);
}

async function checkForNewWriteUp() {
  try {
    const response = await fetch(`/updates.json?check=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) return;
    const update = await response.json();
    if (!update || !update.id || !update.title || !update.url) return;
    // On the homepage, wait until the visitor has scrolled past the opening scene.
    const opening = document.querySelector("[data-scenes] .scene");
    if (opening && window.scrollY < opening.offsetHeight * 0.7) {
      if (opening.dataset.noticeWaiting) return;
      opening.dataset.noticeWaiting = "true";
      const onScroll = () => {
        if (window.scrollY < opening.offsetHeight * 0.7) return;
        window.removeEventListener("scroll", onScroll);
        showNewWriteUp(update);
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      return;
    }
    showNewWriteUp(update);
  } catch {
    // Keep the page usable if the update file is unavailable.
  }
}

try {
  const deadline = Number(sessionStorage.getItem(reloadKey));
  if (deadline > Date.now()) scheduleRefresh(deadline, null);
  else sessionStorage.removeItem(reloadKey);
} catch {}
checkForNewWriteUp();
window.setInterval(checkForNewWriteUp, pollEvery);

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (!prefersReducedMotion && "IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll(".post-card, .about-card, .about-note, .hero-art").forEach((item, index) => {
    item.classList.add("reveal-on-scroll");
    item.style.setProperty("--reveal-delay", `${Math.min(index, 4) * 75}ms`);
    revealObserver.observe(item);
  });
}

function startDualShockFrenzy() {
  const cycle = ["triangle", "circle", "cross", "square"];
  // Drawn shapes, so all four share one size and one line weight.
  const glyphs = {
    triangle: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.6 20.6 18.6H3.4Z"/></svg>',
    circle: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.6"/></svg>',
    cross: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.4 4.4 19.6 19.6M19.6 4.4 4.4 19.6"/></svg>',
    square: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4.6" y="4.6" width="14.8" height="14.8" rx=".8"/></svg>'
  };
  const names = { triangle: "triangle", circle: "circle", cross: "cross", square: "square" };
  const combinationResults = {
    "circle|circle": "cross", "cross|cross": "square", "square|square": "triangle", "triangle|triangle": "circle",
    "circle|cross": "square", "circle|square": "cross", "circle|triangle": "cross",
    "cross|square": "triangle", "cross|triangle": "circle", "square|triangle": "circle"
  };
  const pieces = [];
  const caught = [];
  let welcomeShown = false;
  let won = false;
  let audioContext = null;
  let lastFrame = performance.now();
  const isLaptop = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const siteHeader = document.querySelector(".site-header");

  function getTopBoundary() {
    const headerBottom = siteHeader?.getBoundingClientRect().bottom ?? 0;
    return headerBottom > 0 ? Math.max(82, headerBottom) : 8;
  }

  const welcome = document.createElement("aside");
  welcome.className = "frenzy-welcome";
  welcome.setAttribute("role", "status");
  welcome.setAttribute("aria-live", "polite");
  welcome.innerHTML = '<span class="frenzy-popup-mark" aria-hidden="true">✳</span><div><span class="frenzy-label">A LITTLE SIDE QUEST</span><p>One thing gaming teaches you: notice the pattern, adapt when it changes, and keep going. In <strong>DualShock Frenzy</strong>, catch the four symbols in the controller’s clockwise order to uncover a hidden write-up.</p></div><button class="frenzy-dismiss" type="button" aria-label="Dismiss game message">×</button>';
  document.body.append(welcome);
  welcome.querySelector(".frenzy-dismiss").addEventListener("click", () => welcome.classList.remove("is-visible"));

  const success = document.createElement("dialog");
  success.className = "frenzy-secret";
  success.setAttribute("aria-labelledby", "frenzy-secret-title");
  success.innerHTML = '<form method="dialog"><button class="frenzy-close" aria-label="Close hidden write-up">×</button></form><p class="eyebrow">A NOTE YOU FOUND</p><h2 id="frenzy-secret-title"></h2><div class="frenzy-secret-copy"></div><p class="frenzy-signoff">THANKS FOR PLAYING <span aria-hidden="true">✳</span></p>';
  document.body.append(success);

  const bonusWriteups = [
    { title: "A resource in motion", paragraphs: ["We talk about being smart as if it were a fixed thing: something a person either has or doesn’t. But ability changes with the room we are in, the tools we can reach, and the time someone gives us to try.", "A book can open a door. A patient teacher can turn a mistake into a method. A chance to practise can make an unfamiliar thing feel possible. The person did not suddenly become worthy of learning; they finally got the conditions to show what they could do.", "Maybe that is why I think of smarts as a resource. Resources grow when they are shared, supported, and put to use."] },
    { title: "The useful mistake", paragraphs: ["A mistake is an answer to a question you did not know you were asking. It tells you where your current idea stops working.", "That can feel like failure for a moment. Then you adjust, try again, and leave with a better map than the one you started with.", "I want to get better at treating mistakes as information, without pretending they never sting."] },
    { title: "Start before you feel ready", paragraphs: ["There is a version of me that waits until every detail is right before beginning. That version is very organised and has made absolutely nothing.", "Starting gives an idea something real to push against. It lets other people respond, lets the rough edges show, and gives the next attempt a direction.", "So this is a small reminder to begin imperfectly. The next step gets easier to see once you are moving."] },
    { title: "Borrowed light", paragraphs: ["Most of what I know began with something someone else shared: a lesson, a generous explanation, a book, or a question that would not leave me alone.", "Learning can feel personal, but it is rarely solitary. We carry pieces of other people’s patience and curiosity into the things we make.", "If I can pass even one useful piece along, that feels like a good use of what I have learned."] }
  ];

  function showBonusWriteup() {
    let previous = -1;
    try { const stored = window.localStorage.getItem("dk-frenzy-last-writeup"); previous = stored === null ? -1 : Number(stored); } catch { /* Storage may be unavailable. */ }
    const choices = bonusWriteups.map((_, index) => index).filter((index) => index !== previous);
    const selectedIndex = choices[Math.floor(Math.random() * choices.length)];
    const selected = bonusWriteups[selectedIndex];
    success.querySelector("#frenzy-secret-title").textContent = selected.title;
    const copy = success.querySelector(".frenzy-secret-copy");
    copy.replaceChildren(...selected.paragraphs.map((paragraph) => {
      const element = document.createElement("p");
      element.textContent = paragraph;
      return element;
    }));
    try { window.localStorage.setItem("dk-frenzy-last-writeup", String(selectedIndex)); } catch { /* Storage may be unavailable. */ }
  }

  function unlockSound() {
    if (audioContext) {
      if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
      return;
    }
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (!AudioEngine) return;
    try {
      audioContext = new AudioEngine();
      audioContext.resume().catch(() => {});
    } catch {
      audioContext = null;
    }
  }
  document.addEventListener("pointerdown", unlockSound, { once: true });
  document.addEventListener("keydown", unlockSound, { once: true });

  function playCollisionSound(shape) {
    if (!audioContext || audioContext.state !== "running") return;
    const now = audioContext.currentTime;
    const oscillator = audioContext.createOscillator();
    const volume = audioContext.createGain();
    const notes = { triangle: 520, circle: 610, cross: 700, square: 780 };
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(notes[shape] || 600, now);
    oscillator.frequency.exponentialRampToValueAtTime((notes[shape] || 600) * 1.35, now + 0.12);
    volume.gain.setValueAtTime(0.001, now);
    volume.gain.exponentialRampToValueAtTime(0.055, now + 0.018);
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    oscillator.connect(volume);
    volume.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.21);
  }

  function showRipple(x, y) {
    const ripple = document.createElement("span");
    ripple.className = "frenzy-ripple";
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    ripple.setAttribute("aria-hidden", "true");
    document.body.append(ripple);
    ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
  }

  function updateShape(piece, shape) {
    piece.shape = shape;
    piece.el.dataset.shape = shape;
    piece.el.innerHTML = glyphs[shape];
    piece.el.setAttribute("aria-label", `Catch the floating ${names[shape]}`);
    piece.el.classList.remove("fusion-flash");
    void piece.el.offsetWidth;
    piece.el.classList.add("fusion-flash");
    piece.el.addEventListener("animationend", () => piece.el.classList.remove("fusion-flash"), { once: true });
  }

  function findOpenSpawnPoint(excludedPiece) {
    const minX = 8;
    const maxX = Math.max(minX, window.innerWidth - symbolSize - 8);
    const minY = getTopBoundary();
    const maxY = Math.max(minY, window.innerHeight - symbolSize - 14);
    for (let attempt = 0; attempt < 500; attempt += 1) {
      const point = {
        x: minX + Math.random() * (maxX - minX),
        y: minY + Math.random() * (maxY - minY)
      };
      const overlaps = pieces.some((other) => other !== excludedPiece && other.active &&
        Math.abs(point.x - other.x) < symbolSize && Math.abs(point.y - other.y) < symbolSize);
      if (!overlaps) return point;
    }
    return null;
  }

  function catchPiece(piece, x, y) {
    if (!piece.active || won) return;
    piece.active = false;
    piece.el.classList.add("is-caught");
    showRipple(x, y);
    if (!welcomeShown) {
      welcomeShown = true;
      welcome.style.left = `${Math.max(12, Math.min(x + 20, window.innerWidth - 340))}px`;
      welcome.style.top = `${Math.max(12, Math.min(y - 42, window.innerHeight - 180))}px`;
      requestAnimationFrame(() => welcome.classList.add("is-visible"));
    }

    const shape = piece.shape;
    if (caught.length === 0 || shape === cycle[(cycle.indexOf(caught[caught.length - 1]) + 1) % cycle.length]) {
      caught.push(shape);
    } else {
      caught.splice(0, caught.length, shape);
    }
    if (caught.length === 4) {
      won = true;
      showBonusWriteup();
      window.setTimeout(() => {
        if (typeof success.showModal === "function") success.showModal();
        else success.setAttribute("open", "");
      }, 500);
      return;
    }
    const respawn = () => {
      if (won) return;
      const point = findOpenSpawnPoint(piece);
      if (!point) {
        window.setTimeout(respawn, 250);
        return;
      }
      piece.x = point.x;
      piece.y = point.y;
      piece.vx = (Math.random() - 0.5) * 0.7;
      piece.vy = (Math.random() - 0.5) * 0.55;
      piece.active = true;
      piece.cooldownUntil = performance.now() + 700;
      piece.el.style.left = `${piece.x}px`;
      piece.el.style.top = `${piece.y}px`;
      piece.el.classList.remove("is-caught");
    };
    window.setTimeout(respawn, 900);
  }

  function separatePieces(first, second, dx, dy) {
    const overlapX = symbolSize - Math.abs(dx);
    const overlapY = symbolSize - Math.abs(dy);
    if (overlapX <= 0 || overlapY <= 0) return;

    const minX = 8;
    const maxX = Math.max(minX, window.innerWidth - symbolSize - 8);
    const minY = getTopBoundary();
    const maxY = Math.max(minY, window.innerHeight - symbolSize - 14);
    const separateOnAxis = (axis, min, max) => {
      const delta = second[axis] - first[axis];
      const direction = delta === 0 ? 0 : Math.sign(delta);
      const needed = symbolSize - Math.abs(delta) + 1;
      const firstRoom = direction >= 0 ? first[axis] - min : max - first[axis];
      const secondRoom = direction >= 0 ? max - second[axis] : second[axis] - min;
      if (firstRoom + secondRoom < needed) return false;
      let firstMove = Math.min(needed / 2, firstRoom);
      let secondMove = needed - firstMove;
      if (secondMove > secondRoom) {
        secondMove = secondRoom;
        firstMove = needed - secondMove;
      }
      const sign = direction || (firstRoom + secondRoom >= needed ? 1 : -1);
      first[axis] -= sign * firstMove;
      second[axis] += sign * secondMove;
      const velocity = axis === "x" ? "vx" : "vy";
      first[velocity] = -sign * Math.max(Math.abs(first[velocity]), 0.3);
      second[velocity] = sign * Math.max(Math.abs(second[velocity]), 0.3);
      return true;
    };

    const axes = overlapX <= overlapY
      ? [["x", minX, maxX], ["y", minY, maxY]]
      : [["y", minY, maxY], ["x", minX, maxX]];
    for (const [axis, min, max] of axes) {
      if (separateOnAxis(axis, min, max)) return;
    }
  }

  function fuse(first, second, now, dx, dy) {
    const pair = [first.shape, second.shape].sort().join("|");
    const result = combinationResults[pair] || "circle";
    updateShape(first, result);
    updateShape(second, result);
    first.cooldownUntil = second.cooldownUntil = now + 900;
    separatePieces(first, second, dx, dy);
    first.el.style.left = `${first.x}px`;
    first.el.style.top = `${first.y}px`;
    second.el.style.left = `${second.x}px`;
    second.el.style.top = `${second.y}px`;
    playCollisionSound(result);
    showRipple((first.x + second.x) / 2 + symbolHalf, (first.y + second.y) / 2 + symbolHalf);
  }

  function animate(now) {
    const delta = Math.min(2, (now - lastFrame) / 16.67);
    lastFrame = now;
    const edge = 8;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const minTop = getTopBoundary();
    const maxTop = Math.max(minTop, height - symbolSize - 14);
    for (const piece of pieces) {
      if (!piece.active) continue;
      piece.x += piece.vx * delta;
      piece.y += piece.vy * delta;
      if (piece.x < edge || piece.x > width - 54) piece.vx *= -1;
      if (piece.y < minTop || piece.y > maxTop) piece.vy *= -1;
      piece.x = Math.max(edge, Math.min(width - 54, piece.x));
      piece.y = Math.max(minTop, Math.min(maxTop, piece.y));
    }
    for (let pass = 0; pass < pieces.length; pass += 1) {
      let foundOverlap = false;
      for (let first = 0; first < pieces.length; first += 1) {
        const a = pieces[first];
        if (!a.active) continue;
        for (let second = first + 1; second < pieces.length; second += 1) {
          const b = pieces[second];
          if (!a.active || !b.active) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const overlaps = Math.abs(dx) < symbolSize && Math.abs(dy) < symbolSize;
          if (!overlaps) continue;
          foundOverlap = true;
          if (a.cooldownUntil <= now && b.cooldownUntil <= now) fuse(a, b, now, dx, dy);
          else separatePieces(a, b, dx, dy);
        }
      }
      if (!foundOverlap) break;
    }
    for (const piece of pieces) {
      if (!piece.active) continue;
      piece.el.style.left = `${piece.x}px`;
      piece.el.style.top = `${piece.y}px`;
    }
    requestAnimationFrame(animate);
  }

  const isMobile = window.matchMedia("(max-width: 760px)").matches;
  const symbolSize = 46;
  const symbolHalf = symbolSize / 2;

  function createSpawnPoints(desiredCount) {
    const minX = 8;
    const maxX = Math.max(minX, window.innerWidth - symbolSize - 8);
    const minY = getTopBoundary();
    const maxY = Math.max(minY, window.innerHeight - symbolSize - 14);

    for (let count = desiredCount; count >= 4; count -= 4) {
      for (let gap = 12; gap >= 0; gap -= 2) {
        for (let layoutAttempt = 0; layoutAttempt < 24; layoutAttempt += 1) {
          const points = [];
          const maxAttempts = count * 1000;
          for (let attempt = 0; attempt < maxAttempts && points.length < count; attempt += 1) {
            const candidate = {
              x: minX + Math.random() * (maxX - minX),
              y: minY + Math.random() * (maxY - minY)
            };
            const overlaps = points.some((point) =>
              Math.abs(candidate.x - point.x) < symbolSize + gap &&
              Math.abs(candidate.y - point.y) < symbolSize + gap
            );
            if (!overlaps) points.push(candidate);
          }
          if (points.length === count) return points;
        }
      }
    }
    return [];
  }

  const spawnPoints = createSpawnPoints(isMobile ? 12 : 16);
  for (let index = 0; index < spawnPoints.length; index += 1) {
    const { x, y } = spawnPoints[index];
    const shape = cycle[index % cycle.length];
    const element = document.createElement("button");
    element.type = "button";
    element.className = "frenzy-symbol";
    element.dataset.shape = shape;
    element.innerHTML = glyphs[shape];
    element.setAttribute("aria-label", `Catch the floating ${names[shape]}`);
    const piece = {
      el: element,
      shape,
      x,
      y,
      vx: (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.random() * 0.18),
      vy: (Math.random() < 0.5 ? -1 : 1) * (0.36 + Math.random() * 0.18),
      active: true,
      cooldownUntil: 0
    };
    element.style.left = `${x}px`;
    element.style.top = `${y}px`;
    element.addEventListener("click", (event) => {
      const rect = element.getBoundingClientRect();
      catchPiece(piece, event.clientX || rect.left + rect.width / 2, event.clientY || rect.top + rect.height / 2);
    });
    document.body.append(element);
    pieces.push(piece);
  }

  if (isLaptop) {
    document.addEventListener("pointermove", (event) => {
      for (const piece of pieces) {
        if (!piece.active || won) continue;
        const centerX = piece.x + symbolHalf;
        const centerY = piece.y + symbolHalf;
        const dx = centerX - event.clientX;
        const dy = centerY - event.clientY;
        const distance = Math.hypot(dx, dy);
        if (distance < 19) {
          catchPiece(piece, centerX, centerY);
        } else if (distance < 118) {
          const magnitude = Math.max(distance, 0.01);
          piece.vx = Math.max(-1.15, Math.min(1.15, piece.vx + (dx / magnitude) * 0.28));
          piece.vy = Math.max(-1.15, Math.min(1.15, piece.vy + (dy / magnitude) * 0.28));
        }
      }
    }, { passive: true });
  }

  window.addEventListener("resize", () => {
    for (const piece of pieces) {
      piece.x = Math.max(8, Math.min(window.innerWidth - symbolSize - 8, piece.x));
      const minY = getTopBoundary();
      piece.y = Math.max(minY, Math.min(window.innerHeight - symbolSize - 14, piece.y));
    }
  });
  requestAnimationFrame(animate);
}

// On the homepage the game waits for the "Play DualShock Frenzy" button, so the opening stays calm.
// Every other page starts it straight away, as before.
function initDualShockFrenzy() {
  const startButton = document.querySelector("[data-frenzy-start]");
  if (!startButton) {
    startDualShockFrenzy();
    return;
  }
  const status = document.querySelector("[data-frenzy-status]");
  startButton.addEventListener("click", () => {
    if (startButton.dataset.started) return;
    startButton.dataset.started = "true";
    startDualShockFrenzy();
    startButton.innerHTML = 'Game on <span aria-hidden="true">✳</span>';
    if (status) status.textContent = "Catch △ ○ × □ in that order. They’re floating all over the page.";
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initDualShockFrenzy, { once: true });
} else {
  initDualShockFrenzy();
}
function initContinuationForm() {
  const form = document.querySelector("#continuation-form");
  const status = document.querySelector("#continuation-status");
  if (!form) return;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const fields = new FormData(form);
    const name = String(fields.get("name") || "").trim();
    const handle = String(fields.get("handle") || "").trim() || "Not provided";
    const continuation = String(fields.get("continuation") || "").trim();
    const body = [
      `Name or pen name: ${name}`,
      `Public handle or profile link: ${handle}`,
      "",
      "Continuation:",
      continuation,
      "",
      "I agree that, if selected, my continuation and the credit details above may be published on davidkalu.com."
    ].join("\n");
    const subject = encodeURIComponent("Write-up continuation: How to Discover Your Talent");
    const encodedBody = encodeURIComponent(body);
    if (status) status.textContent = "Opening your email app. Please review the draft there and press Send to submit.";
    window.location.href = `mailto:hello@davidkalu.com?subject=${subject}&body=${encodedBody}`;
  });
}

initContinuationForm();

function initTrophyNote() {
  const trigger = document.querySelector("#trophy-trigger");
  const note = document.querySelector("#trophy-note");
  if (!trigger || !note) return;
  trigger.addEventListener("click", () => {
    if (typeof note.showModal === "function") note.showModal();
    else note.setAttribute("open", "");
  });
  note.addEventListener("click", (event) => {
    if (event.target === note) note.close?.();
  });
}

initTrophyNote();

function initSocialDilemmaInteractions() {
  const pollOptions = document.querySelector(".social-poll-options");
  const pollStatus = document.querySelector("#triangle-poll-status");
  const pollKey = "davidkalu:bermuda-triangle-poll";
  const showVote = (vote, saved) => {
    pollOptions?.querySelectorAll("button[data-vote]").forEach((button) => {
      const selected = button.dataset.vote === vote;
      button.disabled = saved;
      if (selected) button.setAttribute("aria-pressed", "true");
      else button.removeAttribute("aria-pressed");
    });
    if (pollStatus) {
      const choice = { yes: "Yes", no: "Not really", unsure: "I’m not sure" }[vote] || "your answer";
      pollStatus.textContent = saved
        ? `Your vote (${choice}) is saved in this browser. This page doesn’t have a shared poll tally yet.`
        : "Your vote is recorded for this visit only; this browser couldn’t save it for next time.";
    }
  };

  if (pollOptions) {
    let savedVote = null;
    try { savedVote = localStorage.getItem(pollKey); } catch {}
    if (savedVote && ["yes", "no", "unsure"].includes(savedVote)) showVote(savedVote, true);
    pollOptions.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-vote]");
      if (!button || button.disabled) return;
      let saved = false;
      try {
        localStorage.setItem(pollKey, button.dataset.vote);
        saved = true;
      } catch {}
      showVote(button.dataset.vote, saved);
    });
  }

  const start = document.querySelector("#film-reveal-start");
  const status = document.querySelector("#film-reveal-status");
  const answer = document.querySelector("#film-reveal-answer");
  if (start && status && answer) {
    start.addEventListener("click", () => {
      let remaining = 10;
      start.disabled = true;
      start.textContent = "Revealing…";
      status.textContent = `Your guess is locked in. Revealing in ${remaining} seconds.`;
      const timer = window.setInterval(() => {
        remaining -= 1;
        if (remaining > 0) {
          status.textContent = `Revealing in ${remaining} seconds.`;
          return;
        }
        window.clearInterval(timer);
        start.hidden = true;
        answer.hidden = false;
        status.textContent = "The title is revealed.";
      }, 1000);
    }, { once: true });
  }

  const rewardTrigger = document.querySelector("#reward-star");
  const rewardNote = document.querySelector("#reward-note");
  if (rewardTrigger && rewardNote) {
    rewardTrigger.addEventListener("click", () => {
      if (typeof rewardNote.showModal === "function") rewardNote.showModal();
      else rewardNote.setAttribute("open", "");
    });
    rewardNote.addEventListener("click", (event) => {
      if (event.target === rewardNote) rewardNote.close?.();
    });
  }
}

initSocialDilemmaInteractions();

function initNewsletterEndPrompt() {
  const article = document.querySelector(".article-body");
  const endLink = article?.querySelector(".article-back");
  if (!endLink || !("IntersectionObserver" in window)) return;

  let alreadyShown = false;
  try { alreadyShown = sessionStorage.getItem("davidkalu:newsletter-end-prompt") === "shown"; } catch {}
  if (alreadyShown) return;

  const dialog = document.createElement("dialog");
  dialog.className = "newsletter-dialog";
  dialog.setAttribute("aria-labelledby", "newsletter-dialog-title");
  dialog.setAttribute("aria-describedby", "newsletter-dialog-copy");
  dialog.innerHTML = `
    <button class="newsletter-dialog-close" type="button" aria-label="Close subscription prompt">×</button>
    <p class="eyebrow">BEFORE YOU GO</p>
    <h2 id="newsletter-dialog-title">Made it to the end?</h2>
    <p id="newsletter-dialog-copy">Your attention span is stronger than my posting schedule. Subscribe and I’ll let you know when the next write-up lands.</p>
    <div class="newsletter-dialog-signup sendrss-inline-signup"></div>`;
  document.body.append(dialog);

  dialog.querySelector(".newsletter-dialog-close")?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    try { sessionStorage.setItem("davidkalu:newsletter-end-prompt", "shown"); } catch {}

    // Load the SendRSS sign-up box inside the pop-up only when it opens.
    const widget = document.createElement("script");
    widget.src = "https://sendrss.com/api/v1/widget.js";
    widget.dataset.widget = "cmxdshx6n000rvfyp6ok3oj7q";
    widget.async = true;
    dialog.querySelector(".newsletter-dialog-signup")?.append(widget);

    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }, { threshold: 0.35 });
  observer.observe(endLink);
}

initNewsletterEndPrompt();

// Post sidebar: search, recent posts and a month-by-month archive, built from the RSS feed
// so a new post shows up here as soon as it is added to feed.xml.
async function initPostSidebar() {
  const page = document.querySelector("main.article-page");
  if (!page || page.querySelector(".post-sidebar")) return;

  let posts = [];
  try {
    const response = await fetch("/feed.xml", { cache: "no-cache" });
    if (!response.ok) return;
    const feed = new DOMParser().parseFromString(await response.text(), "application/xml");
    posts = [...feed.querySelectorAll("item")].map((item, order) => {
      const link = new URL(item.querySelector("link")?.textContent.trim() || "/", location.origin);
      return {
        title: item.querySelector("title")?.textContent.trim() || "",
        description: item.querySelector("description")?.textContent.trim() || "",
        path: link.pathname,
        date: new Date(item.querySelector("pubDate")?.textContent || 0),
        order
      };
    }).filter((post) => post.title && !Number.isNaN(post.date.getTime()));
  } catch {
    return;
  }
  if (!posts.length) return;

  // Newest first; posts from the same day keep the feed's latest-added-first order.
  posts.sort((a, b) => b.date - a.date || b.order - a.order);
  const here = location.pathname;
  const escapeText = (text) => text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const postLink = (post) => `<li><a href="${escapeText(post.path)}"${post.path === here ? ' aria-current="page"' : ""}>${escapeText(post.title)}</a></li>`;

  const months = [];
  for (const post of posts) {
    const label = post.date.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Africa/Lagos" });
    let month = months.find((entry) => entry.label === label);
    if (!month) months.push(month = { label, posts: [] });
    month.posts.push(post);
  }

  const aside = document.createElement("aside");
  aside.className = "post-sidebar wrap";
  aside.setAttribute("aria-label", "More from the notebook");
  aside.innerHTML = `
    <section class="sidebar-block">
      <h2 class="sidebar-title" id="sidebar-search-title">SEARCH</h2>
      <form class="sidebar-search" role="search" aria-labelledby="sidebar-search-title">
        <input type="search" name="q" placeholder="Search the notebook…" aria-label="Search posts" autocomplete="off">
        <button type="submit" aria-label="Search"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      </form>
      <ul class="sidebar-results" aria-live="polite" hidden></ul>
    </section>
    <section class="sidebar-block">
      <h2 class="sidebar-title">RECENT POSTS</h2>
      <ul class="sidebar-list">${posts.slice(0, 5).map(postLink).join("")}</ul>
    </section>
    <section class="sidebar-block">
      <h2 class="sidebar-title">POSTS FROM THE PAST</h2>
      <ul class="sidebar-archive">${months.map((month, index) => `
        <li><details${index === 0 ? " open" : ""}><summary>${escapeText(month.label)} <span class="sidebar-count">${String(month.posts.length).padStart(2, "0")}</span></summary>
          <ul class="sidebar-list">${month.posts.map(postLink).join("")}</ul></details></li>`).join("")}
      </ul>
    </section>`;
  page.append(aside);
  page.classList.add("has-sidebar");

  const form = aside.querySelector(".sidebar-search");
  const input = form.querySelector("input");
  const results = aside.querySelector(".sidebar-results");
  const findPosts = (query) => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? posts.filter((post) => words.every((word) => `${post.title} ${post.description}`.toLowerCase().includes(word))) : [];
  };
  input.addEventListener("input", () => {
    const query = input.value.trim();
    if (!query) { results.hidden = true; results.innerHTML = ""; return; }
    const matches = findPosts(query);
    results.innerHTML = matches.length ? matches.map(postLink).join("") : '<li class="sidebar-empty">Nothing yet. Maybe that’s the next write-up.</li>';
    results.hidden = false;
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const [first] = findPosts(input.value.trim());
    if (first) location.href = first.path;
  });
}

initPostSidebar();

// Homepage scenes: fade each one in, keep a small "01 / 05" tracker, and show the newest post.
function initHomeScenes() {
  const root = document.querySelector("[data-scenes]");
  if (!root) return;
  const scenes = [...root.querySelectorAll(".scene")];
  const progress = root.querySelector("[data-scene-progress]");
  const number = root.querySelector("[data-scene-number]");
  const name = root.querySelector("[data-scene-name]");
  const next = root.querySelector("[data-scene-next]");
  const total = root.querySelector("[data-scene-total]");
  let current = 0;

  if (total) total.textContent = String(scenes.length).padStart(2, "0");

  if ("IntersectionObserver" in window) {
    document.documentElement.classList.add("scenes-ready");
    const sceneObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-active");
      }
    }, { threshold: 0.3 });
    scenes.forEach((scene) => sceneObserver.observe(scene));
    scenes[0].classList.add("is-active");

    // The tracker follows whichever scene sits in the middle of the screen.
    const updateTracker = () => {
      const middle = window.innerHeight / 2;
      const index = scenes.findIndex((scene) => {
        const box = scene.getBoundingClientRect();
        return box.top <= middle && box.bottom > middle;
      });
      if (index === -1 || index === current && number.textContent !== "") return;
      current = index;
      number.textContent = String(index + 1).padStart(2, "0");
      name.textContent = scenes[index].dataset.scene;
      progress.style.setProperty("--progress-accent", getComputedStyle(scenes[index]).getPropertyValue("--scene-accent"));
    };
    window.addEventListener("scroll", updateTracker, { passive: true });
    number.textContent = "";
    updateTracker();

    // Show the tracker only while the scenes fill the screen.
    progress.hidden = false;
    const rootObserver = new IntersectionObserver(([entry]) => {
      progress.classList.toggle("is-shown", entry.isIntersecting);
    }, { rootMargin: "0px 0px -40% 0px" });
    rootObserver.observe(root);
  }

  next?.addEventListener("click", () => {
    const target = scenes[current + 1] || document.querySelector("#writing");
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // Keep "Latest:" pointing at the newest post in the feed.
  const latest = root.querySelector("[data-latest-post]");
  if (latest) {
    fetch("/feed.xml", { cache: "no-cache" })
      .then((response) => response.ok ? response.text() : Promise.reject())
      .then((text) => {
        const items = [...new DOMParser().parseFromString(text, "application/xml").querySelectorAll("item")]
          .map((item, order) => ({ title: item.querySelector("title")?.textContent.trim(), link: item.querySelector("link")?.textContent.trim(), date: new Date(item.querySelector("pubDate")?.textContent || 0), order }))
          .filter((item) => item.title && item.link)
          .sort((a, b) => b.date - a.date || b.order - a.order);
        if (!items.length) return;
        latest.href = new URL(items[0].link, location.origin).pathname;
        latest.querySelector("[data-latest-title]").textContent = items[0].title;
      })
      .catch(() => {});
  }
}

initHomeScenes();
