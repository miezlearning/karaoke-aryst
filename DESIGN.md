# DESIGN.md: Karaoke Queue (Daylight Platinum & Electric Lime)

## Unslop 5-Line Direction

- **Product:** Live karaoke desk console and zero-obstruction TV stage display for cafe hosts and elderly singers.
- **Character:** Calm, architectural, legible, tactile.
- **World:** Pro-audio mixing console facing a dark broadcast stage monitor: neutral daylight platinum-graphite desk surfaces (`#f3f5f8` / `#ffffff`) paired with a matte obsidian stage dock (`#0b0e12`) and one disciplined electric lime accent (`#c8f526`, dark ink `#0b0e12`).
- **Moments:** (1) Full-bleed song thumbnail backdrop fading through edge shading and a directional artwork-tinted obsidian gradient inside the operator Stage Player; (2) Unified single-bar Smart TV Broadcast Dock at the bottom of `/display` (auto-showing on song start, new queue additions, pause, and final 25s, or always/hidden from Settings) separating `Sekarang` and `Berikutnya` with distinct icons and zero lyric overlap.
- **Signature:** Tabular monospace electric-lime ticket numerals (`#004`) set inside solid obsidian badges across operator deck, queue rows, and the TV broadcast dock.

## Design Read & Dials

- **Design Read:** Reading this as: pro-audio karaoke operator console and dedicated-frame TV stage monitor for everyday hosts and elderly guests, in a neutral daylight platinum-graphite and matte obsidian aesthetic with electric lime accent, dial ENERGY 2 / RHYTHM 2 / MOTION 1.
- **Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 1`

## Architecture (Pro Mixing Console + Dedicated Pengaturan + Zero-Obstruction TV Dock)

1. **Flush App Header (`.topbar`):** Full-width neutral bar housing the brand mark, inline view tabs with SVG icons (`Antrian | Riwayat | Aktivitas | Pengaturan`), quiet green connection dot, clock, and `Layar TV`.
2. **2-Column Operator Workspace (`.app-workspace`):**
   - **Left column (`.request-col`, sticky `360px` on desktop):** `Buat Tiket` with a dynamic `4x3` table grid synced with `Pengaturan` so the entire intake form fits above the fold at `1280x800`.
   - **Right column (`.main-col`, fluid):** Stage Player (with `Bel Panggil` and `Putar Berikutnya`) above `Antrian Aktif`, `Riwayat Sesi`, `Aktivitas Sesi`, or the 2x2 `Pengaturan` console (table manager, TV queue display mode `Otomatis | Selalu Tampil | Sembunyikan`, chime toggle, `1080p/720p` resolution, duration limit, operator theme, and session reset).
3. **Single-Bar Smart TV Display (`/display` `#stage`):** Dedicated flex broadcast frame with `#screen-bell` callout strip at top, unobstructed video + side-by-side `.screen-search` when searching, `.screen-progress`, and one unified bottom `#screen-dock` (`Sekarang` Play badge | `Berikutnya` Next-track ticker | Clock).

## Typography (Self-Hosted Offline Fonts)

- **Interface & Display:** `Plus Jakarta Sans` (`/fonts/plus-jakarta-sans-latin.woff2`, variable weights `400 700`), used at weights `400`, `500`, and `600` (with `700` reserved only for large TV stage numerals/titles). Zero tracking compression on body/small text; `-0.02em` only on titles `>= 20px`.
- **Tabular Numerics Only:** `JetBrains Mono` (`/fonts/jetbrains-mono-latin.woff2`, weights `500 600`) with `font-variant-numeric: tabular-nums` strictly for ticket numbers (`012`), clocks, song durations/timecodes, and search numbers (`1`–`10`).

## Themes & Verified WCAG AA Palette

### Light Theme ("Siang", default)

