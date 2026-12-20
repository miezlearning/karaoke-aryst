import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Karist warm-charcoal palette in ASS BGR format (&HBBGGRR&)
export const C_BG = "&H100E0C&"; // #0c0e10
export const C_SURFACE = "&H181513&"; // #131518
export const C_SURFACE_2 = "&H221E1B&"; // #1b1e22
export const C_HAIRLINE = "&H2E2925&"; // #25292e
export const C_HAIRLINE_STRONG = "&H3E3832&"; // #32383e
export const C_TEXT = "&HF5F3F1&"; // #f1f3f5
export const C_MUTED = "&HAEA59C&"; // #9ca5ae
export const C_DIM = "&H766E67&"; // #676e76
export const C_ACCENT = "&H26F5C8&"; // #c8f526 electric lime (one focal moment per screen)
export const C_ACCENT_INK = "&H100E0C&"; // #0c0e10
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
export function assKaristMark(x, y, size = 32, opts = {}) {
  const s = size / 16;
  const stemColor = opts.stemColor || C_ACCENT;
  const armColor = opts.armColor || C_TEXT;
  const dotColor = opts.dotColor || C_ACCENT;
  return [
    // Vertical rounded lime stem
    assRoundedRect(x + 2.2 * s, y + 2.2 * s, 2.5 * s, 11.6 * s, 1.25 * s, stemColor, "00"),
    // Upper angled K arm
    assLine(x + 6.4 * s, y + 8 * s, x + 12.6 * s, y + 2.8 * s, 2.2 * s, armColor, "00"),
    // Lower angled K arm
    assLine(x + 6.4 * s, y + 8 * s, x + 12.8 * s, y + 13.2 * s, 2.2 * s, armColor, "00"),
    // Signature right dot
    assCircle(x + 13.3 * s, y + 8 * s, 1.45 * s, dotColor, "00"),
  ];
}

export function assKaristBrand(x, y) {
  return [
    ...assKaristMark(x, y, 36),
    assText(x + 48, y + 18, 4, "Karist", { size: 32, color: C_TEXT, bold: true }),
  ];
}

