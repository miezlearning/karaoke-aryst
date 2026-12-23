import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Karist dark TV palette in ASS BGR format (&HBBGGRR&) matching public/style.css
export const C_BG = "&H110F0D&"; // #0d0f11
export const C_VINYL = "&H100D0B&"; // #0b0d10
export const C_GROOVE = "&H27201C&"; // #1c2027
export const C_PLATTER = "&H1E1916&"; // #16191e
export const C_PLATTER_RIM = "&H3A312B&"; // #2b313a
export const C_SURFACE = "&H1B1816&"; // #16181b
export const C_SURFACE_2 = "&H25211E&"; // #1e2125
export const C_HAIRLINE = "&H2F2A26&"; // #262a2f
export const C_HAIRLINE_STRONG = "&H403A34&"; // #343a40
export const C_TEXT = "&HFAF6F3&"; // #f3f6fa
export const C_TEXT_2 = "&HDFD6CF&"; // #cfd6df
export const C_MUTED = "&HA79E95&"; // #959ea7
export const C_DIM = "&H787068&"; // #687078
export const C_SILVER = "&HA3958C&"; // #8c95a3
export const C_SILVER_HI = "&HE6DDD7&"; // #d7dde6
export const C_ACCENT = "&H26F5C8&"; // #c8f526 electric lime
export const C_ACCENT_INK = "&H110F0D&"; // #0d0f11
export const C_DANGER = "&H5A5CE0&"; // #e05c5a

const CANVAS_W = 1920;
const CANVAS_H = 1080;
const FONT = "Segoe UI";

const DAYS_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function r(n) {
  return Math.round(Number(n) || 0);
}

export function escAss(value) {
  return String(value ?? "")
    .replace(/[\r\n\t\x00-\x1f\x7f]+/g, " ")
    .replace(/\\/g, "＼")
    .replace(/\{/g, "(")
    .replace(/\}/g, ")")
    .replace(/\s+/g, " ")
    .trim();
}

export function truncate(text, maxChars) {
  const clean = escAss(text);
  if (!maxChars || clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 3)).trimEnd()}...`;
}

export function wrapLines(text, maxLineChars, maxLines = 2) {
  const clean = escAss(text);
  if (!clean) return "";
  const words = clean.split(" ");
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxLineChars) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      if (lines.length >= maxLines) {
        lines[maxLines - 1] = truncate(`${lines[maxLines - 1]} ${word}`, maxLineChars);
        return lines.join("\\N");
      }
    }
    current = word.length > maxLineChars ? `${word.slice(0, maxLineChars - 3)}...` : word;
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines).join("\\N");
}

function formatClock(date = new Date()) {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatDateId(date = new Date()) {
  const day = DAYS_ID[date.getDay()] || "";
  const num = date.getDate();
  const mon = MONTHS_ID[date.getMonth()] || "";
  const year = date.getFullYear();
  return `${day}, ${num} ${mon} ${year}`;
}

function formatSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, "0");
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${rest}`;
  return `${m}:${rest}`;
}

function padTicket(num) {
  return String(Math.max(0, Math.floor(Number(num) || 0))).padStart(3, "0");
}

export function assShape(pathStr, fillColor, alpha = "00", borderColor = null, borderSize = 0) {
  const bord = borderColor && borderSize > 0
    ? `\\bord${r(borderSize)}\\3c${borderColor}\\3a&H${alpha}&`
    : "\\bord0";
  return `{\\an7\\pos(0,0)${bord}\\shad0\\1c${fillColor}\\1a&H${alpha}&\\p1}${pathStr}{\\p0}`;
}

export function assRect(x, y, w, h, color, alpha = "00") {
  const x0 = r(x);
  const y0 = r(y);
  const x1 = r(x + w);
  const y1 = r(y + h);
  return assShape(`m ${x0} ${y0} l ${x1} ${y0} ${x1} ${y1} ${x0} ${y1}`, color, alpha);
}