| Token | Hex / Value | Role | Contrast Verification |
|---|---|---|---|
| `--bg` | `#eff2f6` | Soft platinum canvas | Ink `#0f1216` = 16.72:1 |
| `--surface-1` | `#ffffff` | Floating ticket cards & dialogs | Ink `#0f1216` = 18.78:1 |
| `--surface-2` | `#f4f6f9` | Inset wells, song slots, picker trays | Ink `#0f1216` = 17.34:1 |
| `--ink-card` | `#0f1216` | Floating nav pill & Stage Deck | Text `#f3f6fa` > 17:1 |
| `--line` | `#e2e7ef` | Subtle hairline dividers | Structural divider |
| `--line-ctrl` | `#7a8596` | Control borders on `#ffffff` | 3.73:1 (>= 3:1 UI border) |
| `--line-ctrl-2` | `#727d8e` | Control borders on `#f4f6f9` | 3.85:1 (>= 3:1 UI border) |
| `--text` | `#0f1216` | Primary carbon ink | 16.72–18.78:1 |
| `--muted` | `#525c6a` | Secondary metadata & labels | 6.26–6.78:1 |
| `--accent` | `#c8f526` | Primary lime pill CTA, active chips, live pill | Ink `#0f1216` = 14.79:1 |
| `--accent-text` | `#3d5c00` | High-contrast lime text on light cards | 7.11–7.69:1 |
| `--danger` | `#c62828` | Skip / void / error labels | 5.19–5.62:1 |
| `--ok` | `#166534` | Ready indicator dot | 6.59:1 on `#f4f6f9` |

### Dark Theme ("Booth", operator toggle)

| Token | Hex / Value | Role | Contrast Verification |
|---|---|---|---|
| `--bg` | `#0b0e12` | Deep slate canvas | Text `#f3f6fa` = 17.84:1 |
| `--surface-1` | `#13171d` | Card surface | Text `#f3f6fa` = 16.59:1 |
| `--surface-2` | `#1c222b` | Inset slots & segmented trays | Text `#f3f6fa` = 14.75:1 |
| `--line` | `#232a35` | Hairline dividers | Structural divider |
| `--line-ctrl` | `#646f80` | Control borders on `#13171d` | 3.53:1 (>= 3:1 UI border) |
| `--line-ctrl-2` | `#717d90` | Control borders on `#1c222b` | 3.84:1 (>= 3:1 UI border) |
| `--text` | `#f3f6fa` | Primary ink | 14.75–17.84:1 |
| `--muted` | `#9fa9b8` | Secondary metadata | 6.73–7.57:1 |
| `--accent` | `#c8f526` | Electric lime accent | 12.60–14.79:1 |
| `--danger` | `#ff8a80` | Error / skip states | 7.01:1 on `#1c222b` |
| `--ok` | `#4ade80` | Ready / live states | 9.18:1 on `#1c222b` |

## Spacing, Nested Radii, Motion & Decisions (R-31)

- **4px Grid:** All padding, gaps, margins, and heights sit cleanly on multiples of `4px` (`4, 8, 12, 16, 20, 24, 32`).
- **Nested Radius Math:** `20px` panel cards -> `12px` inset wells -> `8px`/`10px` inner controls; `16px` floating ticket cards -> `10px` song slots; `999px` pills for topbar nav, view tabs, segmented pickers, status chips, and buttons.
- **No Radial Washes or Glows:** Surfaces are solid flat neutral steps with quiet hairlines (`inset 0 1px 0 rgba(255, 255, 255, 0.06)` on the dark Stage Deck). Blur is applied only on the active TV callout card (`.screen-card`).
- **Single Motion Curve:** `cubic-bezier(0.22, 1, 0.36, 1)` on color, background, border, opacity, and transform only; `scale(0.98)` press feedback; zero looping decorative animations.
- **One-line Decisions:**
  - *Why Full-Width Stage Deck + Left Request Form + Right Floating Cards:* Gives playback a dedicated command strip on top while placing ticket creation on the natural left-to-right starting edge and freeing the right board for side-by-side song cards.
  - *Why Self-Hosted Plus Jakarta Sans + JetBrains Mono:* Delivers crisp modern legibility even on completely offline venue PCs without touching Google CDN at runtime.
  - *Why Top Nav View Tabs (`Antrian | Riwayat | Aktivitas`):* Keeps the primary queue screen uncluttered while giving history and activity logs spacious aligned columns.
