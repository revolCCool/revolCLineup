import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import ffmpegPath from "ffmpeg-static";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "data");
const CLIPS_DIR = path.join(DATA_DIR, "clips");
const DB_PATH = path.join(DATA_DIR, "lineups.db");
const FORCE = process.argv.includes("--force");

const WIDTH = 640;
const HEIGHT = 360;
const FPS = 24;
const DURATION_SEC = 6;
const TOTAL_FRAMES = FPS * DURATION_SEC;

const MAP_ACCENTS = {
  mirage: [245, 158, 11],
  inferno: [251, 146, 60],
  dust2: [234, 179, 8],
  ancient: [52, 211, 153],
  anubis: [56, 189, 248],
  nuke: [96, 165, 250],
  train: [167, 139, 250],
  vertigo: [244, 114, 182],
  overpass: [45, 212, 191],
};

const GRENADE_COLORS = {
  smoke: [148, 163, 184],
  flash: [254, 240, 138],
  molotov: [249, 115, 22],
  he: [34, 197, 94],
};

const SEED_LINEUPS = [
  {
    title: "Window Smoke from T Spawn",
    map: "mirage",
    side: "T",
    grenade: "smoke",
    fromCallout: "T Spawn",
    toCallout: "Mid Window",
    throwType: "W+Jumpthrow",
    tags: ["mid-control", "instant", "default", "execute"],
    notes:
      "Wedge into the trash can corner outside T Spawn. Aim at the right edge of the wooden door frame under the upper arch, hold D briefly if using instant spawn variant, or tap W+Jumpthrow from the trash can lineup.",
    setpos: "setpos 1296.0 -352.0 -103.97; setang -26.5 -172.3 0.0",
    clipFilename: "seed-mirage-window.mp4",
    posterFilename: "seed-mirage-window.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
  {
    title: "Stairs Smoke from T Roof",
    map: "mirage",
    side: "T",
    grenade: "smoke",
    fromCallout: "T Roof",
    toCallout: "A Stairs",
    throwType: "Left-Click",
    tags: ["a-execute", "triple", "standard"],
    notes:
      "Stand on the first flat ledge of T Roof facing A Site. Aim between the two top beams in the gap of the wooden scaffolding and release with a clean standing left-click.",
    setpos: "setpos 612.0 -1508.0 -47.97; setang -31.2 -136.8 0.0",
    clipFilename: "seed-mirage-stairs.mp4",
    posterFilename: "seed-mirage-stairs.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
  {
    title: "Jungle & Connector Smoke from T Roof",
    map: "mirage",
    side: "T",
    grenade: "smoke",
    fromCallout: "T Roof",
    toCallout: "Jungle / Connector",
    throwType: "Left-Click",
    tags: ["a-execute", "connector", "jungle"],
    notes:
      "Tuck into the center vertical pillar on T Roof facing A Site. Aim at the small dark notch on the right edge of the tall wall beside Palace balcony and left-click throw.",
    setpos: "setpos 528.0 -1560.0 -47.97; setang -29.8 -144.2 0.0",
    clipFilename: "seed-mirage-jungle.mp4",
    posterFilename: "seed-mirage-jungle.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
  {
    title: "CT Ticket Smoke from A Ramp",
    map: "mirage",
    side: "T",
    grenade: "smoke",
    fromCallout: "A Ramp",
    toCallout: "CT Ticket",
    throwType: "Jumpthrow",
    tags: ["a-execute", "ticket", "ct-spawn"],
    notes:
      "Stand in the corner behind the wooden box outside Tetris/A Ramp. Aim at the middle of the horizontal crossbar protruding from the building roof edge and jumpthrow.",
    setpos: "setpos 438.0 -1610.0 -167.97; setang -37.4 -118.6 0.0",
    clipFilename: "seed-mirage-ct-ticket.mp4",
    posterFilename: "seed-mirage-ct-ticket.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
  {
    title: "B Market Window Smoke from Apps",
    map: "mirage",
    side: "T",
    grenade: "smoke",
    fromCallout: "B Apartments",
    toCallout: "Market Window",
    throwType: "Jumpthrow",
    tags: ["b-execute", "kitchen", "market"],
    notes:
      "Wedge into the recessed corner of the back wall on the ledge outside B Apartments. Aim at the top-right corner of the blue doorway frame across the alley and jumpthrow.",
    setpos: "setpos -1160.0 812.0 -103.97; setang -28.0 -138.4 0.0",
    clipFilename: "seed-mirage-market-window.mp4",
    posterFilename: "seed-mirage-market-window.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
  {
    title: "Coffins Smoke from Banana",
    map: "inferno",
    side: "T",
    grenade: "smoke",
    fromCallout: "Banana",
    toCallout: "B Coffins",
    throwType: "Left-Click",
    tags: ["b-execute", "coffins", "standard"],
    notes:
      "Back up against the yellow wall beside the logs in Banana. Aim at the top tip of the dark metal pole sticking up behind the brick roof and release with left-click.",
    setpos: "setpos 532.0 2180.0 132.03; setang -24.1 84.5 0.0",
    clipFilename: "seed-inferno-coffins.mp4",
    posterFilename: "seed-inferno-coffins.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
  {
    title: "CT Spawn Smoke from Banana",
    map: "inferno",
    side: "T",
    grenade: "smoke",
    fromCallout: "Banana",
    toCallout: "B CT Spawn",
    throwType: "Left-Click",
    tags: ["b-execute", "ct-spawn", "cross"],
    notes:
      "Stand in front of the wooden barrels on the left side of Banana. Aim at the bottom-left corner of the bright white window shutter on the tower wall and left-click.",
    setpos: "setpos 468.0 2274.0 132.03; setang -27.5 62.3 0.0",
    clipFilename: "seed-inferno-ct-spawn.mp4",
    posterFilename: "seed-inferno-ct-spawn.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
  {
    title: "Arch / Long Smoke from Top Mid",
    map: "inferno",
    side: "T",
    grenade: "smoke",
    fromCallout: "Top Mid",
    toCallout: "A Arch / Long",
    throwType: "Left-Click",
    tags: ["a-split", "mid-control", "arch"],
    notes:
      "Align yourself on the middle drain grate at the start of Mid facing up the hill. Aim slightly right of the second dark hanging wire directly above the roof peak and throw.",
    setpos: "setpos 820.0 640.0 131.03; setang -21.8 18.2 0.0",
    clipFilename: "seed-inferno-arch.mp4",
    posterFilename: "seed-inferno-arch.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
  {
    title: "Car / Sandbags Molotov from Banana",
    map: "inferno",
    side: "T",
    grenade: "molotov",
    fromCallout: "Bottom Banana",
    toCallout: "Car / Sandbags",
    throwType: "Run+Jumpthrow",
    tags: ["entry", "clear", "anti-aggression"],
    notes:
      "From behind half-wall protection at the start of Banana, aim just above the corner chimney edge along the roof line. Take two quick steps and release with a run-jumpthrow.",
    setpos: "setpos 615.0 1890.0 130.03; setang -19.6 92.8 0.0",
    clipFilename: "seed-inferno-car-molly.mp4",
    posterFilename: "seed-inferno-car-molly.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
  {
    title: "Xbox Smoke from T Spawn",
    map: "dust2",
    side: "T",
    grenade: "smoke",
    fromCallout: "T Spawn",
    toCallout: "Mid Xbox",
    throwType: "Jumpthrow",
    tags: ["mid-control", "catwalk", "short-a"],
    notes:
      "Walk into the corner along the T Spawn back wall facing Mid doors. Aim at the dark horizontal shadow intersection above the second window on the far left building and jumpthrow.",
    setpos: "setpos -472.0 -780.0 116.03; setang -33.0 87.4 0.0",
    clipFilename: "seed-dust2-xbox.mp4",
    posterFilename: "seed-dust2-xbox.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
  {
    title: "A Long Corner Pop Flash",
    map: "dust2",
    side: "CT",
    grenade: "flash",
    fromCallout: "A Long Blue / Pit",
    toCallout: "Long Corner",
    throwType: "Left-Click",
    tags: ["pop-flash", "peek", "retake", "long-doors"],
    notes:
      "Hug the wall behind the blue dumpster facing Long Corner. Aim at the bright tip of the overhang above the doorway edge and left-click so it pops cleanly behind your teammate peeking.",
    setpos: "setpos 1240.0 620.0 0.03; setang -22.5 -108.1 0.0",
    clipFilename: "seed-dust2-long-flash.mp4",
    posterFilename: "seed-dust2-long-flash.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
  {
    title: "Mid Red Room Smoke from T Spawn",
    map: "ancient",
    side: "T",
    grenade: "smoke",
    fromCallout: "T Spawn",
    toCallout: "Mid Red Room",
    throwType: "W+Jumpthrow",
    tags: ["mid-control", "window", "instant"],
    notes:
      "Stand centered against the moss-covered pillar in T Spawn. Aim directly at the vertical crease between the two stone blocks just above the temple archway and tap W+Jumpthrow.",
    setpos: "setpos -510.0 -2240.0 -95.97; setang -34.2 89.0 0.0",
    clipFilename: "seed-ancient-red-room.mp4",
    posterFilename: "seed-ancient-red-room.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
  {
    title: "Mid Connector Smoke from Canal",
    map: "anubis",
    side: "T",
    grenade: "smoke",
    fromCallout: "Canal",
    toCallout: "Mid Connector",
    throwType: "Left-Click",
    tags: ["b-split", "mid-control", "canal"],
    notes:
      "Press against the lower stone steps facing the bridge side wall. Aim directly in the middle of the bright sunlight patch on the right archway face and left-click throw.",
    setpos: "setpos -420.0 180.0 -63.97; setang -25.4 41.7 0.0",
    clipFilename: "seed-anubis-connector.mp4",
    posterFilename: "seed-anubis-connector.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
  {
    title: "Outside Secret Cross Smoke from T Spawn",
    map: "nuke",
    side: "T",
    grenade: "smoke",
    fromCallout: "T Spawn",
    toCallout: "Outside Secret Cross",
    throwType: "Jumpthrow",
    tags: ["outside", "wall", "secret", "lurk"],
    notes:
      "Line up with the vertical yellow stripe on the fence outside T Spawn. Aim at the bottom-left corner of the blue shipping sign on the distant silo building and jumpthrow.",
    setpos: "setpos -1540.0 -920.0 -415.97; setang -29.1 12.6 0.0",
    clipFilename: "seed-nuke-outside-cross.mp4",
    posterFilename: "seed-nuke-outside-cross.jpg",
    durationSec: 6,
    verifiedPatch: "CS2 2026",
  },
];

// Minimal crisp 5x7 bitmap font (uppercase, digits, punctuation)
const FONT = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  ">": ["10000", "01000", "00100", "00010", "00100", "01000", "10000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  ":": ["00000", "00100", "00100", "00000", "00100", "00100", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function setPx(buf, x, y, r, g, b, a = 1) {
  const ix = x | 0;
  const iy = y | 0;
  if (ix < 0 || ix >= WIDTH || iy < 0 || iy >= HEIGHT) return;
  const i = (iy * WIDTH + ix) * 3;
  if (a >= 1) {
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
  } else if (a > 0) {
    const inv = 1 - a;
    buf[i] = buf[i] * inv + r * a;
    buf[i + 1] = buf[i + 1] * inv + g * a;
    buf[i + 2] = buf[i + 2] * inv + b * a;
  }
}

function fillRect(buf, x, y, w, h, r, g, b, a = 1) {
  const x0 = Math.max(0, x | 0);
  const y0 = Math.max(0, y | 0);
  const x1 = Math.min(WIDTH, (x + w) | 0);
  const y1 = Math.min(HEIGHT, (y + h) | 0);
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      setPx(buf, px, py, r, g, b, a);
    }
  }
}

function fillCircle(buf, cx, cy, radius, r, g, b, a = 1) {
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const x1 = Math.min(WIDTH - 1, Math.ceil(cx + radius));
  const y1 = Math.min(HEIGHT - 1, Math.ceil(cy + radius));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = px - cx;
      const dy = py - cy;
      if (dx * dx + dy * dy <= r2) {
        setPx(buf, px, py, r, g, b, a);
      }
    }
  }
}

function strokeCircle(buf, cx, cy, radius, thickness, r, g, b, a = 1) {
  const rOuter2 = (radius + thickness * 0.5) ** 2;
  const rInner2 = Math.max(0, radius - thickness * 0.5) ** 2;
  const x0 = Math.max(0, Math.floor(cx - radius - thickness));
  const y0 = Math.max(0, Math.floor(cy - radius - thickness));
  const x1 = Math.min(WIDTH - 1, Math.ceil(cx + radius + thickness));
  const y1 = Math.min(HEIGHT - 1, Math.ceil(cy + radius + thickness));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = px - cx;
      const dy = py - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rInner2 && d2 <= rOuter2) {
        setPx(buf, px, py, r, g, b, a);
      }
    }
  }
}

function drawLine(buf, x0, y0, x1, y1, thickness, r, g, b, a = 1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
  const rad = thickness * 0.5;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const px = x0 + dx * t;
    const py = y0 + dy * t;
    if (rad <= 0.7) {
      setPx(buf, px, py, r, g, b, a);
    } else {
      fillCircle(buf, px, py, rad, r, g, b, a);
    }
  }
}

function drawText(buf, text, x, y, scale, r, g, b, a = 1) {
  const up = text.toUpperCase();
  let cx = x | 0;
  for (let i = 0; i < up.length; i++) {
    const glyph = FONT[up[i]] || FONT[" "];
    for (let gy = 0; gy < 7; gy++) {
      const row = glyph[gy];
      for (let gx = 0; gx < 5; gx++) {
        if (row[gx] === "1") {
          fillRect(buf, cx + gx * scale, y + gy * scale, scale, scale, r, g, b, a);
        }
      }
    }
    cx += 6 * scale;
  }
}

function renderFrame(buf, lineup, frameIdx) {
  const t = frameIdx / (TOTAL_FRAMES - 1); // 0..1
  const sec = frameIdx / FPS;
  const mapCol = MAP_ACCENTS[lineup.map] || [245, 158, 11];
  const utilCol = GRENADE_COLORS[lineup.grenade] || [148, 163, 184];

  // Background tactical dark slate
  for (let y = 0; y < HEIGHT; y++) {
    const grad = y / HEIGHT;
    const br = (12 + grad * 9) | 0;
    const bg = (16 + grad * 11) | 0;
    const bb = (24 + grad * 15) | 0;
    for (let x = 0; x < WIDTH; x++) {
      const i = (y * WIDTH + x) * 3;
      buf[i] = br;
      buf[i + 1] = bg;
      buf[i + 2] = bb;
    }
  }

  // Subtle tactical grid
  for (let x = 0; x < WIDTH; x += 32) {
    fillRect(buf, x, 0, 1, HEIGHT, 35, 45, 62, 0.45);
  }
  for (let y = 0; y < HEIGHT; y += 32) {
    fillRect(buf, 0, y, WIDTH, 1, 35, 45, 62, 0.45);
  }

  // Faint radar rings centered right
  strokeCircle(buf, 320, 195, 120, 1.5, mapCol[0], mapCol[1], mapCol[2], 0.12);
  strokeCircle(buf, 320, 195, 70, 1, utilCol[0], utilCol[1], utilCol[2], 0.12);

  // Subtle architectural tactical silhouette lines (feels like radar blueprint)
  fillRect(buf, 90, 96, 150, 16, 40, 52, 70, 0.55);
  fillRect(buf, 90, 96, 16, 150, 40, 52, 70, 0.55);
  fillRect(buf, 410, 110, 145, 14, 40, 52, 70, 0.55);
  fillRect(buf, 500, 110, 14, 150, 40, 52, 70, 0.55);
  fillRect(buf, 270, 210, 110, 12, 40, 52, 70, 0.55);

  // Coordinates for stand -> apex -> land
  const sx = 128;
  const sy = 238;
  const ax = 310;
  const ay = 104;
  const ex = 492;
  const ey = 178;

  // Phase calculation
  let phaseLabel = "1. STAND POSITION";
  if (sec >= 2 && sec < 4) phaseLabel = "2. ALIGN CROSSHAIR";
  else if (sec >= 4) phaseLabel = "3. THROW & IMPACT";

  // Draw parabolic arc guide
  const arcProgress =
    sec < 2
      ? 0.18
      : sec < 4
        ? 0.18 + ((sec - 2) / 2) * 0.35
        : Math.min(1, 0.53 + ((sec - 4) / 1.45) * 0.47);

  let prevX = sx;
  let prevY = sy;
  for (let i = 1; i <= 40; i++) {
    const p = i / 40;
    const inv = 1 - p;
    const px = inv * inv * sx + 2 * inv * p * ax + p * p * ex;
    const py = inv * inv * sy + 2 * inv * p * ay + p * p * ey;
    if (p <= arcProgress) {
      drawLine(buf, prevX, prevY, px, py, 3, utilCol[0], utilCol[1], utilCol[2], 0.9);
    } else if (i % 2 === 0) {
      drawLine(buf, prevX, prevY, px, py, 1.5, 100, 116, 139, 0.38);
    }
    prevX = px;
    prevY = py;
  }

  // Stand position pulse marker
  const standPulse = 12 + Math.sin(t * Math.PI * 6) * 4;
  strokeCircle(buf, sx, sy, standPulse, 2, mapCol[0], mapCol[1], mapCol[2], 0.7);
  fillCircle(buf, sx, sy, 7, mapCol[0], mapCol[1], mapCol[2], 1);
  fillCircle(buf, sx, sy, 3, 15, 23, 42, 1);

  // Target landing zone marker
  strokeCircle(buf, ex, ey, 14, 1.5, utilCol[0], utilCol[1], utilCol[2], 0.45);
  fillCircle(buf, ex, ey, 4, utilCol[0], utilCol[1], utilCol[2], 0.9);

  // Crosshair aim reference (highlights in phase 2)
  const crossAlpha = sec >= 1.8 && sec <= 4.3 ? 0.95 : 0.38;
  const cx = ax;
  const cy = ay + 12;
  drawLine(buf, cx - 18, cy, cx - 6, cy, 2, 74, 222, 128, crossAlpha);
  drawLine(buf, cx + 6, cy, cx + 18, cy, 2, 74, 222, 128, crossAlpha);
  drawLine(buf, cx, cy - 18, cx, cy - 6, 2, 74, 222, 128, crossAlpha);
  drawLine(buf, cx, cy + 6, cx, cy + 18, 2, 74, 222, 128, crossAlpha);
  fillCircle(buf, cx, cy, 2, 74, 222, 128, crossAlpha);

  if (sec >= 2 && sec <= 4.2) {
    const ringR = 24 + Math.sin(((sec - 2) / 2.2) * Math.PI * 3) * 4;
    strokeCircle(buf, cx, cy, ringR, 1.5, 74, 222, 128, 0.55);
  }

  // Moving grenade dot along trajectory
  {
    const p = arcProgress;
    const inv = 1 - p;
    const gx = inv * inv * sx + 2 * inv * p * ax + p * p * ex;
    const gy = inv * inv * sy + 2 * inv * p * ay + p * p * ey;
    fillCircle(buf, gx, gy, 8, utilCol[0], utilCol[1], utilCol[2], 0.35);
    fillCircle(buf, gx, gy, 5, 255, 255, 255, 1);
  }

  // Impact bloom during phase 3
  if (sec >= 4.7) {
    const imp = Math.min(1, (sec - 4.7) / 0.8);
    const bloomR = 16 + imp * 46;
    if (lineup.grenade === "flash") {
      fillCircle(buf, ex, ey, bloomR * 1.15, 255, 253, 210, (1 - imp * 0.5) * 0.55);
      strokeCircle(buf, ex, ey, bloomR * 1.35, 3, 254, 240, 138, 0.85 * (1 - imp * 0.4));
    } else if (lineup.grenade === "molotov") {
      fillCircle(buf, ex, ey, bloomR, 249, 115, 22, 0.42);
      fillCircle(buf, ex, ey, bloomR * 0.55, 251, 191, 36, 0.55);
    } else {
      fillCircle(buf, ex, ey, bloomR, utilCol[0], utilCol[1], utilCol[2], 0.35);
      strokeCircle(buf, ex, ey, bloomR, 2.5, utilCol[0], utilCol[1], utilCol[2], 0.78);
    }
  }

  // Top HUD bar
  fillRect(buf, 0, 0, WIDTH, 48, 9, 13, 20, 0.88);
  fillRect(buf, 0, 48, WIDTH, 2, mapCol[0], mapCol[1], mapCol[2], 0.85);
  drawText(buf, lineup.map.toUpperCase(), 20, 17, 2, mapCol[0], mapCol[1], mapCol[2], 1);
  drawText(buf, `/ ${lineup.side} / ${lineup.grenade.toUpperCase()}`, 140, 17, 2, 226, 232, 240, 1);

  // Throw type pill right
  fillRect(buf, WIDTH - 196, 11, 178, 26, 30, 41, 59, 0.95);
  drawText(buf, lineup.throwType.slice(0, 13), WIDTH - 186, 17, 2, 250, 204, 21, 1);

  // Callout labels under markers
  const fromShort = lineup.fromCallout.slice(0, 14);
  const toShort = lineup.toCallout.slice(0, 16);
  fillRect(buf, sx - 58, sy + 20, 116, 20, 15, 23, 42, 0.88);
  drawText(buf, fromShort, sx - Math.min(52, fromShort.length * 3.5), sy + 26, 1, 241, 245, 249, 1);

  fillRect(buf, ex - 64, ey + 24, 128, 20, 15, 23, 42, 0.88);
  drawText(buf, toShort, ex - Math.min(58, toShort.length * 3.5), ey + 30, 1, utilCol[0], utilCol[1], utilCol[2], 1);

  // Bottom HUD bar & live timeline
  fillRect(buf, 0, HEIGHT - 54, WIDTH, 54, 9, 13, 20, 0.9);
  drawText(buf, phaseLabel, 20, HEIGHT - 38, 2, 226, 232, 240, 1);
  const timeText = `${sec.toFixed(1)}S / ${DURATION_SEC}.0S`;
  drawText(buf, timeText, WIDTH - 165, HEIGHT - 38, 2, 148, 163, 184, 1);

  // Progress bar
  fillRect(buf, 20, HEIGHT - 16, WIDTH - 40, 6, 30, 41, 59, 1);
  fillRect(buf, 20, HEIGHT - 16, ((WIDTH - 40) * t) | 0, 6, mapCol[0], mapCol[1], mapCol[2], 1);
}

function runFfmpegEncode(lineup, outMp4, outJpg) {
  return new Promise((resolve, reject) => {
    const args = [
      "-y",
      "-f",
      "rawvideo",
      "-vcodec",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "-s",
      `${WIDTH}x${HEIGHT}`,
      "-r",
      String(FPS),
      "-i",
      "-",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-preset",
      "fast",
      "-crf",
      "24",
      "-movflags",
      "+faststart",
      outMp4,
    ];

    const proc = spawn(ffmpegPath, args, { stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    proc.stderr.on("data", (d) => {
      stderr += d.toString();
    });

    const buf = Buffer.alloc(WIDTH * HEIGHT * 3);
    let frame = 0;

    const writeNext = () => {
      while (frame < TOTAL_FRAMES) {
        renderFrame(buf, lineup, frame);
        frame++;
        const ok = proc.stdin.write(buf);
        if (!ok) {
          proc.stdin.once("drain", writeNext);
          return;
        }
      }
      proc.stdin.end();
    };

    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`ffmpeg mp4 failed (${code}): ${stderr}`));
        return;
      }

      // Extract crisp poster at t=3.0s
      const jpgProc = spawn(
        ffmpegPath,
        [
          "-y",
          "-ss",
          "3.0",
          "-i",
          outMp4,
          "-frames:v",
          "1",
          "-q:v",
          "3",
          outJpg,
        ],
        { stdio: ["ignore", "ignore", "pipe"] }
      );
      let jpgErr = "";
      jpgProc.stderr.on("data", (d) => {
        jpgErr += d.toString();
      });
      jpgProc.on("error", reject);
      jpgProc.on("close", (jcode) => {
        if (jcode !== 0) {
          reject(new Error(`ffmpeg poster failed (${jcode}): ${jpgErr}`));
        } else {
          resolve();
        }
      });
    });

    writeNext();
  });
}

function seedDatabase() {
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS lineups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      map TEXT NOT NULL,
      side TEXT NOT NULL CHECK(side IN ('T', 'CT')),
      grenade TEXT NOT NULL CHECK(grenade IN ('smoke', 'flash', 'molotov', 'he')),
      from_callout TEXT NOT NULL,
      to_callout TEXT NOT NULL,
      throw_type TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      setpos TEXT NOT NULL DEFAULT '',
      clip_filename TEXT NOT NULL,
      poster_filename TEXT,
      duration_sec REAL NOT NULL DEFAULT 0,
      is_favorite INTEGER NOT NULL DEFAULT 0,
      verified_patch TEXT NOT NULL DEFAULT 'CS2 2026',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_lineups_map ON lineups(map);
    CREATE INDEX IF NOT EXISTS idx_lineups_side ON lineups(side);
    CREATE INDEX IF NOT EXISTS idx_lineups_grenade ON lineups(grenade);
    CREATE INDEX IF NOT EXISTS idx_lineups_favorite ON lineups(is_favorite);

    CREATE VIRTUAL TABLE IF NOT EXISTS lineups_fts USING fts5(
      title,
      map,
      side,
      grenade,
      from_callout,
      to_callout,
      throw_type,
      tags,
      notes,
      content='lineups',
      content_rowid='id'
    );

    CREATE TRIGGER IF NOT EXISTS lineups_ai AFTER INSERT ON lineups BEGIN
      INSERT INTO lineups_fts(
        rowid, title, map, side, grenade, from_callout, to_callout, throw_type, tags, notes
      ) VALUES (
        new.id, new.title, new.map, new.side, new.grenade, new.from_callout, new.to_callout, new.throw_type, new.tags, new.notes
      );
    END;

    CREATE TRIGGER IF NOT EXISTS lineups_ad AFTER DELETE ON lineups BEGIN
      INSERT INTO lineups_fts(
        lineups_fts, rowid, title, map, side, grenade, from_callout, to_callout, throw_type, tags, notes
      ) VALUES (
        'delete', old.id, old.title, old.map, old.side, old.grenade, old.from_callout, old.to_callout, old.throw_type, old.tags, old.notes
      );
    END;

    CREATE TRIGGER IF NOT EXISTS lineups_au AFTER UPDATE ON lineups BEGIN
      INSERT INTO lineups_fts(
        lineups_fts, rowid, title, map, side, grenade, from_callout, to_callout, throw_type, tags, notes
      ) VALUES (
        'delete', old.id, old.title, old.map, old.side, old.grenade, old.from_callout, old.to_callout, old.throw_type, old.tags, old.notes
      );
      INSERT INTO lineups_fts(
        rowid, title, map, side, grenade, from_callout, to_callout, throw_type, tags, notes
      ) VALUES (
        new.id, new.title, new.map, new.side, new.grenade, new.from_callout, new.to_callout, new.throw_type, new.tags, new.notes
      );
    END;
  `);

  const count = db.prepare("SELECT COUNT(*) as cnt FROM lineups").get().cnt;
  if (count === 0) {
    const stmt = db.prepare(`
      INSERT INTO lineups (
        title, map, side, grenade, from_callout, to_callout, throw_type,
        tags, notes, setpos, clip_filename, poster_filename, duration_sec,
        is_favorite, verified_patch
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `);
    for (const item of SEED_LINEUPS) {
      stmt.run(
        item.title,
        item.map,
        item.side,
        item.grenade,
        item.fromCallout,
        item.toCallout,
        item.throwType,
        JSON.stringify(item.tags),
        item.notes,
        item.setpos,
        item.clipFilename,
        item.posterFilename,
        item.durationSec,
        item.verifiedPatch
      );
    }
    console.log(`Seeded ${SEED_LINEUPS.length} lineups into ${DB_PATH}`);
  } else {
    console.log(`Database already has ${count} lineups; skipping DB insert.`);
  }
  db.close();
}

async function main() {
  if (!ffmpegPath) {
    throw new Error("ffmpeg-static binary path not found.");
  }

  fs.mkdirSync(CLIPS_DIR, { recursive: true });

  let generated = 0;
  let skipped = 0;
  for (const lineup of SEED_LINEUPS) {
    const outMp4 = path.join(CLIPS_DIR, lineup.clipFilename);
    const outJpg = path.join(CLIPS_DIR, lineup.posterFilename);
    if (!FORCE && fs.existsSync(outMp4) && fs.existsSync(outJpg)) {
      skipped++;
      continue;
    }
    process.stdout.write(`Generating ${lineup.clipFilename}... `);
    await renderClip(lineup, outMp4, outJpg);
    generated++;
    console.log("done");
  }

  console.log(`Clips ready: ${generated} generated, ${skipped} skipped.`);
  seedDatabase();
}

async function renderClip(lineup, outMp4, outJpg) {
  await runFfmpegEncode(lineup, outMp4, outJpg);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