// Flat-studio vector turntable disc replacing heavy blurred thumbnail + bitmap vinyl
export function assStudioDisc(cx, cy, { playing = false } = {}) {
  const lines = [
    // Outer matte plinth / platter
    assCircle(cx, cy, 180, C_BG, "00", C_HAIRLINE_STRONG, 2),
    // Subtle concentric vinyl groove rings (1px crisp vector)
    assRingArc(cx, cy, 158, 156.5, 1, C_HAIRLINE, "00", 72),
    assRingArc(cx, cy, 134, 132.5, 1, C_HAIRLINE, "00", 72),
    assRingArc(cx, cy, 110, 108.5, 1, C_HAIRLINE, "00", 72),
    assRingArc(cx, cy, 86, 84.5, 1, C_HAIRLINE, "00", 64),
    // Matte studio sheen quadrant (ultra-subtle single neutral tone step)
    assRingArc(cx, cy, 168, 72, 0.14, C_TEXT, "F4", 24),
    // Center matte label
    assCircle(cx, cy, 62, C_SURFACE_2, "00", C_HAIRLINE_STRONG, 1),
    // Mini Karist mark inside label
    ...assKaristMark(cx - 24, cy - 24, 48, {
      stemColor: playing ? C_ACCENT : C_MUTED,
      armColor: C_TEXT,
      dotColor: playing ? C_ACCENT : C_DIM,
    }),
    // Spindle dot
    assCircle(cx, cy, 6, C_BG, "00", C_HAIRLINE_STRONG, 1),
  ];

  // Minimalist studio tonearm (angled onto record when playing, parked when idle)
  const pivotX = cx + 178;
  const pivotY = cy - 148;
  const elbowX = playing ? cx + 148 : cx + 196;
  const elbowY = playing ? cy - 24 : cy - 12;
  const tipX = playing ? cx + 106 : cx + 188;
  const tipY = playing ? cy + 30 : cy + 56;

  lines.push(
    assCircle(pivotX, pivotY, 22, C_SURFACE_2, "00", C_HAIRLINE_STRONG, 2),
    assCircle(pivotX, pivotY, 8, C_DIM, "00"),
    assLine(pivotX, pivotY, elbowX, elbowY, 5, C_MUTED, "00"),
    assLine(elbowX, elbowY, tipX, tipY, 5, C_MUTED, "00"),
    // Headshell cartridge + tiny accent stylus indicator
    assLine(elbowX + (tipX - elbowX) * 0.72, elbowY + (tipY - elbowY) * 0.72, tipX, tipY, 12, C_SURFACE_2, "00"),
    assCircle(tipX, tipY, 4, playing ? C_ACCENT : C_DIM, "00"),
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

export function buildIntroOverlay(intro) {
  if (!intro) return "";
  const totalMs = Math.max(1000, (Number(intro.totalSec) || 8) * 1000);
  const remainingMs = Math.max(0, Number(intro.endsAt) - Date.now());
  const progress = Math.max(0, Math.min(1, remainingMs / totalMs));
  const leftSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const kicker = intro.sameTicket ? "Lagu berikutnya" : "Antrian berikutnya";
  const numStr = padTicket(intro.number);
  const labelStr = truncate(intro.label || "Meja", 18);
  const titleLines = wrapLines(intro.title || "Menyiapkan lagu", 28, 2);

  const lines = [
    // Full-bleed calm dark stage
    assRect(0, 0, CANVAS_W, CANVAS_H, C_BG, "00"),
    // Quiet top bar
    ...assKaristBrand(96, 52),
    assText(1824, 70, 6, formatClock(), { size: 30, color: C_MUTED, bold: false }),
    assRect(96, 124, 1728, 1, C_HAIRLINE, "00"),

    // Left asymmetric callout column
    assText(112, 272, 4, kicker, { size: 30, color: C_MUTED, bold: false }),
    // Quiet ticket chip beside giant table label
    assRoundedRect(112, 344, 168, 80, 14, C_SURFACE_2, "00", C_HAIRLINE_STRONG, 1),
    assText(196, 384, 5, numStr, { size: 46, color: C_TEXT, bold: true }),
    assText(312, 384, 4, labelStr, { size: 112, color: C_TEXT, bold: true }),
    // Quiet divider
    assRect(112, 504, 880, 1, C_HAIRLINE, "00"),
    // Song title + calm cue
    assText(112, 608, 4, titleLines, { size: 54, color: C_TEXT, bold: true }),
    assText(112, 744, 4, "Silakan menuju ke mic, lagu segera dimulai", { size: 28, color: C_MUTED, bold: false }),

    // Right focal moment: matte circular plinth + single electric-lime countdown arc
    assCircle(1488, 560, 240, C_SURFACE, "00", C_HAIRLINE, 1),
    assRingArc(1488, 560, 192, 176, 1, C_HAIRLINE_STRONG, "00", 72),
    assRingArc(1488, 560, 192, 176, progress, C_ACCENT, "00", 72),
    assText(1488, 536, 5, String(leftSec), { size: 164, color: C_TEXT, bold: true }),
    assText(1488, 636, 5, "detik", { size: 28, color: C_MUTED, bold: false }),
  ].filter(Boolean);

  return lines.join("\n");
}

export function buildIdleOverlay({ bgm, nextUp, queueCount = 0, tick = 0 } = {}) {
  const now = new Date();
  const playingTrack = bgm?.playingTrack || null;

  const lines = [
    // Full-bleed dark lounge canvas
    assRect(0, 0, CANVAS_W, CANVAS_H, C_BG, "00"),
    // Quiet top bar
    ...assKaristBrand(96, 52),
    assText(1824, 70, 6, formatDateId(now), { size: 26, color: C_MUTED, bold: false }),
    assRect(96, 124, 1728, 1, C_HAIRLINE, "00"),

    // Left editorial column
    assText(112, 276, 4, formatClock(now), { size: 172, color: C_TEXT, bold: false }),
    assText(112, 464, 4, "Silakan pilih lagu", { size: 54, color: C_TEXT, bold: true }),
    assText(112, 532, 4, "Sebutkan judul lagu dan nomor meja ke operator", { size: 28, color: C_MUTED, bold: false }),
    assRect(112, 616, 860, 1, C_HAIRLINE, "00"),
  ];

  if (nextUp) {
    lines.push(
      assText(112, 676, 4, "Antrian berikutnya", { size: 24, color: C_DIM, bold: false }),
      assRoundedRect(112, 720, 112, 56, 10, C_SURFACE_2, "00", C_HAIRLINE_STRONG, 1),
      assText(168, 748, 5, padTicket(nextUp.number), { size: 30, color: C_TEXT, bold: true }),
      assText(248, 748, 4, truncate(nextUp.label || "Meja", 20), { size: 42, color: C_TEXT, bold: true }),
      assText(112, 824, 4, truncate(nextUp.title || "Menyiapkan lagu berikutnya", 44), { size: 28, color: C_MUTED, bold: false }),
    );
  } else {
    lines.push(
      assText(112, 680, 4, "Kuota giliran", { size: 24, color: C_DIM, bold: false }),
      assText(420, 680, 4, "Maksimal 2 lagu per tiket", { size: 28, color: C_TEXT, bold: false }),
      assRect(112, 732, 860, 1, C_HAIRLINE, "00"),
      assText(112, 788, 4, "Panggilan panggung", { size: 24, color: C_DIM, bold: false }),
      assText(420, 788, 4, "Nomor tampil otomatis di layar ini", { size: 28, color: C_TEXT, bold: false }),
    );
  }

  // Right visual moment: quiet studio surface holding flat vector turntable disc
  const cardX = 1088;
  const cardY = 192;
  const cardW = 736;
  const cardH = 768;
  lines.push(
    assRoundedRect(cardX, cardY, cardW, cardH, 24, C_SURFACE, "00", C_HAIRLINE, 1),
    ...assStudioDisc(cardX + cardW / 2 - 12, cardY + 252, { playing: Boolean(playingTrack) }),
    assRect(cardX + 56, cardY + 504, cardW - 112, 1, C_HAIRLINE, "00"),
  );

  if (playingTrack) {
    const duration = Math.max(0, Number(playingTrack.duration) || 0);
    const position = Math.max(0, Number(bgm?.position) || 0);
    const progress = duration > 0 ? Math.max(0, Math.min(1, position / duration)) : 0;
    const titleLines = wrapLines(playingTrack.title || "Musik latar", 28, 2);

    lines.push(assText(cardX + 56, cardY + 548, 4, "Musik latar", { size: 22, color: C_MUTED, bold: false }));
    // Subtle 4 tiny live level bars right-aligned with label
    for (let i = 0; i < 4; i += 1) {
      const wave = 0.5 + 0.5 * Math.sin(tick * 0.72 + i * 1.25);
      const bh = Math.round(6 + wave * 16);
      const bx = cardX + cardW - 56 - (4 - i) * 10;
      lines.push(assRoundedRect(bx, cardY + 558 - bh, 5, bh, 2, C_ACCENT, "00"));
    }
    lines.push(
      assText(cardX + 56, cardY + 622, 4, titleLines, { size: 36, color: C_TEXT, bold: true }),
      // Thin studio scrubber
      assRoundedRect(cardX + 56, cardY + 696, cardW - 112, 4, 2, C_HAIRLINE_STRONG, "00"),
      progress > 0.005 ? assRoundedRect(cardX + 56, cardY + 696, Math.max(8, Math.round((cardW - 112) * progress)), 4, 2, C_ACCENT, "00") : "",
      assText(cardX + 56, cardY + 728, 4, formatSec(position), { size: 22, color: C_MUTED, bold: false }),
      assText(cardX + cardW - 56, cardY + 728, 6, duration > 0 ? formatSec(duration) : "", { size: 22, color: C_DIM, bold: false }),
    );
  } else {
    const queueLine = queueCount > 0 ? `${queueCount} tiket dalam antrian` : "Daftar lagu yang diputar tampil di sini";
    lines.push(
      assText(cardX + cardW / 2, cardY + 584, 5, "Panggung siap", { size: 36, color: C_TEXT, bold: true }),
      assText(cardX + cardW / 2, cardY + 640, 5, queueLine, { size: 24, color: C_MUTED, bold: false }),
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
    assText(x + 120, y + 56, 4, "Dijeda sementara", { size: 32, color: C_TEXT, bold: true }),
  ].join("\n");
}

export function buildErrorOverlay(message, current) {
  const x = 360;
  const y = 308;
  const w = 1200;
  const h = 424;
  const songLabel = current
    ? `${padTicket(current.number)}  ·  ${truncate(current.label || "Meja", 18)}  ·  ${truncate(current.title || "", 38)}`
    : "Pemutaran lagu";
  const errLines = wrapLines(message || "Terjadi kendala saat memutar video", 54, 2);

  return [
    assRect(0, 0, CANVAS_W, CANVAS_H, C_BG, "36"),
    assRoundedRect(x, y, w, h, 20, C_SURFACE, "0A", C_DANGER, 1),
    assCircle(x + 72, y + 76, 8, C_DANGER, "00"),
    assText(x + 96, y + 76, 4, "Video belum dapat diputar", { size: 28, color: C_DANGER, bold: true }),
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

export function buildDockOverlay({ current, playback, nextUp } = {}) {
  if (!current) return "";
  const dockY = 972;
  const dockH = CANVAS_H - dockY;
  const duration = Math.max(0, Number(current.duration) || 0);
  const position = Math.max(0, Number(playback?.position) || 0);
  const progress = duration > 0 ? Math.max(0, Math.min(1, position / duration)) : 0;

  const lines = [
    assRect(0, dockY, CANVAS_W, dockH, C_BG, "14"),
    assRect(0, dockY, CANVAS_W, 1, C_HAIRLINE_STRONG, "00"),
    progress > 0.002 ? assRect(0, dockY, Math.max(6, Math.round(CANVAS_W * progress)), 3, C_ACCENT, "00") : "",
    // Small lime play icon tile
    assRoundedRect(48, dockY + 26, 56, 56, 12, C_SURFACE_2, "00", C_HAIRLINE_STRONG, 1),
    assTriangle(70, dockY + 42, 70, dockY + 66, 89, dockY + 54, C_ACCENT, "00"),
    // Now playing
    assText(128, dockY + 38, 4, `Sekarang  ·  ${padTicket(current.number)}  ·  ${truncate(current.label || "Meja", 18)}`, {
      size: 21,
      color: C_MUTED,
      bold: false,
    }),
    assText(128, dockY + 72, 4, truncate(current.title || "Lagu karaoke", 44), {
      size: 30,
      color: C_TEXT,
      bold: true,
    }),
    // Quiet divider
    assRect(1144, dockY + 24, 1, 60, C_HAIRLINE_STRONG, "00"),
    // Next up
    assText(1176, dockY + 38, 4, "Berikutnya", { size: 21, color: C_DIM, bold: false }),
    assText(
      1176,
      dockY + 72,
      4,
      nextUp
        ? `${padTicket(nextUp.number)} ${truncate(nextUp.label || "Meja", 14)} · ${truncate(nextUp.title || "", 28)}`
        : "Belum ada antrian",
      { size: 26, color: nextUp ? C_TEXT : C_DIM, bold: Boolean(nextUp) },
    ),
    // Clock
    assText(1872, dockY + 54, 6, formatClock(), { size: 30, color: C_MUTED, bold: false }),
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
    assText(x + 40, y + 48, 4, "Hasil pencarian", { size: 22, color: C_MUTED, bold: false }),
    assText(x + 40, y + 96, 4, truncate(searchMirror.query || "Pencarian lagu", hasVideo ? 26 : 44), {
      size: 40,
      color: C_TEXT,
      bold: true,
    }),
    assText(x + 40, y + 144, 4, "Sebutkan nomor di kiri ke operator", { size: 24, color: C_DIM, bold: false }),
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
    lines.push(assText(x + 114, rowY + 44, 4, truncate(item.title || "Tanpa judul", titleMax), {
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

export function buildBellOverlay(bell) {
  if (!bell) return "";
  const x = 480;
  const y = 36;
  const w = 960;
  const h = 144;
  const numPart = bell.number != null ? `${padTicket(bell.number)}  ·  ` : "";
  const labelPart = truncate(bell.label || "Panggilan operator", 24);
  const msgPart = truncate(bell.message || "Silakan menuju ke mic", 54);
  const bx = x + 68;
  const by = y + 72;

  return [
    assRoundedRect(x, y, w, h, 18, C_SURFACE, "0A", C_HAIRLINE_STRONG, 1),
    assRoundedRect(x + 28, y + 32, 80, 80, 14, C_ACCENT, "00"),
    // Vector bell silhouette
    assShape(
      `m ${bx} ${by - 18} ` +
      `b ${bx - 11} ${by - 18} ${bx - 15} ${by - 9} ${bx - 15} ${by + 2} ` +
      `l ${bx - 15} ${by + 8} ${bx - 20} ${by + 13} ${bx + 20} ${by + 13} ${bx + 15} ${by + 8} ${bx + 15} ${by + 2} ` +
      `b ${bx + 15} ${by - 9} ${bx + 11} ${by - 18} ${bx} ${by - 18}`,
      C_ACCENT_INK,
      "00",
    ),
    assRoundedRect(bx - 5, by + 15, 10, 6, 3, C_ACCENT_INK, "00"),
    assText(x + 132, y + 38, 4, "Panggilan giliran", { size: 22, color: C_MUTED, bold: false }),
    assText(x + 132, y + 76, 4, `${numPart}${labelPart}`, { size: 38, color: C_TEXT, bold: true }),
    assText(x + 132, y + 114, 4, msgPart, { size: 23, color: C_MUTED, bold: false }),
  ].join("\n");
}