export function assRoundedRect(x, y, w, h, radius, color, alpha = "00", borderColor = null, borderSize = 0) {
  const x0 = r(x);
  const y0 = r(y);
  const x1 = r(x + w);
  const y1 = r(y + h);
  const rad = Math.max(0, Math.min(radius, w / 2, h / 2));
  if (rad <= 0) {
    return assShape(`m ${x0} ${y0} l ${x1} ${y0} ${x1} ${y1} ${x0} ${y1}`, color, alpha, borderColor, borderSize);
  }
  const k = 0.55228475 * rad;
  const p = [
    `m ${r(x0 + rad)} ${y0}`,
    `l ${r(x1 - rad)} ${y0}`,
    `b ${r(x1 - rad + k)} ${y0} ${x1} ${r(y0 + rad - k)} ${x1} ${r(y0 + rad)}`,
    `l ${x1} ${r(y1 - rad)}`,
    `b ${x1} ${r(y1 - rad + k)} ${r(x1 - rad + k)} ${y1} ${r(x1 - rad)} ${y1}`,
    `l ${r(x0 + rad)} ${y1}`,
    `b ${r(x0 + rad - k)} ${y1} ${x0} ${r(y1 - rad + k)} ${x0} ${r(y1 - rad)}`,
    `l ${x0} ${r(y0 + rad)}`,
    `b ${x0} ${r(y0 + rad - k)} ${r(x0 + rad - k)} ${y0} ${r(x0 + rad)} ${y0}`,
  ].join(" ");
  return assShape(p, color, alpha, borderColor, borderSize);
}

export function assCircle(cx, cy, radius, fillColor, alpha = "00", borderColor = null, borderSize = 0) {
  const k = 0.55228475 * radius;
  const p = [
    `m ${r(cx)} ${r(cy - radius)}`,
    `b ${r(cx + k)} ${r(cy - radius)} ${r(cx + radius)} ${r(cy - k)} ${r(cx + radius)} ${r(cy)}`,
    `b ${r(cx + radius)} ${r(cy + k)} ${r(cx + k)} ${r(cy + radius)} ${r(cx)} ${r(cy + radius)}`,
    `b ${r(cx - k)} ${r(cy + radius)} ${r(cx - radius)} ${r(cy + k)} ${r(cx - radius)} ${r(cy)}`,
    `b ${r(cx - radius)} ${r(cy - k)} ${r(cx - k)} ${r(cy - radius)} ${r(cx)} ${r(cy - radius)}`,
  ].join(" ");
  return assShape(p, fillColor, alpha, borderColor, borderSize);
}

export function assRingArc(cx, cy, rOuter, rInner, progress, color, alpha = "00", steps = 72) {
  const prog = Math.max(0, Math.min(1, Number(progress) || 0));
  if (prog <= 0.002) return "";
  const segs = Math.max(12, Math.round(steps * prog));
  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + prog * Math.PI * 2;
  const ptsOuter = [];
  const ptsInner = [];
  for (let i = 0; i <= segs; i += 1) {
    const a = startAngle + ((endAngle - startAngle) * i) / segs;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ptsOuter.push(`${r(cx + cos * rOuter)} ${r(cy + sin * rOuter)}`);
    ptsInner.push(`${r(cx + cos * rInner)} ${r(cy + sin * rInner)}`);
  }
  const innerRev = ptsInner.reverse();
  const pathStr = `m ${ptsOuter[0]} l ${ptsOuter.slice(1).join(" ")} ${innerRev.join(" ")}`;
  return assShape(pathStr, color, alpha);
}

export function assRingSegment(cx, cy, rOuter, rInner, startDeg, sweepDeg, color, alpha = "00", steps = 20) {
  const start = (startDeg * Math.PI) / 180;
  const end = ((startDeg + sweepDeg) * Math.PI) / 180;
  const ptsOuter = [];
  const ptsInner = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = start + ((end - start) * i) / steps;
    ptsOuter.push(`${r(cx + Math.cos(a) * rOuter)} ${r(cy + Math.sin(a) * rOuter)}`);
    ptsInner.push(`${r(cx + Math.cos(a) * rInner)} ${r(cy + Math.sin(a) * rInner)}`);
  }
  return assShape(`m ${ptsOuter[0]} l ${ptsOuter.slice(1).join(" ")} ${ptsInner.reverse().join(" ")}`, color, alpha);
}

export function assLine(x1, y1, x2, y2, thickness, color, alpha = "00") {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (thickness / 2);
  const ny = (dx / len) * (thickness / 2);
  const p = [
    `m ${r(x1 + nx)} ${r(y1 + ny)}`,
    `l ${r(x2 + nx)} ${r(y2 + ny)}`,
    `${r(x2 - nx)} ${r(y2 - ny)}`,
    `${r(x1 - nx)} ${r(y1 - ny)}`,
  ].join(" ");
  return assShape(p, color, alpha);
}

export function assTriangle(x1, y1, x2, y2, x3, y3, color, alpha = "00") {
  return assShape(`m ${r(x1)} ${r(y1)} l ${r(x2)} ${r(y2)} ${r(x3)} ${r(y3)}`, color, alpha);
}

