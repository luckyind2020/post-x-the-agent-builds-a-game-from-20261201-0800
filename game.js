// Star Catcher — a tiny browser game built from one prompt:
// "Build a tiny browser game: catch falling stars in a basket with arrow
//  keys, 60-second timer, score and game over screen."
// No dependencies. Open index.html in any browser and play.
"use strict";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const W = 480;
const H = 720;
canvas.width = W;
canvas.height = H;

const GAME_SECONDS = 60;
const BASKET_W = 96;
const BASKET_H = 26;
const BASKET_Y = H - 64;
const BASKET_SPEED = 460; // px per second

const state = {
  mode: "start", // "start" | "playing" | "over"
  score: 0,
  best: 0,
  timeLeft: GAME_SECONDS,
  elapsed: 0,
  spawnIn: 0,
  stars: [],
  caughtFlash: 0,
  floaters: [], // floating "+1" / "+3" popups shown when a star is caught
  keys: {},
  pointerX: null,
};

try {
  state.best = Number(localStorage.getItem("starCatcherBest") || 0) || 0;
} catch (e) {
  state.best = 0;
}

// A few fixed background stars so the night sky twinkles.
const skyStars = [];
for (let i = 0; i < 46; i++) {
  skyStars.push({
    x: Math.random() * W,
    y: Math.random() * (H * 0.55),
    r: 0.8 + Math.random() * 1.6,
    phase: Math.random() * Math.PI * 2,
    speed: 1 + Math.random() * 2,
  });
}

const basket = { x: W / 2 - BASKET_W / 2 };

function resetGame() {
  state.mode = "playing";
  state.score = 0;
  state.timeLeft = GAME_SECONDS;
  state.elapsed = 0;
  state.spawnIn = 0.2;
  state.stars = [];
  state.caughtFlash = 0;
  state.floaters = [];
  basket.x = W / 2 - BASKET_W / 2;
}

function spawnStar() {
  const rare = Math.random() < 0.16;
  state.stars.push({
    x: 24 + Math.random() * (W - 48),
    y: -24,
    vy: 150 + Math.random() * 120 + state.elapsed * 2.2,
    vx: (Math.random() - 0.5) * 40,
    r: rare ? 17 : 13,
    rot: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 2.4,
    value: rare ? 3 : 1,
    rare: rare,
    twinkle: Math.random() * Math.PI * 2,
  });
}

function drawStar(cx, cy, r, rot, color, glow) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.shadowColor = glow;
  ctx.shadowBlur = 16;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBasket() {
  const x = basket.x;
  const y = BASKET_Y;
  ctx.save();
  // Glow briefly after a catch.
  if (state.caughtFlash > 0) {
    ctx.shadowColor = "#ffd166";
    ctx.shadowBlur = 24;
  }
  // Basket body: a warm woven trapezoid.
  ctx.fillStyle = "#b5722e";
  ctx.beginPath();
  ctx.moveTo(x + 6, y);
  ctx.lineTo(x + BASKET_W - 6, y);
  ctx.lineTo(x + BASKET_W - 16, y + BASKET_H);
  ctx.lineTo(x + 16, y + BASKET_H);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  // Weave lines.
  ctx.strokeStyle = "rgba(90, 45, 10, 0.55)";
  ctx.lineWidth = 2;
  for (let i = 1; i <= 2; i++) {
    const yy = y + (BASKET_H / 3) * i;
    ctx.beginPath();
    ctx.moveTo(x + 10, yy);
    ctx.lineTo(x + BASKET_W - 10, yy);
    ctx.stroke();
  }
  // Rim.
  ctx.fillStyle = "#8a5420";
  ctx.fillRect(x, y - 6, BASKET_W, 8);
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(x, y - 6, BASKET_W, 3);
  ctx.restore();
}

