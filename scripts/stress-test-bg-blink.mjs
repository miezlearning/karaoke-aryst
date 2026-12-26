import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createNativePlayer, findMpvBinary } from "../native-player.js";
import { ensureChimeWav } from "../native-osd.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SERVER_PATH = path.join(REPO_ROOT, "server.js");
const LIVE_LICENSE_PATH = path.join(REPO_ROOT, "data", "license.json");
const STAGE_FILE = path.join(REPO_ROOT, "public", "stage-backdrop.jpg");
const CHROME_EXE = path.join(REPO_ROOT, "tools", "browser", "chrome.exe");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
    srv.on("error", reject);
  });
}

function readAccessCode(dataDir) {
  const text = fs.readFileSync(path.join(dataDir, "kode-akses.txt"), "utf8");
  const m = text.match(/Kode Akses\s*:\s*([0-9][0-9\s-]+)/i);
  if (!m) throw new Error("Failed to read access code from kode-akses.txt");
  return m[1].replace(/\D/g, "").trim();
}

async function waitFor(fn, timeoutMs = 15_000, intervalMs = 40, label = "condition") {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${label}`);
}

function makeTestWav(durationSec = 0.55, sampleRate = 16000) {
  const samples = Math.floor(sampleRate * durationSec);
  const dataSize = samples * 2;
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
  for (let i = 0; i < samples; i += 1) {
    const s = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.15;
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  return buf;
}

function makeValidPngBuffer(width = 64, height = 64, r = 28, g = 90, b = 120) {
  // Valid uncompressed PNG with zlib store block
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * rowSize] = 0;
    for (let x = 0; x < width; x += 1) {
      const o = y * rowSize + 1 + x * 3;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
    }
  }
  // zlib header (no compression) + stored block + adler32
  const blocks = [];
  let offset = 0;
  while (offset < raw.length) {
    const end = Math.min(raw.length, offset + 65535);
    const slice = raw.subarray(offset, end);
    const isFinal = end === raw.length ? 1 : 0;
    const hdr = Buffer.alloc(5);
    hdr[0] = isFinal;
    hdr.writeUInt16LE(slice.length, 1);
    hdr.writeUInt16LE(~slice.length & 0xffff, 3);
    blocks.push(hdr, slice);
    offset = end;
  }
  let s1 = 1;
  let s2 = 0;
  for (let i = 0; i < raw.length; i += 1) {
    s1 = (s1 + raw[i]) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  const adler = Buffer.alloc(4);
  adler.writeUInt32BE(((s2 << 16) | s1) >>> 0, 0);
  const idatData = Buffer.concat([Buffer.from([0x78, 0x01]), ...blocks, adler]);
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", ihdr),
    chunk("IDAT", idatData),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function connectMpvInspector(pipePrefix) {
  const pipeName = fs.readdirSync("\\\\.\\pipe\\").find((n) => n.startsWith(pipePrefix));
  assert.ok(pipeName, `mpv IPC pipe not found for prefix ${pipePrefix}`);
  const sock = net.connect(`\\\\.\\pipe\\${pipeName}`);
  let buf = "";
  let seq = 5000;
  const pending = new Map();
  sock.on("data", (d) => {
    buf += d.toString("utf8");
    let idx;
    while ((idx = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.request_id && pending.has(msg.request_id)) {
        const p = pending.get(msg.request_id);
        pending.delete(msg.request_id);
        if (msg.error && msg.error !== "success") p.rej(new Error(msg.error));
        else p.res(msg.data);
      }
    }
  });
  const getProp = (name) =>
    new Promise((res, rej) => {
      const id = seq++;
      pending.set(id, { res, rej });
      sock.write(JSON.stringify({ command: ["get_property", name], request_id: id }) + "\n");
    });
  return { sock, getProp };
}

function overlayIsOpaqueBg(layer1Data) {
  return String(layer1Data || "").includes("\\1a&H00&");
}

function overlayBgAlpha(layer1Data) {
  // First assRect(0, 0, 1920, 1080, C_BG, alpha) sets the full-screen scrim
  const m = String(layer1Data || "").match(/\\1a&H([0-9A-Fa-f]{2})&\\p1\}m 0 0 l 1920 0 1920 1080 0 1080/);
  return m ? m[1].toUpperCase() : null;
}

async function runScenario1MpvBgmSwitchStress() {
  const found = findMpvBinary(path.join(REPO_ROOT, "tools"), path.join(REPO_ROOT, "data"));
  if (!found?.exe) {
    console.log("SKIP 1: mpv binary not found");
    return;
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-bgblink-mpv1-"));
  const shortWav = path.join(tmpDir, "short.wav");
  const longWav = path.join(tmpDir, "long.wav");
  fs.writeFileSync(shortWav, makeTestWav(0.55));
  fs.writeFileSync(longWav, makeTestWav(4.0));

  const prevExtra = process.env.KARIST_MPV_EXTRA_ARGS;
  const prevWin = process.env.KARIST_MPV_WINDOWED;
  process.env.KARIST_MPV_EXTRA_ARGS = "--vo=null --ao=null";
  process.env.KARIST_MPV_WINDOWED = "1";

  let connected = false;
  let disconnects = 0;
  let bgmEndedEvents = [];
  const player = createNativePlayer({
    exe: found.exe,
    toolsDir: path.join(REPO_ROOT, "tools"),
    lowMem: true,
    port: 39995,
    internalToken: "bgblink-token",
    onConnected: () => { connected = true; },
    onDisconnected: () => { disconnects += 1; },
    onBgmEnded: (meta) => { bgmEndedEvents.push({ ...meta, at: Date.now() }); },
    log: () => {},
  });

  let insp = null;
  try {
    assert.equal(player.launch(), true);
    await waitFor(() => connected, 8000, 40, "mpv connect");
    insp = connectMpvInspector(`karist-mpv-${process.pid}-`);

    const customSettings = {
      tickerMode: "off",
      chimeEnabled: false,
      introBgMode: "custom",
      introBgCustomFile: STAGE_FILE,
      introBgCustomKind: "image",
      introBgFit: "cover",
      introBgZoom: 1.35,
      introBgBlur: 6,
      introBgOpacity: 78,
      introBgStageFile: STAGE_FILE,
      idleBgMode: "custom",
      idleBgCustomFile: STAGE_FILE,
      idleBgCustomKind: "image",
      idleBgFit: "cover",
      idleBgZoom: 1.35,
      idleBgBlur: 6,
      idleBgOpacity: 78,
    };

    // Initial BGM load
    player.syncState({
      current: null,
      intro: null,
      bgm: {
        volume: 35,
        position: 0,
        seekId: 1,
        transitionSeq: 1,
        playingTrack: { id: "t-short", title: "Short BGM", duration: 0.55, localFile: shortWav },
      },
      playback: { volume: 70, muted: false },
      settings: customSettings,
    });

    await waitFor(async () => {
      const ov = player.getOverlayState();
      const vid = await insp.getProp("vid");
      const keepOpen = await insp.getProp("keep-open");
      return ov.bgmBgReady && vid === 1 && (keepOpen === true || keepOpen === "yes");
    }, 5000, 30, "initial BGM cover-art-files ready");

    const coverFiles = await insp.getProp("cover-art-files");
    assert.ok(Array.isArray(coverFiles) && coverFiles.includes(STAGE_FILE), "cover-art-files must include STAGE_FILE");
    assert.equal(player.getOverlayState().videoAddCount, 0, "image BGM must not use video-add");

    const vfCountAfterFirst = player.getOverlayState().vfSetCount;

    // Wait for natural EOF via eof-reached while vid stays 1
    await waitFor(() => bgmEndedEvents.length === 1, 5000, 30, "natural BGM EOF via eof-reached");
    assert.equal(bgmEndedEvents[0].trackId, "t-short");
    const vidAfterEof = await insp.getProp("vid");
    assert.equal(vidAfterEof, 1, "vid must stay 1 after natural BGM EOF (keep-open=yes)");

    // 12 rapid BGM switches (mix of natural EOF, manual next/select, and 1-track loop)
    let opaqueFlashes = 0;
    for (let i = 2; i <= 13; i += 1) {
      const isShort = i === 6;
      const trackId = i % 3 === 0 ? "t-loop" : isShort ? "t-short" : `t-long-${i % 2}`;
      const localFile = isShort ? shortWav : longWav;
      player.syncState({
        current: null,
        intro: null,
        bgm: {
          volume: 35,
          position: 0,
          seekId: i,
          transitionSeq: i,
          playingTrack: { id: trackId, title: `Track ${i}`, duration: isShort ? 0.55 : 4.0, localFile },
        },
        playback: { volume: 70, muted: false },
        settings: customSettings,
      });
      const ovNow = player.getOverlayState();
      if (overlayBgAlpha(ovNow.layer1Data) === "00") opaqueFlashes += 1;
      await sleep(i % 2 === 0 ? 35 : 90);
      const ovMid = player.getOverlayState();
      if (overlayBgAlpha(ovMid.layer1Data) === "00") opaqueFlashes += 1;
    }

    await waitFor(async () => {
      const ov = player.getOverlayState();
      const vid = await insp.getProp("vid");
      return ov.bgmBgReady && vid === 1;
    }, 5000, 30, "vid === 1 after 12 rapid switches");

    const afterBurst = player.getOverlayState();
    assert.equal(opaqueFlashes, 0, `Expected 0 opaque background flashes during 12 BGM switches, got ${opaqueFlashes}`);
    assert.equal(afterBurst.videoAddCount, 0, "Expected 0 video-add calls across all image BGM switches");
    assert.equal(
      afterBurst.vfSetCount,
      vfCountAfterFirst,
      `Expected 0 redundant vf filter rebuilds (before=${vfCountAfterFirst}, after=${afterBurst.vfSetCount})`,
    );

    // Live toggle custom -> plain -> same -> custom
    const bgmBase = {
      volume: 35,
      position: 0,
      seekId: 13,
      transitionSeq: 13,
      playingTrack: { id: "t-long-1", title: "Track 13", duration: 4.0, localFile: longWav },
    };
    player.syncState({
      current: null,
      intro: null,
      bgm: bgmBase,
      playback: { volume: 70, muted: false },
      settings: { ...customSettings, idleBgMode: "plain" },
    });
    await waitFor(async () => (await insp.getProp("vid")) === false, 4000, 30, "live plain toggle");

    player.syncState({
      current: null,
      intro: null,
      bgm: bgmBase,
      playback: { volume: 70, muted: false },
      settings: { ...customSettings, idleBgMode: "same" },
    });
    await waitFor(async () => Boolean(await insp.getProp("vid")), 4000, 30, "live same toggle");

    player.syncState({
      current: null,
      intro: null,
      bgm: bgmBase,
      playback: { volume: 70, muted: false },
      settings: customSettings,
    });
    await waitFor(async () => Boolean(await insp.getProp("vid")), 4000, 30, "live custom toggle");

    assert.equal(disconnects, 0, "mpv must stay connected throughout Scenario 1");
    console.log(
      `PASS 1: Real mpv.exe BGM switch stress (12 switches, 0 opaque flashes, 0 video-add, 0 vf rebuilds, EOF vid=1, 0 disconnects)`,
    );
  } finally {
    insp?.sock?.destroy();
    player.shutdown();
    if (prevExtra === undefined) delete process.env.KARIST_MPV_EXTRA_ARGS;
    else process.env.KARIST_MPV_EXTRA_ARGS = prevExtra;
    if (prevWin === undefined) delete process.env.KARIST_MPV_WINDOWED;
    else process.env.KARIST_MPV_WINDOWED = prevWin;
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

async function runScenario2MpvQueueAndSameBgStress() {
  const found = findMpvBinary(path.join(REPO_ROOT, "tools"), path.join(REPO_ROOT, "data"));
  if (!found?.exe) {
    console.log("SKIP 2: mpv binary not found");
    return;
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-bgblink-mpv2-"));
  const songWav = path.join(tmpDir, "song.wav");
  const bgmWav = path.join(tmpDir, "bgm.wav");
  fs.writeFileSync(songWav, makeTestWav(0.55));
  fs.writeFileSync(bgmWav, makeTestWav(3.0));
  assert.ok(ensureChimeWav(), "chime wav must exist");

  const prevExtra = process.env.KARIST_MPV_EXTRA_ARGS;
  const prevWin = process.env.KARIST_MPV_WINDOWED;
  process.env.KARIST_MPV_EXTRA_ARGS = "--vo=null --ao=null";
  process.env.KARIST_MPV_WINDOWED = "1";

  let connected = false;
  let disconnects = 0;
  let trackEndedCb = null;
  const player = createNativePlayer({
    exe: found.exe,
    toolsDir: path.join(REPO_ROOT, "tools"),
    lowMem: true,
    port: 39994,
    internalToken: "bgblink-token-2",
    onConnected: () => { connected = true; },
    onDisconnected: () => { disconnects += 1; },
    onTrackEnded: (meta) => { trackEndedCb?.(meta); },
    log: () => {},
  });

  let insp = null;
  try {
    assert.equal(player.launch(), true);
    await waitFor(() => connected, 8000, 40, "mpv connect scenario 2");
    insp = connectMpvInspector(`karist-mpv-${process.pid}-`);

    const sameSettings = {
      tickerMode: "off",
      chimeEnabled: false,
      introBgMode: "custom",
      introBgCustomFile: STAGE_FILE,
      introBgCustomKind: "image",
      introBgFit: "cover",
      introBgZoom: 1.25,
      introBgBlur: 4,
      introBgOpacity: 72,
      introBgStageFile: STAGE_FILE,
      idleBgMode: "same",
    };

    // 1. Idle (custom image)
    player.syncState({
      current: null,
      intro: null,
      bgm: { volume: 35, playingTrack: null },
      playback: { volume: 70, muted: false },
      queueCount: 0,
      settings: sameSettings,
    });
    await waitFor(() => player.getOverlayState().loadedPrimaryBgReady, 4000, 30, "idle primary bg ready");

    // 2. Idle -> BGM (same image) -> Plain Idle (same image): never flash opaque 00
    player.syncState({
      current: null,
      intro: null,
      bgm: {
        volume: 35,
        position: 0,
        seekId: 1,
        transitionSeq: 1,
        playingTrack: { id: "b1", title: "BGM 1", duration: 3.0, localFile: bgmWav },
      },
      playback: { volume: 70, muted: false },
      queueCount: 0,
      settings: sameSettings,
    });
    assert.notEqual(
      overlayBgAlpha(player.getOverlayState().layer1Data),
      "00",
      "Idle -> BGM (same image) must not flash opaque scrim",
    );
    await waitFor(async () => player.getOverlayState().bgmBgReady && (await insp.getProp("vid")) === 1, 4000, 30, "BGM same bg ready");

    player.syncState({
      current: null,
      intro: null,
      bgm: { volume: 35, playingTrack: null },
      playback: { volume: 70, muted: false },
      queueCount: 0,
      settings: sameSettings,
    });
    assert.notEqual(
      overlayBgAlpha(player.getOverlayState().layer1Data),
      "00",
      "BGM -> Plain Idle (same image) must not flash opaque scrim",
    );
    await waitFor(() => player.getOverlayState().loadedPrimaryBgReady, 4000, 30, "plain idle same bg ready");

    // 3. Plain Idle (same) -> Intro (same): loadFileCount must NOT increase
    const loadsBeforeIntro = player.getOverlayState().loadFileCount;
    player.syncState({
      current: null,
      intro: {
        ticketId: "tk1",
        slotNo: 1,
        number: 1,
        label: "Meja 1",
        title: "Song 1",
        totalSec: 6,
        endsAt: Date.now() + 6000,
        startedAt: "2026-12-26T00:00:01Z",
      },
      bgm: { volume: 35, playingTrack: null },
      playback: { volume: 70, muted: false },
      queueCount: 1,
      settings: sameSettings,
    });
    const ovIntro = player.getOverlayState();
    assert.equal(ovIntro.loadFileCount, loadsBeforeIntro, "Idle -> Intro with identical bg must reuse without loadfile");
    assert.notEqual(overlayBgAlpha(ovIntro.layer1Data), "00", "Reused Intro bg must stay translucent immediately");

    // 4. Intro -> Preparing gap (current: null, intro: null, queueCount: 1)
    player.syncState({
      current: null,
      intro: null,
      bgm: { volume: 35, playingTrack: null },
      playback: { volume: 70, muted: false },
      queueCount: 1,
      nextUp: { number: 1, label: "Meja 1", title: "Song 1" },
      settings: sameSettings,
    });
    const ovPrepGap = player.getOverlayState();
    assert.equal(ovPrepGap.activeMode, "transition", "Intro -> Preparing must enter transition mode");
    assert.ok(ovPrepGap.layer1Data.includes("Memulai Lagu"), "Must show loading card during Intro -> Preparing gap");
    assert.ok(!ovPrepGap.layer1Data.includes("Silakan Pilih Lagu"), "Must never flash Idle during Intro -> Preparing gap");

    // 5. Karaoke Song 1 playing: verify playback purity
    let eofHandled = false;
    trackEndedCb = () => {
      eofHandled = true;
      // Simulate server.js finishCurrent() synchronous syncState during 400ms scheduleAdvance gap
      player.syncState({
        current: null,
        intro: null,
        bgm: { volume: 35, playingTrack: null },
        playback: { volume: 70, muted: false },
        queueCount: 1,
        nextUp: { number: 2, label: "Meja 2", title: "Song 2" },
        settings: sameSettings,
      });
    };
    const loadsBeforeSong1 = player.getOverlayState().loadFileCount;
    player.syncState({
      current: {
        ticketId: "tk1",
        slotNo: 1,
        number: 1,
        label: "Meja 1",
        title: "Song 1",
        duration: 0.55,
        loudnessDb: 0,
        localFile: songWav,
        startedAt: "2026-12-26T00:00:05Z",
        retryCount: 0,
      },
      intro: null,
      bgm: { volume: 35, playingTrack: null },
      playback: { volume: 70, muted: false, paused: false, seekId: 0, position: 0 },
      queueCount: 1,
      settings: sameSettings,
    });
    await waitFor(async () => {
      const ps = await insp.getProp("panscan");
      const vz = await insp.getProp("video-zoom");
      const vf = await insp.getProp("vf");
      const keepOpen = await insp.getProp("keep-open");
      const cover = await insp.getProp("cover-art-files");
      return ps === 0 && vz === 0 && (!vf || vf.length === 0) && (keepOpen === false || keepOpen === "no") && (!cover || cover.length === 0);
    }, 4000, 30, "karaoke playback purity");

    // 6. Wait for natural EOF -> synchronous transition guard (NO idle flash, NO idleBg reload)
    const loadsDuringSong1 = player.getOverlayState().loadFileCount;
    assert.equal(loadsDuringSong1, loadsBeforeSong1 + 1);
    await waitFor(() => eofHandled, 5000, 30, "karaoke song 1 natural EOF");
    const ovAfterEof = player.getOverlayState();
    assert.equal(ovAfterEof.activeMode, "transition", "Natural Karaoke EOF with queueCount>0 must enter transition mode");
    assert.ok(ovAfterEof.layer1Data.includes("Memulai Lagu"), "Must show loading card during EOF -> next gap");
    assert.ok(!ovAfterEof.layer1Data.includes("Silakan Pilih Lagu"), "Must never flash Idle after natural Karaoke EOF");
    assert.equal(ovAfterEof.loadFileCount, loadsDuringSong1, "Must not reload idleBg during EOF -> next gap");

    // 7. Song 2 Intro -> Song 2 Karaoke -> Song 2 EOF (queueCount: 0) + BGM resumes
    trackEndedCb = () => {
      player.syncState({
        current: null,
        intro: null,
        bgm: {
          volume: 35,
          position: 0,
          seekId: 2,
          transitionSeq: 2,
          playingTrack: { id: "b2", title: "BGM 2", duration: 3.0, localFile: bgmWav },
        },
        playback: { volume: 70, muted: false },
        queueCount: 0,
        settings: sameSettings,
      });
    };
    player.syncState({
      current: null,
      intro: {
        ticketId: "tk2",
        slotNo: 1,
        number: 2,
        label: "Meja 2",
        title: "Song 2",
        totalSec: 6,
        endsAt: Date.now() + 6000,
        startedAt: "2026-12-26T00:00:10Z",
      },
      bgm: { volume: 35, playingTrack: null },
      playback: { volume: 70, muted: false },
      queueCount: 1,
      settings: sameSettings,
    });
    await waitFor(() => player.getOverlayState().loadedPrimaryBgReady, 4000, 30, "song 2 intro bg ready");
    player.syncState({
      current: {
        ticketId: "tk2",
        slotNo: 1,
        number: 2,
        label: "Meja 2",
        title: "Song 2",
        duration: 0.55,
        loudnessDb: 0,
        localFile: songWav,
        startedAt: "2026-12-26T00:00:12Z",
        retryCount: 0,
      },
      intro: null,
      bgm: { volume: 35, playingTrack: null },
      playback: { volume: 70, muted: false, paused: false, seekId: 0, position: 0 },
      queueCount: 1,
      settings: sameSettings,
    });
    await waitFor(
      async () => player.getOverlayState().activeMode === "bgm" && player.getOverlayState().bgmBgReady && (await insp.getProp("vid")) === 1,
      5000,
      30,
      "clean return to BGM after Song 2 EOF",
    );
    assert.equal(disconnects, 0, "mpv must stay connected throughout Scenario 2");
    console.log(
      "PASS 2: Real mpv.exe queue/EOF/same-bg transition stress (0 reloads on same-bg, 0 idle flashes on EOF & Intro->Prep, clean BGM return)",
    );
  } finally {
    insp?.sock?.destroy();
    player.shutdown();
    if (prevExtra === undefined) delete process.env.KARIST_MPV_EXTRA_ARGS;
    else process.env.KARIST_MPV_EXTRA_ARGS = prevExtra;
    if (prevWin === undefined) delete process.env.KARIST_MPV_WINDOWED;
    else process.env.KARIST_MPV_WINDOWED = prevWin;
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

function createMockYtDlpScript(tmpDir) {
  const scriptPath = path.join(tmpDir, "cdp-yt-dlp.mjs");
  const code = `
const args = process.argv.slice(2);
const urlArg = args.find((a) => a.includes("youtube.com/watch?v=")) || "";
const idMatch = urlArg.match(/[?&]v=([A-Za-z0-9_-]{11})/);
const videoId = idMatch ? idMatch[1] : "BLKVID00001";
const isDumpJson = args.includes("--dump-single-json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  if (isDumpJson) {
    await sleep(30);
    process.stdout.write(JSON.stringify({
      id: videoId,
      title: "Judul " + videoId,
      duration: 180,
      thumbnail: "https://mock.ytimg.test/vi/" + videoId + "/hqdefault.jpg",
    }) + "\\n");
    return;
  }
  if (videoId.startsWith("BLKSLW")) {
    await sleep(2200);
  } else {
    await sleep(40);
  }
  process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
}
main().catch((e) => { process.stderr.write(String(e) + "\\n"); process.exit(1); });
`;
  fs.writeFileSync(scriptPath, code, "utf8");
  return scriptPath;
}

function createMockFetchPreload(tmpDir) {
  const preloadPath = path.join(tmpDir, "cdp-fetch.mjs");
  const code = `
const origFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input?.url || "";
  const m = url.match(/^https:\\/\\/www\\.youtube\\.com\\/watch\\?v=(BLK[A-Za-z0-9_-]{8})/);
  if (m) {
    const id = m[1];
    const html = "<html><script>var ytInitialPlayerResponse = " + JSON.stringify({
      playabilityStatus: { status: "OK" },
      videoDetails: {
        videoId: id,
        title: "Judul " + id,
        lengthSeconds: "180",
        thumbnail: { thumbnails: [{ url: "https://mock.ytimg.test/vi/" + id + "/hqdefault.jpg" }] },
      },
    }) + ";</script></html>";
    return new Response(html, { status: 200, headers: { "content-type": "text/html" } });
  }
  if (url.startsWith("https://mock.googlevideo.test/")) {
    return new Response("#EXTM3U\\n#EXT-X-ENDLIST\\n", { status: 200 });
  }
  return origFetch(input, init);
};
`;
  fs.writeFileSync(preloadPath, code, "utf8");
  return preloadPath;
}

async function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let seq = 1;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = seq++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const res = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`CDP eval error: ${res.exceptionDetails.text}`);
    }
    return res.result?.value;
  };
  return { ws, send, evaluate, close: () => ws.close() };
}

async function runScenario3ChromiumCdpStress() {
  if (!fs.existsSync(CHROME_EXE)) {
    console.log("SKIP 3: tools/browser/chrome.exe not found");
    return;
  }
  if (!fs.existsSync(LIVE_LICENSE_PATH)) {
    console.log("SKIP 3: data/license.json not found");
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-bgblink-cdp-"));
  const dataDir = path.join(tmpDir, "data");
  const cacheDir = path.join(tmpDir, "cache");
  const profileDir = path.join(tmpDir, "chrome-profile");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.mkdirSync(profileDir, { recursive: true });
  fs.copyFileSync(LIVE_LICENSE_PATH, path.join(dataDir, "license.json"));

  // Prepare 3 local BGM files (minimal valid wav served via /bgm/media/...)
  const bgmWavBuf = makeTestWav(2.0);
  const bgmFiles = [
    { id: "bgm_cdp_1", videoId: "BLKBGM00001", file: path.join(cacheDir, "BLKBGM00001.bgm.m4a") },
    { id: "bgm_cdp_2", videoId: "BLKBGM00002", file: path.join(cacheDir, "BLKBGM00002.bgm.m4a") },
    { id: "bgm_cdp_3", videoId: "BLKBGM00003", file: path.join(cacheDir, "BLKBGM00003.bgm.m4a") },
  ];
  for (const t of bgmFiles) fs.writeFileSync(t.file, bgmWavBuf);

  // Seed initial state.json with 3 ready BGM tracks
  fs.writeFileSync(
    path.join(dataDir, "state.json"),
    JSON.stringify({
      session: { id: "cdp-sess", date: "2026-12-26", nextNumber: 1, archivedDone: 0 },
      tickets: [],
      tableCycles: {},
      current: null,
      intro: null,
      events: [],
      bgm: {
        enabled: true,
        activeIndex: 0,
        volume: 35,
        position: 0,
        seekId: 1,
        transitionSeq: 1,
        tracks: bgmFiles.map((t, i) => ({
          id: t.id,
          videoId: t.videoId,
          url: `https://www.youtube.com/watch?v=${t.videoId}`,
          title: `BGM Test ${i + 1}`,
          duration: 180,
          thumbnail: `https://i.ytimg.com/vi/${t.videoId}/hqdefault.jpg`,
          status: "ready",
          file: t.file,
          error: null,
        })),
      },
      settings: {
        introMode: "smart",
        introTableSec: 2,
        introSongSec: 2,
        crossfadeEnabled: false,
        chimeEnabled: false,
      },
    }),
    "utf8",
  );

  const serverPort = await getFreePort();
  const cdpPort = await getFreePort();
  const baseUrl = `http://127.0.0.1:${serverPort}`;
  const mockYtDlp = createMockYtDlpScript(tmpDir);
  const mockFetch = createMockFetchPreload(tmpDir);

  const srvChild = spawn(process.execPath, ["--import", pathToFileURL(mockFetch).href, SERVER_PATH], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      PORT: String(serverPort),
      HOST: "127.0.0.1",
      KARIST_DATA_DIR: dataDir,
      KARIST_CACHE_DIR: cacheDir,
      KARIST_LOW_MEM: "0",
      KARIST_PLAYER: "browser",
      YTDLP_PATH: mockYtDlp,
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  let chromeChild = null;
  let cdp = null;
  const srvLogs = [];
  srvChild.stdout.on("data", (d) => srvLogs.push(d.toString("utf8")));
  srvChild.stderr.on("data", (d) => srvLogs.push(d.toString("utf8")));

  try {
    await waitFor(async () => {
      if (srvChild.exitCode !== null) throw new Error(`Server exited early: ${srvLogs.join("")}`);
      try {
        const res = await fetch(`${baseUrl}/api/auth/status`);
        return res.ok && fs.existsSync(path.join(dataDir, "kode-akses.txt"));
      } catch {
        return false;
      }
    }, 15_000, 50, "server boot");

    const extractSid = (res) => {
      const raw = (res.headers.getSetCookie?.() || []).find((c) => c.startsWith("karist_sid=")) || "";
      return raw.split(";")[0].split("=")[1] || "";
    };
    const opLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: readAccessCode(dataDir), role: "operator", label: "CdpOp" }),
    });
    const opCookie = `karist_sid=${extractSid(opLogin)}`;
    const dispLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: readAccessCode(dataDir), role: "display", label: "CdpTV" }),
    });
    const dispSid = extractSid(dispLogin);
    assert.ok(opCookie && dispSid, "Failed to obtain session cookies");

    // Upload real PNGs for custom intro-bg & idle-bg
    const introPng = makeValidPngBuffer(96, 54, 40, 110, 60);
    const idlePng = makeValidPngBuffer(96, 54, 30, 60, 120);
    assert.equal(
      (await fetch(`${baseUrl}/api/settings/intro-bg`, {
        method: "POST",
        headers: { Cookie: opCookie, "Content-Type": "image/png", "X-File-Name": "intro.png" },
        body: introPng,
      })).status,
      200,
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/settings/idle-bg`, {
        method: "POST",
        headers: { Cookie: opCookie, "Content-Type": "image/png", "X-File-Name": "idle.png" },
        body: idlePng,
      })).status,
      200,
    );

    // Launch headless Chromium
    chromeChild = spawn(
      CHROME_EXE,
      [
        "--headless=new",
        `--remote-debugging-port=${cdpPort}`,
        `--user-data-dir=${profileDir}`,
        "--autoplay-policy=no-user-gesture-required",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-gpu",
        "--disable-dev-shm-usage",
        "--disable-background-networking",
        "--window-size=1280,720",
        "about:blank",
      ],
      { stdio: ["ignore", "pipe", "pipe"], windowsHide: true },
    );

    const targets = await waitFor(async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
        if (!res.ok) return null;
        const list = await res.json();
        return list.find((t) => t.type === "page") ? list : null;
      } catch {
        return null;
      }
    }, 12_000, 100, "Chrome CDP endpoint");

    const pageTarget = targets.find((t) => t.type === "page");
    cdp = await createCdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.send("Network.enable");
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.setCookie", {
      name: "karist_sid",
      value: dispSid,
      domain: "127.0.0.1",
      path: "/",
    });

    // Inject monitor before display.js runs
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `
        window.__bgMon = {
          mode: "custom",
          customIdleDropCount: 0,
          defaultBothZeroCount: 0,
          introSrcClearCount: 0,
          introLoadedDropCount: 0,
          idleFlashDuringPrepGap: 0,
          prepGapSawLoading: false,
          watchPrepGap: false,
        };
        function checkFrame() {
          const m = window.__bgMon;
          const idle = document.querySelector("#idle");
          const idleBgImg = document.querySelector("#idle-bg-img");
          const idleBgmBackdrop = document.querySelector("#idle-bgm-backdrop");
          const introBgImg = document.querySelector("#intro-bg-img");
          const stageLoading = document.querySelector("#stage-loading");
          if (idle && !idle.hidden && idleBgImg && idleBgmBackdrop) {
            const bgOp = parseFloat(getComputedStyle(idleBgImg).opacity || "0");
            const artOp = parseFloat(getComputedStyle(idleBgmBackdrop).opacity || "0");
            if (m.mode === "custom" && m.armCustomCheck) {
              if (!idleBgImg.classList.contains("is-loaded") || bgOp < 0.05) {
                m.customIdleDropCount += 1;
              }
            }
            if (m.mode === "default" && m.armDefaultCheck) {
              if (bgOp < 0.05 && artOp < 0.05) {
                m.defaultBothZeroCount += 1;
              }
            }
          }
          if (m.armIntroCheck && introBgImg) {
            if (!introBgImg.getAttribute("src")) m.introSrcClearCount += 1;
            if (!introBgImg.classList.contains("is-loaded")) m.introLoadedDropCount += 1;
          }
          if (m.watchPrepGap && idle && stageLoading) {
            if (!idle.hidden) m.idleFlashDuringPrepGap += 1;
            if (!stageLoading.hidden) m.prepGapSawLoading = true;
          }
          requestAnimationFrame(checkFrame);
        }
        window.addEventListener("DOMContentLoaded", () => requestAnimationFrame(checkFrame));
      `,
    });

    await cdp.send("Page.navigate", { url: `${baseUrl}/display` });

    // Wait for idle bg + pre-warmed intro bg to load completely
    await waitFor(
      () =>
        cdp.evaluate(`(() => {
          const idleImg = document.querySelector("#idle-bg-img");
          const introImg = document.querySelector("#intro-bg-img");
          return Boolean(
            idleImg && idleImg.complete && idleImg.naturalWidth > 0 && idleImg.classList.contains("is-loaded") &&
            introImg && introImg.complete && introImg.naturalWidth > 0 && introImg.classList.contains("is-loaded")
          );
        })()`),
      10_000,
      50,
      "initial idleBg and prewarmed introBg loaded",
    );

    // 3A. Verify pre-warm check & arm custom + intro monitors
    await cdp.evaluate(`(() => {
      window.__bgMon.mode = "custom";
      window.__bgMon.armCustomCheck = true;
      window.__bgMon.armIntroCheck = true;
    })()`);

    // 8 rapid BGM switches in custom mode
    for (let i = 0; i < 8; i += 1) {
      if (i % 4 === 2) {
        await fetch(`${baseUrl}/api/bgm/toggle`, {
          method: "POST",
          headers: { Cookie: opCookie, "Content-Type": "application/json" },
          body: JSON.stringify({ enabled: false }),
        });
      } else if (i % 4 === 3) {
        await fetch(`${baseUrl}/api/bgm/toggle`, {
          method: "POST",
          headers: { Cookie: opCookie, "Content-Type": "application/json" },
          body: JSON.stringify({ enabled: true }),
        });
      } else if (i % 2 === 0) {
        await fetch(`${baseUrl}/api/bgm/next`, {
          method: "POST",
          headers: { Cookie: opCookie, "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
      } else {
        await fetch(`${baseUrl}/api/bgm/select`, {
          method: "POST",
          headers: { Cookie: opCookie, "Content-Type": "application/json" },
          body: JSON.stringify({ trackId: bgmFiles[i % 3].id }),
        });
      }
      await sleep(90);
    }
    await sleep(200);
    const monCustom = await cdp.evaluate("window.__bgMon");
    assert.equal(
      monCustom.customIdleDropCount,
      0,
      `Expected 0 custom #idle-bg-img opacity/is-loaded drops during 8 BGM switches, got ${monCustom.customIdleDropCount}`,
    );

    // 3B. Switch to idleBgMode: "default" and verify stage-backdrop stays visible (never both 0) during BGM on/next/off
    await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ idleBgMode: "default" }),
    });
    await waitFor(
      () =>
        cdp.evaluate(`(() => {
          const bd = document.querySelector("#idle-backdrop");
          const img = document.querySelector("#idle-bg-img");
          return bd && bd.dataset.mode === "default" && img && img.complete && img.naturalWidth > 0 && img.classList.contains("is-loaded");
        })()`),
      6000,
      50,
      "default idle backdrop ready",
    );
    await cdp.evaluate(`(() => {
      window.__bgMon.armCustomCheck = false;
      window.__bgMon.mode = "default";
      window.__bgMon.armDefaultCheck = true;
    })()`);
    // Block external ytimg so BGM artwork cannot finish loading instantly (exposes old CSS bug!)
    await cdp.send("Network.setBlockedURLs", { urls: ["*://i.ytimg.com/*"] });
    await fetch(`${baseUrl}/api/bgm/toggle`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: true }),
    });
    await sleep(180);
    await fetch(`${baseUrl}/api/bgm/next`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    await sleep(180);
    await fetch(`${baseUrl}/api/bgm/toggle`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: false }),
    });
    await sleep(180);
    const monDefault = await cdp.evaluate("window.__bgMon");
    assert.equal(
      monDefault.defaultBothZeroCount,
      0,
      `Expected 0 frames where both #idle-bg-img and #idle-bgm-backdrop are opacity 0, got ${monDefault.defaultBothZeroCount}`,
    );

    // 3C. Song 1 Intro (slow stream -> Intro->Preparing gap) -> Playing -> Ended -> Song 2 Intro -> Playing
    await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ idleBgMode: "custom", introBgMode: "custom", introTableSec: 1, introSongSec: 1 }),
    });
    await sleep(150);
    await cdp.evaluate(`(() => {
      window.__bgMon.armDefaultCheck = false;
      window.__bgMon.watchPrepGap = false;
    })()`);

    const tSlowRes = await fetch(`${baseUrl}/api/tickets`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        label: "Meja Slow",
        songs: ["https://www.youtube.com/watch?v=BLKSLW00001", "https://www.youtube.com/watch?v=BLKOK000002"],
      }),
    });
    assert.equal(tSlowRes.status, 201);
    const slowTicket = (await tSlowRes.json()).ticket;

    // Wait for intro to appear, then watch the gap right after intro ends while slot 1 is still preparing
    await waitFor(
      async () => {
        const st = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: opCookie } })).json();
        return Boolean(st.intro?.ticketId === slowTicket.id);
      },
      6000,
      40,
      "song 1 intro active",
    );
    await cdp.evaluate("window.__bgMon.watchPrepGap = true;");

    // Wait until slot 1 transitions to current playing
    const stPlaying1 = await waitFor(
      async () => {
        const st = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: opCookie } })).json();
        return st.current?.ticketId === slowTicket.id ? st : null;
      },
      10_000,
      40,
      "song 1 playing after preparing gap",
    );
    await cdp.evaluate("window.__bgMon.watchPrepGap = false;");

    // End song 1 -> trigger song 2 intro -> wait for song 2 playing
    await fetch(`${baseUrl}/api/play/ended`, {
      method: "POST",
      headers: { Cookie: `karist_sid=${dispSid}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketId: stPlaying1.current.ticketId,
        slotNo: stPlaying1.current.slotNo,
        startedAt: stPlaying1.current.startedAt,
      }),
    });
    await waitFor(
      async () => {
        const st = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: opCookie } })).json();
        return Boolean(st.intro?.ticketId === slowTicket.id && st.intro?.slotNo === 2);
      },
      6000,
      40,
      "song 2 intro active",
    );
    await sleep(150);

    const finalMon = await cdp.evaluate("window.__bgMon");
    assert.equal(finalMon.introSrcClearCount, 0, `Expected #intro-bg-img src never cleared, got ${finalMon.introSrcClearCount}`);
    assert.equal(finalMon.introLoadedDropCount, 0, `Expected #intro-bg-img never lost is-loaded, got ${finalMon.introLoadedDropCount}`);
    assert.equal(finalMon.idleFlashDuringPrepGap, 0, `Expected 0 Idle flashes during Intro->Preparing gap, got ${finalMon.idleFlashDuringPrepGap}`);
    assert.equal(finalMon.prepGapSawLoading, true, "Expected #stage-loading visible during Intro->Preparing gap");

    console.log(
      "PASS 3: Real server + headless Chromium CDP /display stress (0 custom idle drops, 0 default double-zero frames, prewarmed intro never cleared, 0 idle flashes in Intro->Prep gap)",
    );
  } finally {
    try { cdp?.close(); } catch {}
    if (chromeChild && chromeChild.exitCode === null) {
      chromeChild.kill("SIGTERM");
      await sleep(250);
      if (chromeChild.exitCode === null) chromeChild.kill("SIGKILL");
    }
    if (srvChild.exitCode === null) {
      srvChild.kill("SIGTERM");
      await sleep(250);
      if (srvChild.exitCode === null) srvChild.kill("SIGKILL");
    }
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

async function main() {
  await runScenario1MpvBgmSwitchStress();
  await runScenario2MpvQueueAndSameBgStress();
  await runScenario3ChromiumCdpStress();
  console.log("ALL BACKGROUND BLINK STRESS SIMULATIONS PASSED");
}

main().catch((err) => {
  console.error("BG BLINK STRESS FAILED:", err);
  process.exit(1);
});