export function assText(x, y, align, text, opts = {}) {
  const size = r(opts.size || 32);
  const color = opts.color || C_TEXT;
  const bold = opts.bold ? 1 : 0;
  const alpha = opts.alpha || "00";
  const shadow = r(opts.shadow || 0);
  const fsp = opts.spacing ? `\\fsp${opts.spacing}` : "";
  return `{\\an${align}\\pos(${r(x)},${r(y)})\\fn${FONT}\\fs${size}\\b${bold}\\bord0\\shad${shadow}\\1c${color}\\1a&H${alpha}&${fsp}}${text}`;
}

// Karist vector K mark matching public/display.html SVG logo
export function assKaristMark(x, y, size = 38, opts = {}) {
  const s = size / 16;
  const stemColor = opts.stemColor || C_ACCENT;
  const armColor = opts.armColor || C_TEXT;
  const dotColor = opts.dotColor || C_ACCENT;
  return [
    assRoundedRect(x + 2.2 * s, y + 2.2 * s, 2.5 * s, 11.6 * s, 1.25 * s, stemColor, "00"),
    assLine(x + 6.4 * s, y + 8 * s, x + 12.6 * s, y + 2.8 * s, 2.2 * s, armColor, "00"),
    assLine(x + 6.4 * s, y + 8 * s, x + 12.8 * s, y + 13.2 * s, 2.2 * s, armColor, "00"),
    assCircle(x + 13.3 * s, y + 8 * s, 1.45 * s, dotColor, "00"),
  ];
}

export function assKaristBrand(x, y) {
  return [
    ...assKaristMark(x, y, 48),
    assText(x + 64, y + 24, 4, "Karist", { size: 48, color: C_TEXT, bold: true }),
  ];
}

// Large floating pure-vector vinyl turntable mirroring Browser /display (docs/preview-bgm-tv.png)
export function assStudioDisc(cx, cy, { playing = false, scale = 1 } = {}) {
  const s = (v) => v * scale;
  const lines = [
    // Outer platter & dark rim
    assCircle(cx, cy, s(272), C_PLATTER, "00", C_PLATTER_RIM, 2),
    assCircle(cx, cy, s(256), C_VINYL, "00", C_GROOVE, 1),
    // Subtle opposing specular sheen wedges
    assRingSegment(cx, cy, s(250), s(106), -125, 42, C_TEXT, "F3", 20),
    assRingSegment(cx, cy, s(250), s(106), 55, 42, C_TEXT, "F5", 20),
    // Fine concentric vinyl groove rings
    assRingArc(cx, cy, s(244), s(242.8), 1, C_GROOVE, "00", 80),
    assRingArc(cx, cy, s(230), s(228.8), 1, C_GROOVE, "00", 80),
    assRingArc(cx, cy, s(216), s(214.8), 1, C_GROOVE, "00", 76),
    assRingArc(cx, cy, s(202), s(200.8), 1, C_GROOVE, "00", 76),
    assRingArc(cx, cy, s(188), s(186.8), 1, C_GROOVE, "00", 72),
    assRingArc(cx, cy, s(174), s(172.8), 1, C_GROOVE, "00", 72),
    assRingArc(cx, cy, s(160), s(158.8), 1, C_GROOVE, "00", 68),
    assRingArc(cx, cy, s(146), s(144.8), 1, C_GROOVE, "00", 68),
    assRingArc(cx, cy, s(132), s(130.8), 1, C_GROOVE, "00", 64),
    assRingArc(cx, cy, s(118), s(116.8), 1, C_GROOVE, "00", 60),
    // Dark matte center label + layered metallic silver spindle matching Browser vinyl
    assCircle(cx, cy, s(104), C_SURFACE, "00", C_PLATTER_RIM, 2),
    assRingArc(cx, cy, s(98), s(96.8), 1, C_HAIRLINE_STRONG, "00", 56),
    assCircle(cx, cy, s(22), C_SILVER, "00", C_PLATTER_RIM, 1),
    assCircle(cx, cy, s(13), C_SILVER_HI, "00"),
  ];

  // Metallic silver tonearm mirroring Browser SVG
  const pivotX = cx + s(252);
  const pivotY = cy - s(210);
  const elbowX = playing ? cx + s(216) : cx + s(266);
  const elbowY = playing ? cy - s(22) : cy - s(8);
  const tipX = playing ? cx + s(168) : cx + s(254);
  const tipY = playing ? cy + s(46) : cy + s(78);

  lines.push(
    assCircle(pivotX, pivotY, s(34), C_PLATTER, "00", C_HAIRLINE_STRONG, 2),
    assCircle(pivotX, pivotY, s(13), C_SILVER, "00"),
    assLine(pivotX, pivotY, elbowX, elbowY, s(9), C_SILVER_HI, "00"),
    assLine(elbowX, elbowY, tipX, tipY, s(9), C_SILVER_HI, "00"),
    assLine(
      elbowX + (tipX - elbowX) * 0.68,
      elbowY + (tipY - elbowY) * 0.68,
      tipX,
      tipY,
      s(20),
      C_PLATTER_RIM,
      "00",
    ),
    assCircle(tipX - (playing ? s(4) : 0), tipY + s(2), s(5), playing ? C_ACCENT : C_MUTED, "00"),
  );

  return lines;
}