function drawSky(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0b1035");
  g.addColorStop(0.55, "#1b2350");
  g.addColorStop(1, "#3a2a63");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Moon.
  ctx.save();
  ctx.fillStyle = "#fdf6d8";
  ctx.shadowColor = "#fdf6d8";
  ctx.shadowBlur = 30;
  ctx.beginPath();
  ctx.arc(W - 72, 76, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Twinkling sky stars.
  for (const s of skyStars) {
    const a = 0.35 + 0.65 * Math.abs(Math.sin(t * s.speed + s.phase));
    ctx.globalAlpha = a;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Distant hills.
  ctx.fillStyle = "#141a3d";
  ctx.beginPath();
  ctx.moveTo(0, H - 40);
  ctx.quadraticCurveTo(W * 0.3, H - 110, W * 0.6, H - 46);
  ctx.quadraticCurveTo(W * 0.85, H - 8, W, H - 52);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
}

function drawHud() {
  ctx.save();
  ctx.textBaseline = "top";
  // Score.
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 30px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("★ " + state.score, 18, 16);
  // Timer.
  const secs = Math.max(0, Math.ceil(state.timeLeft));
  ctx.textAlign = "right";
  ctx.fillStyle = secs <= 10 ? "#ff6b6b" : "#ffffff";
  ctx.fillText("⏱ " + secs + "s", W - 18, 16);
  // Timer bar.
  const frac = Math.max(0, state.timeLeft / GAME_SECONDS);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(18, 58, W - 36, 8);
  ctx.fillStyle = secs <= 10 ? "#ff6b6b" : "#ffd166";
  ctx.fillRect(18, 58, (W - 36) * frac, 8);
  // Best.
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = "16px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("Best: " + state.best, 18, 74);
  ctx.restore();
}

function drawCenterPanel(title, lines, hint) {
  ctx.save();
  ctx.fillStyle = "rgba(8, 10, 30, 0.72)";
  const pw = W - 72;
  const ph = 150 + lines.length * 34;
  ctx.beginPath();
  ctx.roundRect(36, H / 2 - ph / 2 - 30, pw, ph, 18);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 44px system-ui, sans-serif";
  ctx.fillText(title, W / 2, H / 2 - ph / 2 + 24);
  ctx.fillStyle = "#ffffff";
  ctx.font = "22px system-ui, sans-serif";
  lines.forEach((line, i) => {
    ctx.fillText(line, W / 2, H / 2 - ph / 2 + 84 + i * 34);
  });
  if (hint) {
    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 20px system-ui, sans-serif";
    ctx.fillText(hint, W / 2, H / 2 + ph / 2 - 58);
  }
  ctx.restore();
}

function update(dt) {
  if (state.mode !== "playing") return;
  state.elapsed += dt;
  state.timeLeft -= dt;
  state.caughtFlash = Math.max(0, state.caughtFlash - dt);

  // Move the basket: keys first, pointer overrides while held.
  let dir = 0;
  if (state.keys["ArrowLeft"] || state.keys["a"] || state.keys["A"]) dir -= 1;
  if (state.keys["ArrowRight"] || state.keys["d"] || state.keys["D"]) dir += 1;
  basket.x += dir * BASKET_SPEED * dt;
  if (state.pointerX !== null) {
    const target = state.pointerX - BASKET_W / 2;
    const diff = target - basket.x;
    const step = BASKET_SPEED * 1.4 * dt;
    basket.x += Math.max(-step, Math.min(step, diff));
  }
  basket.x = Math.max(0, Math.min(W - BASKET_W, basket.x));

  // Spawn stars, faster as the clock runs down.
  state.spawnIn -= dt;
  if (state.spawnIn <= 0) {
    spawnStar();
    const base = 0.52 - Math.min(0.22, state.elapsed * 0.003);
    state.spawnIn = base * (0.7 + Math.random() * 0.6);
  }

  // Move stars and catch them.
  const rimY = BASKET_Y - 2;
  for (let i = state.stars.length - 1; i >= 0; i--) {
    const s = state.stars[i];
    s.y += s.vy * dt;
    s.x += s.vx * dt;
    s.rot += s.spin * dt;
    s.twinkle += dt * 4;
    const inBasket =
      s.y + s.r >= rimY &&
      s.y <= rimY + BASKET_H + 10 &&
      s.x > basket.x - 4 &&
      s.x < basket.x + BASKET_W + 4;
    if (inBasket) {
      state.score += s.value;
      state.caughtFlash = 0.18;
      state.floaters.push({ x: s.x, y: rimY - 8, vy: -46, life: 0.8, text: "+" + s.value, rare: s.rare });
      state.stars.splice(i, 1);
    } else if (s.y - s.r > H) {
      state.stars.splice(i, 1);
    }
  }

  // Float the "+1" / "+3" popups upward and fade them out.
  for (let i = state.floaters.length - 1; i >= 0; i--) {
    const f = state.floaters[i];
    f.y += f.vy * dt;
    f.life -= dt;
    if (f.life <= 0) state.floaters.splice(i, 1);
  }

  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    state.mode = "over";
    if (state.score > state.best) {
      state.best = state.score;
      try {
        localStorage.setItem("starCatcherBest", String(state.best));
      } catch (e) {
        // Best score is a nicety; the game works without storage.
      }
    }
  }
}

function render(t) {
  drawSky(t);
  for (const s of state.stars) {
    const pulse = 0.75 + 0.25 * Math.sin(s.twinkle);
    ctx.globalAlpha = pulse;
    drawStar(
      s.x,
      s.y,
      s.r,
      s.rot,
      s.rare ? "#ff8fd1" : "#ffd166",
      s.rare ? "#ff8fd1" : "#ffd166"
    );
    ctx.globalAlpha = 1;
  }
  drawBasket();
  // Floating score popups.
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 24px system-ui, sans-serif";
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.4));
    ctx.fillStyle = f.rare ? "#ff8fd1" : "#ffd166";
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
  drawHud();

  if (state.mode === "start") {
    drawCenterPanel(
      "STAR CATCHER",
      ["Catch the falling stars in your basket.", "← → or A / D to move — or drag.", "60 seconds. How many can you catch?"],
      "Press SPACE or tap to start"
    );
  } else if (state.mode === "over") {
    const isBest = state.score >= state.best && state.score > 0;
    drawCenterPanel(
      "TIME'S UP!",
      [
        "You caught " + state.score + " star" + (state.score === 1 ? "" : "s") + ".",
        "Best: " + state.best + (isBest ? "  — new best!" : ""),
      ],
      "Press R or tap to play again"
    );
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render(now / 1000);
  requestAnimationFrame(loop);
}

function canvasX(clientX) {
  const rect = canvas.getBoundingClientRect();
  return ((clientX - rect.left) / rect.width) * W;
}

window.addEventListener("keydown", (e) => {
  if (["ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
  state.keys[e.key] = true;
  if (state.mode === "start" && (e.key === " " || e.key === "Enter")) resetGame();
  if (state.mode === "over" && (e.key === "r" || e.key === "R" || e.key === " " || e.key === "Enter")) resetGame();
});

window.addEventListener("keyup", (e) => {
  state.keys[e.key] = false;
});

canvas.addEventListener("pointerdown", (e) => {
  state.pointerX = canvasX(e.clientX);
  if (state.mode === "start" || state.mode === "over") resetGame();
});
canvas.addEventListener("pointermove", (e) => {
  if (e.buttons > 0 || e.pointerType === "touch") state.pointerX = canvasX(e.clientX);
});
canvas.addEventListener("pointerup", () => {
  state.pointerX = null;
});
canvas.addEventListener("pointerleave", () => {
  state.pointerX = null;
});

document.addEventListener("visibilitychange", () => {
  last = performance.now();
});

requestAnimationFrame(loop);
