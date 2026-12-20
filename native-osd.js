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
    ...assKaristMark(x, y, 42),
    assText(x + 56, y + 21, 4, "Karist", { size: 42, color: C_TEXT, bold: true }),
  ];
}

// Large floating pure-vector vinyl turntable mirroring Browser /display (docs/preview-bgm-tv.png)
export function assStudioDisc(cx, cy, { playing = false } = {}) {
  const lines = [
    // Outer platter & dark rim
    assCircle(cx, cy, 272, C_PLATTER, "00", C_PLATTER_RIM, 2),
    assCircle(cx, cy, 256, C_VINYL, "00", C_GROOVE, 1),
    // Subtle opposing specular sheen wedges
    assRingSegment(cx, cy, 250, 106, -125, 42, C_TEXT, "F3", 20),
    assRingSegment(cx, cy, 250, 106, 55, 42, C_TEXT, "F5", 20),
    // Fine concentric vinyl groove rings
    assRingArc(cx, cy, 244, 242.8, 1, C_GROOVE, "00", 80),
    assRingArc(cx, cy, 230, 228.8, 1, C_GROOVE, "00", 80),
    assRingArc(cx, cy, 216, 214.8, 1, C_GROOVE, "00", 76),
    assRingArc(cx, cy, 202, 200.8, 1, C_GROOVE, "00", 76),
    assRingArc(cx, cy, 188, 186.8, 1, C_GROOVE, "00", 72),
    assRingArc(cx, cy, 174, 172.8, 1, C_GROOVE, "00", 72),
    assRingArc(cx, cy, 160, 158.8, 1, C_GROOVE, "00", 68),
    assRingArc(cx, cy, 146, 144.8, 1, C_GROOVE, "00", 68),
    assRingArc(cx, cy, 132, 130.8, 1, C_GROOVE, "00", 64),
    assRingArc(cx, cy, 118, 116.8, 1, C_GROOVE, "00", 60),
    // Dark matte center label + layered metallic silver spindle matching Browser vinyl
    assCircle(cx, cy, 104, C_SURFACE, "00", C_PLATTER_RIM, 2),
    assRingArc(cx, cy, 98, 96.8, 1, C_HAIRLINE_STRONG, "00", 56),
    assCircle(cx, cy, 22, C_SILVER, "00", C_PLATTER_RIM, 1),
    assCircle(cx, cy, 13, C_SILVER_HI, "00"),
  ];

  // Metallic silver tonearm mirroring Browser SVG
  const pivotX = cx + 252;
  const pivotY = cy - 210;
  const elbowX = playing ? cx + 216 : cx + 266;
  const elbowY = playing ? cy - 22 : cy - 8;
  const tipX = playing ? cx + 168 : cx + 254;
  const tipY = playing ? cy + 46 : cy + 78;

  lines.push(
    assCircle(pivotX, pivotY, 34, C_PLATTER, "00", C_HAIRLINE_STRONG, 2),
    assCircle(pivotX, pivotY, 13, C_SILVER, "00"),
    assLine(pivotX, pivotY, elbowX, elbowY, 9, C_SILVER_HI, "00"),
    assLine(elbowX, elbowY, tipX, tipY, 9, C_SILVER_HI, "00"),
    assLine(
      elbowX + (tipX - elbowX) * 0.68,
      elbowY + (tipY - elbowY) * 0.68,
      tipX,
      tipY,
      20,
      C_PLATTER_RIM,
      "00",
    ),
    assCircle(tipX - (playing ? 4 : 0), tipY + 2, 5, playing ? C_ACCENT : C_DIM, "00"),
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

// Mirrors docs/preview-display.png: centered Antrian Berikutnya, giant lime 004, Meja 3, hairline, ring + title
export function buildIntroOverlay(intro) {
  if (!intro) return "";
  const totalMs = Math.max(1000, (Number(intro.totalSec) || 8) * 1000);
  const remainingMs = Math.max(0, Number(intro.endsAt) - Date.now());
  const progress = Math.max(0, Math.min(1, remainingMs / totalMs));
  const leftSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const numStr = padTicket(intro.number);
  const labelStr = truncate(intro.label || "Meja", 22);

  if (intro.sameTicket) {
    const titleLines = wrapLines(intro.title || "Menyiapkan Lagu", 34, 2);
    return [
      assRect(0, 0, CANVAS_W, CANVAS_H, C_BG, "00"),
      assText(CANVAS_W / 2, 236, 5, "Lagu Berikutnya", { size: 48, color: C_ACCENT, bold: false }),
      assText(CANVAS_W / 2, 312, 5, `${numStr}  ·  ${labelStr}`, { size: 40, color: C_TEXT_2, bold: false }),
      assText(CANVAS_W / 2, 488, 5, titleLines, { size: 78, color: C_TEXT, bold: true, shadow: 2 }),
      assRect(96, 680, 1728, 1, C_HAIRLINE, "00"),
      assRingArc(616, 836, 70, 63, 1, C_HAIRLINE_STRONG, "00", 64),
      assRingArc(616, 836, 70, 63, progress, C_TEXT_2, "00", 64),
      assText(616, 822, 5, String(leftSec), { size: 54, color: C_TEXT, bold: true }),
      assText(616, 868, 5, "Detik", { size: 20, color: C_MUTED, bold: false }),
      assText(736, 836, 4, "Tarik Napas Sebentar, Lagu ke-2 Segera Diputar", { size: 34, color: C_TEXT_2, bold: false }),
    ].filter(Boolean).join("\n");
  }

  const titleOne = truncate(intro.title || "Menyiapkan Lagu", 38);
  return [
    assRect(0, 0, CANVAS_W, CANVAS_H, C_BG, "00"),
    assText(CANVAS_W / 2, 184, 5, "Antrian Berikutnya", { size: 76, color: C_TEXT_2, bold: false, shadow: 2 }),
    assText(CANVAS_W / 2, 444, 5, numStr, { size: 420, color: C_ACCENT, bold: true, shadow: 3, spacing: 6 }),
    assText(CANVAS_W / 2, 668, 5, labelStr, { size: 78, color: C_TEXT, bold: false, shadow: 2 }),
    assRect(96, 756, 1728, 1, C_HAIRLINE, "00"),
    // Bottom ring + title row mirroring Browser display
    assRingArc(580, 894, 72, 65, 1, C_HAIRLINE_STRONG, "00", 64),
    assRingArc(580, 894, 72, 65, progress, C_TEXT_2, "00", 64),
    assText(580, 880, 5, String(leftSec), { size: 54, color: C_TEXT, bold: true }),
    assText(580, 926, 5, "Detik", { size: 20, color: C_MUTED, bold: false }),
    assText(696, 868, 4, titleOne, { size: 46, color: C_TEXT, bold: true }),
    assText(696, 924, 4, "Silakan Menuju ke Mic, Lagu Segera Dimulai", { size: 28, color: C_MUTED, bold: false }),
  ].filter(Boolean).join("\n");
}

// Mirrors docs/preview-bgm-tv.png: clean topbar, giant clock left + floating vector vinyl turntable right
export function buildIdleOverlay({ bgm, nextUp, queueCount = 0 } = {}) {
  const now = new Date();
  const playingTrack = bgm?.playingTrack || null;

  const lines = [
    assRect(0, 0, CANVAS_W, CANVAS_H, C_BG, "00"),
    // Top bar
    ...assKaristBrand(84, 40),
    assText(1836, 61, 6, formatDateId(now), { size: 34, color: C_TEXT_2, bold: false }),
    assRect(0, 118, CANVAS_W, 1, C_HAIRLINE, "00"),

    // Left column
    assText(84, 304, 4, formatClock(now), { size: 196, color: C_TEXT, bold: true }),
    assText(84, 514, 4, "Silakan Pilih Lagu", { size: 80, color: C_TEXT, bold: true }),
    assText(84, 646, 4, "Sebutkan Judul Lagu dan\\NNomor Meja ke Operator", { size: 42, color: C_TEXT_2, bold: false }),
    assRect(84, 774, 920, 1, C_HAIRLINE, "00"),
  ];

  if (nextUp) {
    lines.push(
      assRoundedRect(84, 818, 920, 96, 14, C_SURFACE, "00", C_HAIRLINE_STRONG, 1),
      assText(120, 866, 4, padTicket(nextUp.number), { size: 44, color: C_ACCENT, bold: true }),
      assText(236, 866, 4, truncate(nextUp.label || "Meja", 16), { size: 36, color: C_TEXT, bold: true }),
      assText(456, 866, 4, truncate(nextUp.title || "Menyiapkan Lagu", 26), { size: 28, color: C_TEXT_2, bold: false }),
    );
  } else {
    lines.push(
      assText(84, 836, 4, "Kuota Giliran", { size: 28, color: C_MUTED, bold: false }),
      assText(436, 836, 4, "Maksimal 2 Lagu per Tiket", { size: 34, color: C_TEXT, bold: false }),
      assText(84, 924, 4, "Panggilan Panggung", { size: 28, color: C_MUTED, bold: false }),
      assText(436, 938, 4, "Nomor Dipanggil Otomatis di\\NLayar Ini", { size: 34, color: C_TEXT, bold: false }),
    );
  }

  // Right column: floating pure-vector vinyl turntable (no box card!)
  const discCx = 1468;
  const discCy = 492;
  lines.push(...assStudioDisc(discCx, discCy, { playing: Boolean(playingTrack) }));

  if (playingTrack) {
    const duration = Math.max(0, Number(playingTrack.duration) || 0);
    const position = Math.max(0, Number(bgm?.position) || 0);
    const progress = duration > 0 ? Math.max(0, Math.min(1, position / duration)) : 0;
    const titleLines = wrapLines(playingTrack.title || "Musik Latar", 30, 2);

    lines.push(
      assText(discCx, 824, 5, "Musik Latar", { size: 28, color: C_MUTED, bold: false }),
      assText(discCx, 908, 5, titleLines, { size: 42, color: C_TEXT, bold: true }),
      assRoundedRect(discCx - 170, 992, 340, 4, 2, C_HAIRLINE_STRONG, "00"),
      progress > 0.005 ? assRoundedRect(discCx - 170, 992, Math.max(8, Math.round(340 * progress)), 4, 2, C_ACCENT, "00") : "",
      assText(discCx, 1020, 5, duration > 0 ? `${formatSec(position)} / ${formatSec(duration)}` : formatSec(position), {
        size: 20,
        color: C_DIM,
        bold: false,
      }),
    );
  } else {
    const sub = queueCount > 0 ? `${queueCount} Tiket dalam Antrian` : "Musik Latar Siap Diputar";
    lines.push(
      assText(discCx, 844, 5, "Panggung Siap", { size: 38, color: C_TEXT, bold: true }),
      assText(discCx, 898, 5, sub, { size: 26, color: C_MUTED, bold: false }),
    );
  }

  return lines.filter(Boolean).join("\n");
}

export function buildPauseOverlay() {
  const x = 720;
  const y = 480;
  const w = 480;
  const h = 112;
  return [
    assRoundedRect(x, y, w, h, 16, C_SURFACE, "12", C_HAIRLINE_STRONG, 1),
    assRoundedRect(x + 56, y + 36, 12, 40, 3, C_TEXT, "00"),
    assRoundedRect(x + 78, y + 36, 12, 40, 3, C_TEXT, "00"),
    assText(x + 120, y + 56, 4, "Jeda Oleh Operator", { size: 32, color: C_TEXT, bold: true }),
  ].join("\n");
}

export function buildErrorOverlay(message, current) {
  const x = 360;
  const y = 308;
  const w = 1200;
  const h = 424;
  const songLabel = current
    ? `${padTicket(current.number)}  ·  ${truncate(current.label || "Meja", 18)}  ·  ${truncate(current.title || "", 38)}`
    : "Pemutaran Lagu";
  const errLines = wrapLines(message || "Terjadi kendala saat memutar video", 54, 2);

  return [
    assRect(0, 0, CANVAS_W, CANVAS_H, C_BG, "36"),
    assRoundedRect(x, y, w, h, 20, C_SURFACE, "0A", C_DANGER, 1),
    assCircle(x + 72, y + 76, 8, C_DANGER, "00"),
    assText(x + 96, y + 76, 4, "Video Belum Dapat Diputar", { size: 28, color: C_DANGER, bold: true }),
    assText(x + 64, y + 148, 4, songLabel, { size: 36, color: C_TEXT, bold: true }),
    assText(x + 64, y + 228, 4, errLines, { size: 28, color: C_MUTED, bold: false }),
    assRect(x + 64, y + 312, w - 128, 1, C_HAIRLINE, "00"),
    assText(
      x + 64,
      y + 364,
      4,
      "Antrian ditahan. Pilih Coba Putar Lagi, Ganti Lagu, atau Lewati di panel operator",
      { size: 24, color: C_MUTED, bold: false },
    ),
  ].join("\n");
}

// Mirrors Browser dock: lime 004 + white Meja 3 · Lagu title + next up + clock
export function buildDockOverlay({ current, playback, nextUp } = {}) {
  if (!current) return "";
  const dockY = 972;
  const dockH = CANVAS_H - dockY;
  const duration = Math.max(0, Number(current.duration) || 0);
  const position = Math.max(0, Number(playback?.position) || 0);
  const progress = duration > 0 ? Math.max(0, Math.min(1, position / duration)) : 0;

  const lines = [
    assRect(0, dockY, CANVAS_W, dockH, C_BG, "00"),
    assRect(0, dockY, CANVAS_W, 1, C_HAIRLINE_STRONG, "00"),
    progress > 0.002 ? assRect(0, dockY, Math.max(6, Math.round(CANVAS_W * progress)), 3, C_ACCENT, "00") : "",
    assRoundedRect(48, dockY + 26, 56, 56, 12, C_ACCENT, "00"),
    assTriangle(70, dockY + 42, 70, dockY + 66, 89, dockY + 54, C_ACCENT_INK, "00"),
    assText(128, dockY + 38, 4, `Sekarang  ·  ${padTicket(current.number)}`, { size: 22, color: C_ACCENT, bold: true }),
    assText(298, dockY + 38, 4, truncate(current.label || "Meja", 18), { size: 22, color: C_TEXT_2, bold: false }),
    assText(128, dockY + 72, 4, truncate(current.title || "Lagu Karaoke", 44), {
      size: 30,
      color: C_TEXT,
      bold: true,
    }),
    assRect(1144, dockY + 24, 1, 60, C_HAIRLINE_STRONG, "00"),
    assText(1176, dockY + 38, 4, "Berikutnya", { size: 21, color: C_DIM, bold: false }),
    assText(
      1176,
      dockY + 72,
      4,
      nextUp
        ? `${padTicket(nextUp.number)}  ${truncate(nextUp.label || "Meja", 14)} · ${truncate(nextUp.title || "", 26)}`
        : "Belum ada antrian",
      { size: 26, color: nextUp ? C_TEXT : C_DIM, bold: Boolean(nextUp) },
    ),
    assText(1872, dockY + 54, 6, formatClock(), { size: 30, color: C_TEXT_2, bold: false }),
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

// Mirrors Browser bell banner: lime ticket number + white table name
export function buildBellOverlay(bell) {
  if (!bell) return "";
  const x = 480;
  const y = 36;
  const w = 960;
  const h = 148;
  const numPart = bell.number != null ? `${padTicket(bell.number)}  ` : "";
  const labelPart = truncate(bell.label || "Panggilan Operator", 24);
  const msgPart = truncate(bell.message || "Silakan Menuju ke Mic", 54);
  const bx = x + 68;
  const by = y + 74;

  return [
    assRoundedRect(x, y, w, h, 18, C_SURFACE, "0A", C_HAIRLINE_STRONG, 1),
    assRoundedRect(x + 28, y + 34, 80, 80, 14, C_ACCENT, "00"),
    assShape(
      `m ${bx} ${by - 18} ` +
      `b ${bx - 11} ${by - 18} ${bx - 15} ${by - 9} ${bx - 15} ${by + 2} ` +
      `l ${bx - 15} ${by + 8} ${bx - 20} ${by + 13} ${bx + 20} ${by + 13} ${bx + 15} ${by + 8} ${bx + 15} ${by + 2} ` +
      `b ${bx + 15} ${by - 9} ${bx + 11} ${by - 18} ${bx} ${by - 18}`,
      C_ACCENT_INK,
      "00",
    ),
    assRoundedRect(bx - 5, by + 15, 10, 6, 3, C_ACCENT_INK, "00"),
    assText(x + 132, y + 38, 4, "Panggilan Giliran", { size: 22, color: C_MUTED, bold: false }),
    assText(x + 132, y + 78, 4, numPart, { size: 42, color: C_ACCENT, bold: true }),
    assText(x + (bell.number != null ? 228 : 132), y + 78, 4, labelPart, { size: 38, color: C_TEXT, bold: true }),
    assText(x + 132, y + 118, 4, msgPart, { size: 23, color: C_TEXT_2, bold: false }),
  ].join("\n");
}