export function ensureChimeWav() {
  const target = path.join(os.tmpdir(), "karist-chime.wav");
  try {
    if (fs.existsSync(target) && fs.statSync(target).size > 1024) return target;
  } catch {
    // Regenerate chime WAV below.
  }

  const sampleRate = 44100;
  const durationSec = 0.72;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    let sample = 0;
    const env1 = t < 0.01 ? t / 0.01 : Math.exp(-t * 5.2);
    sample += Math.sin(2 * Math.PI * 523.25 * t) * 0.24 * env1;
    sample += Math.sin(2 * Math.PI * 1046.5 * t) * 0.06 * env1;
    if (t >= 0.16) {
      const t2 = t - 0.16;
      const env2 = t2 < 0.01 ? t2 / 0.01 : Math.exp(-t2 * 4.5);
      sample += Math.sin(2 * Math.PI * 783.99 * t2) * 0.26 * env2;
      sample += Math.sin(2 * Math.PI * 1567.98 * t2) * 0.05 * env2;
    }
    const clamped = Math.max(-0.95, Math.min(0.95, sample));
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }

  try {
    fs.writeFileSync(target, buf);
    return target;
  } catch {
    return null;
  }
}

const INTRO_SCRIM_ALPHA = {
  light: "6B",
  medium: "47",
  dark: "29",
};

function scrimOpacityToAssAlpha(opacityPct, fallbackDim = "medium") {
  if (opacityPct !== null && opacityPct !== undefined && opacityPct !== "") {
    const num = Number(opacityPct);
    if (Number.isFinite(num)) {
      const pct = Math.max(50, Math.min(88, Math.round(num)));
      return Math.round(((100 - pct) / 100) * 255)
        .toString(16)
        .toUpperCase()
        .padStart(2, "0");
    }
  }
  return INTRO_SCRIM_ALPHA[fallbackDim] || "47";
}

// Mirrors docs/preview-display.png: centered Antrian Berikutnya, giant lime 004, Meja 3, hairline, ring + title
export function buildIntroOverlay(intro, { hasBg = false, dim = "medium", opacity = null } = {}) {
  if (!intro) return "";
  const bgAlpha = hasBg ? scrimOpacityToAssAlpha(opacity, dim) : "00";
  const totalMs = Math.max(1000, (Number(intro.totalSec) || 8) * 1000);
  const remainingMs = Math.max(0, Number(intro.endsAt) - Date.now());
  const progress = Math.max(0, Math.min(1, remainingMs / totalMs));
  const leftSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const urgent = leftSec > 0 && leftSec <= 3;
  const ringColor = urgent ? C_ACCENT : C_TEXT_2;
  const numColor = urgent ? C_ACCENT : C_TEXT;
  const numStr = padTicket(intro.number);
  const labelStr = truncate(intro.label || "Meja", 22);

  if (intro.sameTicket) {
    const titleLines = wrapLines(intro.title || "Menyiapkan Lagu", 30, 2);
    const isTwoLines = titleLines.includes("\\N");
    const headY = isTwoLines ? 116 : 148;
    const ringCy = isTwoLines ? 378 : 420;
    const titleSize = isTwoLines ? 86 : 100;
    const titleY = isTwoLines ? 698 : 708;
    const subY = isTwoLines ? 874 : 832;
    const headLine = `{\\b1\\1c${C_ACCENT}}Lagu Berikutnya    {\\b1\\1c${C_TEXT}\\fs64}${numStr} {\\b0\\1c${C_MUTED}}·{\\b1\\1c${C_TEXT}} ${labelStr}`;
    return [
      assRect(0, 0, CANVAS_W, CANVAS_H, C_BG, bgAlpha),
      assText(CANVAS_W / 2, headY, 5, headLine, { size: 70, color: C_ACCENT, bold: true, shadow: 2 }),
      assRingArc(CANVAS_W / 2, ringCy, 178, 162, 1, C_HAIRLINE_STRONG, "00", 72),
      assRingArc(CANVAS_W / 2, ringCy, 178, 162, progress, ringColor, "00", 72),
      assText(CANVAS_W / 2, ringCy - 24, 5, String(leftSec), { size: 164, color: numColor, bold: true, shadow: 3 }),
      assText(CANVAS_W / 2, ringCy + 82, 5, "Detik", { size: 36, color: C_TEXT_2, bold: false }),
      assText(CANVAS_W / 2, titleY, 5, titleLines, { size: titleSize, color: C_TEXT, bold: true, shadow: 3 }),
      assText(CANVAS_W / 2, subY, 5, "Tarik Napas Sebentar, Lagu ke-2 Segera Diputar", { size: 46, color: C_TEXT_2, bold: false }),
    ].filter(Boolean).join("\n");
  }

  const titleOne = truncate(intro.title || "Menyiapkan Lagu", 32);
  return [
    assRect(0, 0, CANVAS_W, CANVAS_H, C_BG, bgAlpha),
    assText(CANVAS_W / 2, 136, 5, "Antrian Berikutnya", { size: 84, color: C_TEXT_2, bold: false, shadow: 2 }),
    assText(CANVAS_W / 2, 404, 5, numStr, { size: 436, color: C_ACCENT, bold: true, shadow: 3, spacing: 6 }),
    assText(CANVAS_W / 2, 636, 5, labelStr, { size: 96, color: C_TEXT, bold: true, shadow: 2 }),
    assRect(96, 728, 1728, 1, C_HAIRLINE, "00"),
    assRingArc(436, 890, 90, 80, 1, C_HAIRLINE_STRONG, "00", 64),
    assRingArc(436, 890, 90, 80, progress, ringColor, "00", 64),
    assText(436, 872, 5, String(leftSec), { size: 72, color: numColor, bold: true }),
    assText(436, 932, 5, "Detik", { size: 26, color: C_TEXT_2, bold: false }),
    assText(568, 856, 4, titleOne, { size: 58, color: C_TEXT, bold: true }),
    assText(568, 928, 4, "Silakan Menuju ke Mic, Lagu Segera Dimulai", { size: 36, color: C_TEXT_2, bold: false }),
  ].filter(Boolean).join("\n");
}

// Shown between Intro countdown end and mpv first decoded frame to prevent black screen
export function buildLoadingOverlay(current) {
  if (!current) return "";
  const rawTitle = String(current.title || "").trim();
  const cleanTitle = rawTitle && rawTitle !== "Menyiapkan..." ? rawTitle : "Lagu Karaoke";
  const titleLines = wrapLines(cleanTitle, 32, 2);
  const isTwoLines = titleLines.includes("\\N");
  const numStr = padTicket(current.number);
  const labelStr = truncate(current.label || "Meja", 22);
  return [
    assRect(0, 0, CANVAS_W, CANVAS_H, C_BG, "00"),
    assText(CANVAS_W / 2, 220, 5, "Memulai Lagu", { size: 56, color: C_ACCENT, bold: true, shadow: 2 }),
    assText(CANVAS_W / 2, 376, 5, numStr, { size: 168, color: C_ACCENT, bold: true, shadow: 3, spacing: 4 }),
    assText(CANVAS_W / 2, 516, 5, labelStr, { size: 80, color: C_TEXT, bold: true, shadow: 2 }),
    assRect(240, 608, 1440, 1, C_HAIRLINE, "00"),
    assText(CANVAS_W / 2, isTwoLines ? 724 : 716, 5, titleLines, {
      size: isTwoLines ? 64 : 72,
      color: C_TEXT,
      bold: true,
      shadow: 2,
    }),
    assText(CANVAS_W / 2, 892, 5, "Menyiapkan video di layar, mohon tunggu sebentar", {
      size: 40,
      color: C_TEXT_2,
      bold: false,
    }),
  ].filter(Boolean).join("\n");
}

// Mirrors Browser /display idle layout, scaled for 5-10m cafe/venue TV readability
export function buildIdleOverlay({ bgm, nextUp, queueCount = 0, hasBg = false, dim = "medium", opacity = null } = {}) {
  const now = new Date();
  const playingTrack = bgm?.playingTrack || null;
  const bgAlpha = hasBg ? scrimOpacityToAssAlpha(opacity, dim) : "00";
  const txtShadow = hasBg ? 2 : 0;

  const lines = [
    assRect(0, 0, CANVAS_W, CANVAS_H, C_BG, bgAlpha),
    // Top bar
    ...assKaristBrand(84, 38),
    assText(1836, 62, 6, formatDateId(now), { size: 40, color: C_TEXT_2, bold: false, shadow: txtShadow }),
    assRect(0, 124, CANVAS_W, 1, C_HAIRLINE, "00"),

    // Left column
    assText(84, 284, 4, formatClock(now), { size: 228, color: C_TEXT, bold: true, shadow: txtShadow }),
    assText(84, 496, 4, "Silakan Pilih Lagu", { size: 96, color: C_TEXT, bold: true, shadow: txtShadow }),
    assText(84, 638, 4, "Sebutkan Judul Lagu dan\\NNomor Meja ke Operator", { size: 52, color: C_TEXT_2, bold: false, shadow: txtShadow }),
    assRect(84, 764, 980, 1, C_HAIRLINE, "00"),
  ];

  if (nextUp) {
    const rawIdleTitle = String(nextUp.title || "").trim();
    const idleNextTitle = rawIdleTitle && rawIdleTitle !== "Menyiapkan..." ? rawIdleTitle : "Menyiapkan Lagu";
    const queueRow = `{\\b1\\1c${C_ACCENT}\\fs62}${padTicket(nextUp.number)}  {\\b1\\1c${C_TEXT}\\fs50}${truncate(nextUp.label || "Meja", 14)}  {\\b0\\1c${C_MUTED}\\fs40}·  {\\1c${C_TEXT_2}\\fs40}${truncate(idleNextTitle, 20)}`;
    lines.push(
      assRoundedRect(84, 804, 980, 176, 16, C_SURFACE, hasBg ? "12" : "00", C_HAIRLINE_STRONG, 1),
      assText(124, 846, 4, "Antrian Berikutnya", { size: 30, color: C_MUTED, bold: false }),
      assText(124, 918, 4, queueRow, { size: 50, color: C_TEXT, bold: false }),
    );
  } else {
    lines.push(
      assText(84, 844, 4, `{\\1c${C_MUTED}\\fs36}Kuota      {\\b1\\1c${C_TEXT}\\fs46}Maksimal 2 Lagu per Tiket`, { size: 46, color: C_TEXT, shadow: txtShadow }),
      assText(84, 932, 4, `{\\1c${C_MUTED}\\fs36}Giliran    {\\b1\\1c${C_TEXT}\\fs46}Nomor Dipanggil di Layar Ini`, { size: 46, color: C_TEXT, shadow: txtShadow }),
    );
  }

  // Right column: scaled vector vinyl leaving room for large Musik Latar metadata
  const discCx = 1492;
  const discCy = 416;
  lines.push(...assStudioDisc(discCx, discCy, { playing: Boolean(playingTrack), scale: 0.84 }));

  if (playingTrack) {
    const duration = Math.max(0, Number(playingTrack.duration) || 0);
    const position = Math.max(0, Number(bgm?.position) || 0);
    const progress = duration > 0 ? Math.max(0, Math.min(1, position / duration)) : 0;
    const titleLines = wrapLines(playingTrack.title || "Musik Latar", 28, 2);

    lines.push(
      assText(discCx, 704, 5, "Musik Latar", { size: 34, color: C_MUTED, bold: false, shadow: txtShadow }),
      assText(discCx, 804, 5, titleLines, { size: 48, color: C_TEXT, bold: true, shadow: txtShadow }),
      assRoundedRect(discCx - 210, 916, 420, 8, 4, C_HAIRLINE_STRONG, "00"),
      progress > 0.005 ? assRoundedRect(discCx - 210, 916, Math.max(12, Math.round(420 * progress)), 8, 4, C_ACCENT, "00") : "",
      assText(discCx, 964, 5, duration > 0 ? `${formatSec(position)} / ${formatSec(duration)}` : formatSec(position), {
        size: 34,
        color: C_TEXT_2,
        bold: false,
        shadow: txtShadow,
      }),
    );
  } else {
    const sub = queueCount > 0 ? `${queueCount} Tiket dalam Antrian` : "Musik Latar Siap Diputar";
    lines.push(
      assText(discCx, 744, 5, "Panggung Siap", { size: 52, color: C_TEXT, bold: true, shadow: txtShadow }),
      assText(discCx, 816, 5, sub, { size: 36, color: C_TEXT_2, bold: false, shadow: txtShadow }),
    );
  }

  return lines.filter(Boolean).join("\n");
}

export function buildPauseOverlay() {
  const x = 620;
  const y = 468;
  const w = 680;
  const h = 144;
  return [
    assRoundedRect(x, y, w, h, 20, C_SURFACE, "12", C_HAIRLINE_STRONG, 1),
    assRoundedRect(x + 70, y + 46, 16, 52, 4, C_TEXT, "00"),
    assRoundedRect(x + 98, y + 46, 16, 52, 4, C_TEXT, "00"),
    assText(x + 150, y + 72, 4, "Jeda Oleh Operator", { size: 46, color: C_TEXT, bold: true }),
  ].join("\n");
}

export function buildErrorOverlay(message, current) {
  const x = 240;
  const y = 250;
  const w = 1440;
  const h = 540;
  const songLabel = current
    ? `${padTicket(current.number)}  ·  ${truncate(current.label || "Meja", 18)}  ·  ${truncate(current.title || "", 34)}`
    : "Pemutaran Lagu";
  const errLines = wrapLines(message || "Terjadi kendala saat memutar video", 46, 2);

  return [
    assRect(0, 0, CANVAS_W, CANVAS_H, C_BG, "36"),
    assRoundedRect(x, y, w, h, 24, C_SURFACE, "0A", C_DANGER, 1),
    assCircle(x + 84, y + 92, 11, C_DANGER, "00"),
    assText(x + 114, y + 92, 4, "Video Belum Dapat Diputar", { size: 38, color: C_DANGER, bold: true }),
    assText(x + 72, y + 186, 4, songLabel, { size: 50, color: C_TEXT, bold: true }),
    assText(x + 72, y + 292, 4, errLines, { size: 36, color: C_TEXT_2, bold: false }),
    assRect(x + 72, y + 402, w - 144, 1, C_HAIRLINE, "00"),
    assText(
      x + 72,
      y + 468,
      4,
      "Antrian ditahan. Pilih Coba Putar Lagi, Ganti Lagu, atau Lewati di panel operator",
      { size: 30, color: C_MUTED, bold: false },
    ),
  ].join("\n");
}

// Mirrors Browser dock, raised to 136px for 5-10m TV legibility
export function buildDockOverlay({ current, playback, nextUp } = {}) {
  if (!current) return "";
  const dockY = 944;
  const dockH = CANVAS_H - dockY;
  const duration = Math.max(0, Number(current.duration) || 0);
  const position = Math.max(0, Number(playback?.position) || 0);
  const progress = duration > 0 ? Math.max(0, Math.min(1, position / duration)) : 0;

  const nowHead = `{\\b1\\1c${C_ACCENT}}Sekarang · ${padTicket(current.number)}   {\\b1\\1c${C_TEXT}}${truncate(current.label || "Meja", 16)}`;
  const rawNextTitle = String(nextUp?.title || "").trim();
  const nextTitle = rawNextTitle && rawNextTitle !== "Menyiapkan..." ? rawNextTitle : "Menyiapkan Lagu";
  const nextLine = nextUp
    ? `{\\b1\\1c${C_ACCENT}}${padTicket(nextUp.number)}  {\\b1\\1c${C_TEXT}}${truncate(nextUp.label || "Meja", 12)} {\\b0\\1c${C_MUTED}}· {\\1c${C_TEXT_2}}${truncate(nextTitle, 18)}`
    : `{\\1c${C_MUTED}}Belum ada antrian`;

  const lines = [
    assRect(0, dockY, CANVAS_W, dockH, C_BG, "00"),
    assRect(0, dockY, CANVAS_W, 1, C_HAIRLINE_STRONG, "00"),
    progress > 0.002 ? assRect(0, dockY, Math.max(8, Math.round(CANVAS_W * progress)), 5, C_ACCENT, "00") : "",
    assRoundedRect(40, dockY + 34, 68, 68, 14, C_ACCENT, "00"),
    assTriangle(66, dockY + 52, 66, dockY + 84, 92, dockY + 68, C_ACCENT_INK, "00"),
    assText(132, dockY + 42, 4, nowHead, { size: 34, color: C_TEXT, bold: false }),
    assText(132, dockY + 94, 4, truncate(current.title || "Lagu Karaoke", 34), {
      size: 42,
      color: C_TEXT,
      bold: true,
    }),
    assRect(1044, dockY + 24, 1, 88, C_HAIRLINE_STRONG, "00"),
    assText(1080, dockY + 42, 4, nextUp?.sameTicket ? "Lagu Berikutnya" : "Berikutnya", { size: 30, color: C_MUTED, bold: false }),
    assText(1080, dockY + 94, 4, nextLine, { size: nextUp ? 36 : 34, color: C_TEXT, bold: false }),
    assText(1880, dockY + 68, 6, formatClock(), { size: 44, color: C_TEXT_2, bold: true }),
  ].filter(Boolean);

  return lines.join("\n");
}

export function buildSearchOverlay(searchMirror, hasVideo = false) {
  if (!searchMirror?.active) return "";
  const results = Array.isArray(searchMirror.results) ? searchMirror.results.slice(0, 6) : [];
  const x = hasVideo ? 1144 : 340;
  const y = hasVideo ? 56 : 104;
  const w = hasVideo ? 720 : 1240;
  const h = hasVideo ? 860 : 872;
  const titleMax = hasVideo ? 32 : 58;

  const lines = [
    assRoundedRect(x, y, w, h, 20, C_SURFACE, "0A", C_HAIRLINE_STRONG, 1),
    assText(x + 40, y + 48, 4, "Pencarian Lagu", { size: 22, color: C_MUTED, bold: false }),
    assText(x + 40, y + 96, 4, truncate(searchMirror.query || "Hasil Pencarian", hasVideo ? 26 : 44), {
      size: 40,
      color: C_TEXT,
      bold: true,
    }),
    assText(x + 40, y + 144, 4, "Sebutkan Nomor di Kiri ke Operator", { size: 24, color: C_DIM, bold: false }),
    assRect(x + 40, y + 176, w - 80, 1, C_HAIRLINE, "00"),
  ];

  if (!results.length) {
    lines.push(assText(x + w / 2, y + 360, 5, "Belum ada hasil pencarian", { size: 28, color: C_DIM }));
    return lines.join("\n");
  }

  let rowY = y + 204;
  for (let i = 0; i < results.length; i += 1) {
    const item = results[i];
    const rowH = 88;
    lines.push(assRoundedRect(x + 32, rowY, w - 64, rowH, 12, C_SURFACE_2, "00", C_HAIRLINE, 1));
    lines.push(assRoundedRect(x + 48, rowY + 20, 48, 48, 10, C_BG, "00", C_HAIRLINE_STRONG, 1));
    lines.push(assText(x + 72, rowY + 44, 5, String(i + 1), { size: 26, color: C_ACCENT, bold: true }));
    lines.push(assText(x + 114, rowY + 44, 4, truncate(item.title || "Tanpa Judul", titleMax), {
      size: 26,
      color: C_TEXT,
      bold: false,
    }));
    if (Number(item.duration) > 0) {
      lines.push(assText(x + w - 56, rowY + 44, 6, formatSec(item.duration), {
        size: 22,
        color: C_DIM,
        bold: false,
      }));
    }
    rowY += rowH + 16;
  }

  return lines.join("\n");
}

// Mirrors Browser bell banner, enlarged for 5-10m TV readability
export function buildBellOverlay(bell) {
  if (!bell) return "";
  const x = 340;
  const y = 28;
  const w = 1240;
  const h = 192;
  const numPart = bell.number != null ? `${padTicket(bell.number)}  ` : "";
  const labelPart = truncate(bell.label || "Panggilan Operator", 22);
  const msgPart = truncate(bell.message || "Silakan Menuju ke Mic", 48);
  const bx = x + 84;
  const by = y + 96;
  const callLine = `{\\b1\\1c${C_ACCENT}\\fs62}${numPart}{\\b1\\1c${C_TEXT}\\fs56}${labelPart}`;

  return [
    assRoundedRect(x, y, w, h, 22, C_SURFACE, "0A", C_HAIRLINE_STRONG, 1),
    assRoundedRect(x + 34, y + 46, 100, 100, 18, C_ACCENT, "00"),
    assShape(
      `m ${bx} ${by - 23} ` +
      `b ${bx - 14} ${by - 23} ${bx - 19} ${by - 11} ${bx - 19} ${by + 3} ` +
      `l ${bx - 19} ${by + 10} ${bx - 25} ${by + 16} ${bx + 25} ${by + 16} ${bx + 19} ${by + 10} ${bx + 19} ${by + 3} ` +
      `b ${bx + 19} ${by - 11} ${bx + 14} ${by - 23} ${bx} ${by - 23}`,
      C_ACCENT_INK,
      "00",
    ),
    assRoundedRect(bx - 6, by + 19, 12, 8, 4, C_ACCENT_INK, "00"),
    assText(x + 164, y + 46, 4, "Panggilan Giliran", { size: 32, color: C_MUTED, bold: false }),
    assText(x + 164, y + 102, 4, callLine, { size: 56, color: C_TEXT, bold: true }),
    assText(x + 164, y + 156, 4, msgPart, { size: 34, color: C_TEXT_2, bold: false }),
  ].join("\n");
}
