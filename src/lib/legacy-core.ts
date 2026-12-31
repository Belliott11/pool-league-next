// @ts-nocheck
import { SITE } from "@/lib/site"
import { forPlayer } from "@/lib/pronouns"
import { nbaComps } from "@/lib/nbaComps"
import { metricsFor } from "@/lib/scouting"
import { startNewSeason, suggestSeasonName } from "@/lib/newSeason"
// The classic site's compute layer, column definitions and dependencies, taken verbatim so the numbers match the
// classic site exactly. It started as generated output; the generator is gone, so edit this file directly.
import { PER, gamePace } from "@/lib/per";
import { loadsFor, loadText } from "@/lib/dayLoad";
import { formatDateDisplay as formatDateShort } from "@/lib/format";
import { count as fmtCount, defenderShare, isTransition } from "@/lib/beatRate";
import { facedSample, fgaSample, gamesSample, shotSample } from "@/lib/sampleSize";
import { realPlayerIds } from "@/lib/real";
import { computeRealMatchupTrackRecord as modernMatchupTrackRecord, getRealMatchupModel as modernMatchupModel, predictRealMatchup as modernPredictMatchup } from "@/lib/matchup";
let state = { players: [], games: [], masterVideos: [], rsvps: [], seasonHistory: [], currentSeasonStartedAt: null, playerPhysicalOverrides: {} };
function saveState() { window.dispatchEvent(new CustomEvent("legacy-state-changed")); }
export function setLegacyState(s) { state = s; invalidateComputedCaches(); }
export function setLegacyToggles(t) {
  if (t.imbalanced !== undefined) includeImbalancedGames = t.imbalanced;
  if (t.pastSeasons !== undefined) includePastSeasons = t.pastSeasons;
  if (t.outliers !== undefined) includeOutlierGames = t.outliers;
  invalidateComputedCaches();
}
export function normalizeLegacyState(s) {
  s.masterVideos = s.masterVideos || [];
  s.masterVideos.forEach(m => { if (m.fileName === undefined) m.fileName = null; });
  (s.games || []).forEach(normalizeGame);
  s.seasonHistory = s.seasonHistory || [];
  s.currentSeasonStartedAt = s.currentSeasonStartedAt || null;
  s.playerPhysicalOverrides = s.playerPhysicalOverrides || {};
  s.rsvps = s.rsvps || [];
  return s;
}


function openPlayerDetail(id) { window.dispatchEvent(new CustomEvent("legacy-open-player", { detail: id })); }
function openGame(id) { window.dispatchEvent(new CustomEvent("legacy-open-game", { detail: id })); }
function cloudVideoUrl(game) {
  const m = game.masterVideoId ? (state.masterVideos || []).find((x) => x.id === game.masterVideoId) : null;
  return game.videoUrl || (m && m.url) || null;
}
// Plays a clip inside the panel it was asked from (the page stays where it is). It starts at the clip's start
// and pauses at its end; onDone runs then, so a list of clips can chain.
const inlineClipRuns = new WeakMap();
async function playClipInline(wrap, gameId, start, end, label, onDone) {
  const game = state.games.find((g) => g.id === gameId);
  const player = ensureInlineVideoPlayer(wrap);
  const video = player.querySelector("video");
  const labelEl = player.querySelector(".inline-video-label");
  const prev = inlineClipRuns.get(video);
  if (prev) { video.removeEventListener("timeupdate", prev); inlineClipRuns.delete(video); }
  if (!game) { labelEl.textContent = "Game not found."; return false; }
  labelEl.textContent = "Loading " + formatDateDisplay(game.date) + "…";
  const ok = await loadInlineVideo(game, video, start);
  if (!ok) {
    labelEl.textContent = "No playable video for " + formatDateDisplay(game.date) + ". A YouTube link can only be watched from the game page.";
    return false;
  }
  labelEl.textContent = label || (formatDateDisplay(game.date) + " · " + formatVideoTime(start));
  if (end !== null && end !== undefined) {
    const onTime = () => {
      if (video.currentTime >= end) {
        video.pause();
        video.removeEventListener("timeupdate", onTime);
        inlineClipRuns.delete(video);
        if (onDone) onDone();
      }
    };
    inlineClipRuns.set(video, onTime);
    video.addEventListener("timeupdate", onTime);
  }
  player.scrollIntoView({ behavior: "smooth", block: "nearest" });
  return true;
}
// Every clip in a list of {game, clips}, one after another, in the same panel.
function playClipSequence(wrap, grouped, title) {
  const items = [];
  grouped.forEach(({ game, clips }) => clips.forEach((clip) => items.push({ game, clip })));
  let i = 0;
  const step = async () => {
    if (i >= items.length) {
      ensureInlineVideoPlayer(wrap).querySelector(".inline-video-label").textContent = title + ": that was the last clip.";
      return;
    }
    const { game, clip } = items[i];
    const label = title + " · clip " + (i + 1) + " of " + items.length + " · " + formatDateDisplay(game.date);
    i++;
    const ok = await playClipInline(wrap, game.id, clip.start, clip.end, label, step);
    if (!ok) step();
  };
  step();
}
function showTab() {}
function startLiveGame() {}
function openLiveGameOverlay() {}
function scrollBelowStickyNav() {}
function wireSectionNavExtras() {}
let __trendRenderer = null;
export function setTrendRenderer(fn) { __trendRenderer = fn; }
function renderTrendLineChart(containerId, points, seasonAvg, unitLabel, leagueAvg, opts) {
  const wrap = document.getElementById(containerId);
  // security-ok: the trend renderer is a hook that nothing in the app sets, so this is empty text
  if (wrap) wrap.innerHTML = __trendRenderer ? __trendRenderer(points, seasonAvg, unitLabel, leagueAvg, opts, formatDateDisplay, wrap.clientWidth) : "";
}
let __heatmapRenderer = null;
export function setHeatmapRenderer(fn) { __heatmapRenderer = fn; }
function renderHeatmapSvg(shots, colorFn) {
  if (shots.length === 0 || !__heatmapRenderer) return null;
  return __heatmapRenderer(computeHeatmapCells(shots), shots.length, colorFn === defensiveHeatmapCellColor);
}

const STORAGE_KEY = "poolLeagueStatTracker";

const ICONS = {
  "search": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"m21 21l-4.34-4.34\"/><circle cx=\"11\" cy=\"11\" r=\"8\"/></g>",
  "palette": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M12 22a1 1 0 0 1 0-20a10 9 0 0 1 10 9a5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z\"/><circle cx=\"13.5\" cy=\"6.5\" r=\".5\" fill=\"currentColor\"/><circle cx=\"17.5\" cy=\"10.5\" r=\".5\" fill=\"currentColor\"/><circle cx=\"6.5\" cy=\"12.5\" r=\".5\" fill=\"currentColor\"/><circle cx=\"8.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\"/></g>",
  "link": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71\"/><path d=\"M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71\"/></g>",
  "moon": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401\"/>",
  "sun": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41\"/></g>",
  "user": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2\"/><circle cx=\"12\" cy=\"7\" r=\"4\"/></g>",
  "basketball": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M19.13 5.09C15.22 9.14 10 10.44 2.25 10.94m19.5 1.9c-6.62-1.41-12.14 1-16.38 6.32\"/><path d=\"M8.56 2.75c4.37 6 6 9.42 8 17.72\"/></g>",
  "timer": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M10 2h4m-2 12l3-3\"/><circle cx=\"12\" cy=\"14\" r=\"8\"/></g>",
  "chart": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M3 3v16a2 2 0 0 0 2 2h16m-3-4V9m-5 8V5M8 17v-3\"/>",
  "users": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3.128a4 4 0 0 1 0 7.744M22 21v-2a4 4 0 0 0-3-3.87\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/></g>",
  "upload": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M12 3v12m5-7l-5-5l-5 5m14 7v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/>",
  "video": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"m16 13l5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5\"/><rect width=\"14\" height=\"12\" x=\"2\" y=\"6\" rx=\"2\"/></g>",
  "pencil": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497zM15 5l4 4\"/>",
  "scale": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M12 3v18m7-13l3 8a5 5 0 0 1-6 0zV7\"/><path d=\"M3 7h1a17 17 0 0 0 8-2a17 17 0 0 0 8 2h1M5 8l3 8a5 5 0 0 1-6 0zV7m2 14h10\"/></g>",
  "calendar": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M8 2v3m8-3v3\"/><rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M3 9h18\"/></g>",
  "megaphone": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z\"/><path d=\"M6 14a12 12 0 0 0 2.4 7.2a2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14M8 6v8\"/></g>",
  "stop": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M2.586 16.726A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2h6.624a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586z\"/>",
  "flame": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0a5 5 0 0 1 1-3a1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4\"/>",
  "lowlight": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 8v8m-4-4l4 4l4-4\"/></g>",
  "check": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M20 6L9 17l-5-5\"/>",
  "x": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M18 6L6 18M6 6l12 12\"/>",
  "trophy": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M10 14.66V17a1 1 0 0 1-1 1a2 2 0 0 0-2 2v2m7-7.34V17a1 1 0 0 0 1 1a2 2 0 0 1 2 2v2m.916-12H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3M4 22h16\"/><path d=\"M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z\"/><path d=\"M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3\"/></g>",
  "shield": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\"/>",
  "wall": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M12 9v6m4 0v6m0-18v6M3 15h18M3 9h18M8 15v6M8 3v6\"/></g>",
  "gem": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M10.5 3L8 9l4 13l4-13l-2.5-6\"/><path d=\"M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 .013 2.382l-7.99 10.986a2 2 0 0 1-3.247 0l-7.99-10.986A2 2 0 0 1 2.4 7.8l2.998-3.997A2 2 0 0 1 7 3zM2 9h20\"/></g>",
  "trendingUp": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M16 7h6v6\"/><path d=\"m22 7l-8.5 8.5l-5-5L2 17\"/></g>",
  "star": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z\"/>",
  "medal": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M7.21 15L2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15M11 12L5.12 2.2M13 12l5.88-9.8M8 7h8\"/><circle cx=\"12\" cy=\"17\" r=\"5\"/><path d=\"M12 18v-2h-.5\"/></g>",
  "sadface": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M16 16s-1.5-2-4-2s-4 2-4 2m1-7h.01M15 9h.01\"/></g>",
  "target": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><circle cx=\"12\" cy=\"12\" r=\"6\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/></g>",
  "crown": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294zM5 21h14\"/>",
  "dice": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><rect width=\"12\" height=\"12\" x=\"2\" y=\"10\" rx=\"2\" ry=\"2\"/><path d=\"m17.92 14l3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6M6 18h.01M10 14h.01M15 6h.01M18 9h.01\"/></g>",
  "warning": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"m21.73 18l-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4m0 4h.01\"/>",
  "snowflake": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"m10 20l-1.25-2.5L6 18m4-14L8.75 6.5L6 6m8 14l1.25-2.5L18 18M14 4l1.25 2.5L18 6\"/><path d=\"m17 21l-3-6h-4m7-12l-3 6l1.5 3M2 12h6.5L10 9m10 1l-1.5 2l1.5 2\"/><path d=\"M22 12h-6.5L14 15M4 10l1.5 2L4 14m3 7l3-6l-1.5-3M7 3l3 6h4\"/></g>",
  "pin": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0\"/><circle cx=\"12\" cy=\"10\" r=\"3\"/></g>",
  "film": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M7 3v18M3 7.5h4M3 12h18M3 16.5h4M17 3v18m0-13.5h4m-4 9h4\"/></g>",
  "play": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z\"/>",
  "save": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z\"/><path d=\"M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7M7 3v4a1 1 0 0 0 1 1h7\"/></g>",
  "ban": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M4.929 4.929L19.07 19.071\"/></g>",
  "clipboard": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\"/><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2m4 7h4m-4 5h4m-8-5h.01M8 16h.01\"/></g>",
  "handshake": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"m11 17l2 2a1 1 0 1 0 3-3\"/><path d=\"m14 14l2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4\"/><path d=\"m21 3l1 11h-2M3 3L2 14l6.5 6.5a1 1 0 1 0 3-3M3 4h8\"/></g>"
};

function icon(name, extraClass) {
  const body = ICONS[name];
  if (!body) return "";
  return `<svg class="icon${extraClass ? " " + extraClass : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

const TIMESTAMP_LEAD_SECONDS = 5;

const STAT_FIELDS = ["pts", "oreb", "dreb", "ast", "stl", "blk", "tov", "pf"];

const STAT_LABELS = { pts: "PTS", oreb: "OREB", dreb: "DREB", ast: "AST", stl: "STL", blk: "BLK", tov: "TOV", pf: "PF" };

const INCLUDE_IMBALANCED_KEY = "poolLeagueIncludeImbalancedGames";

let includeImbalancedGames = localStorage.getItem(INCLUDE_IMBALANCED_KEY) === "true";

function isBalancedGame(game) {
  return game.teamA.length === game.teamB.length;
}

const INCLUDE_PAST_SEASONS_KEY = "poolLeagueIncludePastSeasons";

const BACKUP_META_KEY = "poolLeagueBackupMeta";

const BACKUP_NUDGE_DAYS = 7;

let includePastSeasons = localStorage.getItem(INCLUDE_PAST_SEASONS_KEY) === "true";

function isCurrentSeasonGame(game) {
  return !state.currentSeasonStartedAt || (game.date || "") >= state.currentSeasonStartedAt;
}

// Where the season stats start counting. It sits earlier than the season start while a new season is still short of games (see
// season.ts). Set from outside and never saved, so the stored season start is untouched.
let statsFrom = null;
function setStatsFrom(date) { statsFrom = date || null; }
function inStatsWindow(game) {
  const from = statsFrom || state.currentSeasonStartedAt;
  return !from || (game.date || "") >= from;
}

function isQualifyingGame(game) {
  return game.scoringEvents.length > 0
    && (includeImbalancedGames || isBalancedGame(game))
    && (includePastSeasons || inStatsWindow(game));
}

const INCLUDE_OUTLIER_GAMES_KEY = "poolLeagueIncludeOutlierGames";

let includeOutlierGames = localStorage.getItem(INCLUDE_OUTLIER_GAMES_KEY) !== "false";

function quantile(sortedValues, q) {
  const pos = (sortedValues.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sortedValues[base + 1] !== undefined
    ? sortedValues[base] + rest * (sortedValues[base + 1] - sortedValues[base])
    : sortedValues[base];
}

const OUTLIER_MIN_GAMES = 4;

function qualifyingGamesForPlayer(playerId) {
  const base = state.games.filter(g => isQualifyingGame(g) && (g.teamA.includes(playerId) || g.teamB.includes(playerId)));
  if (includeOutlierGames || base.length < OUTLIER_MIN_GAMES) return base;
  const withTwoWay = base.map(g => ({ game: g, twoWay: computeRateSummaryForGames(playerId, [g]).twoWayPer25 }));
  const sorted = [...withTwoWay.map(x => x.twoWay)].sort((a, b) => a - b);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const lowerBound = q1 - 1.5 * iqr;
  const upperBound = q3 + 1.5 * iqr;
  return withTwoWay.filter(x => x.twoWay >= lowerBound && x.twoWay <= upperBound).map(x => x.game);
}

const TAGGED_STAT_CONFIG = [
  { field: "tov", eventsKey: "turnoverEvents", label: "TOV", prompt: "Who forced/recovered it, if anyone?", verb: "Turnover", requireOpponent: false },
  { field: "stl", eventsKey: "stealEvents", label: "STL", prompt: "Who did they steal it from?", verb: "Steal", requireOpponent: true },
  { field: "pf", eventsKey: "foulEvents", label: "PF", prompt: "Who was fouled?", verb: "Foul", requireOpponent: false }
];

const JUMP_SECTION_ID_PREFIX = { leaderboard: "lb-section-", games: "games-section-", export: "export-section-" };

function buildJumpSearchIndex() {
  const items = [];
  // Every tab exists as both a top-nav button (desktop) and a bottom-tab-bar button (phone),
  // and depending on viewport width exactly one of those two is actually display:none at any
  // moment -- checking only one copy would make the index go empty at whichever width hides it,
  // or wrongly include a tab neither copy shows (Players/Export for a viewer guest, Stat Entry).
  // So: look at every copy, keep a tab if ANY copy of it is currently visible.
  const visibleTabs = new Map();
  document.querySelectorAll(".tab-btn[data-tab]").forEach(btn => {
    const tab = btn.dataset.tab;
    if (visibleTabs.has(tab) || getComputedStyle(btn).display === "none") return;
    const labelEl = btn.querySelector(".bottom-tab-label");
    const label = (labelEl ? labelEl.textContent : btn.textContent).trim();
    if (label) visibleTabs.set(tab, label);
  });
  visibleTabs.forEach((label, tab) => items.push({ label, tab, section: null, tabLabel: label }));
  Object.keys(JUMP_SECTION_ID_PREFIX).forEach(scope => {
    document.querySelectorAll(`.player-section-nav[data-nav-scope="${scope}"] .player-section-nav-link`).forEach(btn => {
      items.push({ label: btn.textContent.trim(), tab: scope, section: btn.dataset.section, tabLabel: visibleTabs.get(scope) || scope });
    });
  });
  return items;
}

let currentGameId = null;

const localVideoBlobUrls = {};

const VIDEO_DB_NAME = "poolLeagueVideos";

const VIDEO_STORE = "videos";

function openVideoDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(VIDEO_DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(VIDEO_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getVideoFile(gameId) {
  const db = await openVideoDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VIDEO_STORE, "readonly");
    const req = tx.objectStore(VIDEO_STORE).get(gameId);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function deleteVideoFile(gameId) {
  const db = await openVideoDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VIDEO_STORE, "readwrite");
    tx.objectStore(VIDEO_STORE).delete(gameId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAllStoredVideoIds() {
  const db = await openVideoDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VIDEO_STORE, "readonly");
    const req = tx.objectStore(VIDEO_STORE).getAllKeys();
    req.onsuccess = () => resolve(new Set(req.result));
    req.onerror = () => reject(req.error);
  });
}

function normalizeGame(game) {
  game.teamA = game.teamA || [];
  game.teamB = game.teamB || [];
  game.stats = game.stats || [];
  game.matchups = game.matchups || [];
  game.scoringEvents = game.scoringEvents || [];
  game.turnoverEvents = game.turnoverEvents || [];
  game.stealEvents = game.stealEvents || [];
  game.foulEvents = game.foulEvents || [];
  game.plays = game.plays || [];
  if (game.winner !== "A" && game.winner !== "B") game.winner = null;
  // Which screen-side hoop Team A shoots at this game (Team B is always the other one) — lets
  // shots split by facing direction (e.g. sun/glare effects: does a player shoot worse staring
  // into it one way than the other). null means not set (most existing games, before this field
  // existed). Deliberately doesn't touch shotLocation's own x/y meaning at all — that stays
  // exactly what it's always been, so heatmaps and shot charts are unaffected either way.
  if (game.teamADirection !== "left" && game.teamADirection !== "right") game.teamADirection = null;
  // Human-confirmed only (see poolean-stopped-early-spec.md), same "can't be inferred from the
  // box score" reasoning as dunk -- defaults false for every game logged before this field
  // existed, exactly like dunk defaults to undefined until reviewed, except here "not yet
  // reviewed" and "wasn't stopped early" are the same starting assumption, so false is fine as
  // the default rather than needing its own three-state backlog like dunk's undefined/true/false.
  game.stoppedEarly = game.stoppedEarly === true;
  // A game can either have its own video, or point into a shared "session" recording that
  // covers several games back-to-back — masterVideoId + videoStart/videoEnd cover that second
  // case. videoStart always has a value (playback needs somewhere to seek to); videoEnd is
  // optional — null means "runs to the end of the recording" rather than a real bound.
  game.masterVideoId = game.masterVideoId || null;
  game.videoStart = game.videoStart || 0;
  if (game.videoEnd === undefined) game.videoEnd = null;
  // Migrate the old single-defender field (from before double-teams were supported) into
  // the array form used everywhere now.
  game.scoringEvents.forEach(ev => {
    if (!ev.defenderIds) {
      ev.defenderIds = ev.defenderId ? [ev.defenderId] : [];
      delete ev.defenderId;
    }
    if (ev.assistId === undefined) ev.assistId = null;
    // contestLevel: how hard the tagged defender(s) actually challenged the shot -- null until
    // reviewed (see Review Contests & Passers backfill), only ever a real judgment call
    // (light/medium/heavy) once defenderIds isn't empty. A shot with no defender tagged at all
    // needs no judgment call -- "none" (no contest) is already the known, correct answer, so it's
    // auto-assigned here instead of sitting in the review queue forever.
    if (ev.contestLevel === undefined) ev.contestLevel = null;
    if (ev.contestLevel === null && (ev.defenderIds || []).length === 0) ev.contestLevel = "none";
    // passerId: who passed to the shooter, mirroring assistId (which only ever gets set on a MAKE,
    // by design -- see the isMiss check where assistId is written during live entry) for misses
    // too. "none" is a real reviewed answer (confirmed no clear passer), distinct from null (not
    // reviewed yet), so Review Contests & Passers knows which misses still need a look. A make's
    // passer is never a separate judgment call -- it's exactly whoever Stat Entry's own "Assisted
    // by?" step already credited (or confirmed nobody), so it's auto-copied from assistId here.
    if (ev.passerId === undefined) ev.passerId = null;
    if (ev.passerId === null && ev.made !== false) ev.passerId = ev.assistId || "none";
    if (ev.blockerId === undefined) ev.blockerId = null;
    if (ev.turnoverEventId === undefined) ev.turnoverEventId = null;
    if (ev.rebounderId === undefined) ev.rebounderId = null;
    // Who was contesting position against the rebounder specifically -- the rebound equivalent
    // of defenderIds, see poolean-rebound-battles-spec.md. A real, new per-play tagging step
    // (who was actually matched up on the rebounder at the moment of the rebound), not inferred
    // from anything already logged -- defaults empty (not yet tagged).
    if (!ev.reboundContesterIds) ev.reboundContesterIds = [];
    if (ev.shotType === undefined) ev.shotType = null;
    // Migrate the old field name ("reboundNoBoxOut") from before this got renamed to match the
    // rest of the feature's own "contest" terminology.
    if (ev.reboundNoBoxOut !== undefined) {
      ev.reboundNoContest = ev.reboundNoBoxOut;
      delete ev.reboundNoBoxOut;
    }
    // Distinct from "not yet reviewed" (empty contesterIds, reboundNoContest false): this is the
    // explicit, reviewed answer "nobody was actually contesting this rebound at all" -- a real,
    // informative tag in its own right (an uncontested/leaked-out rebound), not the same as
    // "didn't look." Needed so the backfill panel can tell the two apart and stop re-surfacing a
    // shot that's genuinely been reviewed and had nothing to tag.
    if (ev.reboundNoContest === undefined) ev.reboundNoContest = false;
    if (ev.shotLocation === undefined) ev.shotLocation = null;
  });
  // Turnovers logged before steals (or misses ruled out of bounds) auto-created a linked one
  // won't have these fields.
  game.turnoverEvents.forEach(ev => {
    if (ev.stealEventId === undefined) ev.stealEventId = null;
    if (ev.missEventId === undefined) ev.missEventId = null;
  });
  // Events logged before video-timestamp capture won't have this field — null just means
  // "no timestamp available," same as one logged with no video loaded.
  const allTimedEvents = [...game.scoringEvents, ...game.turnoverEvents, ...game.stealEvents, ...game.foulEvents, ...game.matchups];
  allTimedEvents.forEach(ev => {
    if (ev.videoTime === undefined) ev.videoTime = null;
  });
  // One-time backdate of every timestamp captured before TIMESTAMP_LEAD_SECONDS existed, so
  // old entries jump to the same few-seconds-early spot as new ones instead of landing right on
  // the play (or after it). Flagged so this never runs twice on the same game.
  if (!game.timestampsBackdated) {
    allTimedEvents.forEach(ev => {
      if (ev.videoTime !== null) ev.videoTime = Math.max(0, ev.videoTime - TIMESTAMP_LEAD_SECONDS);
    });
    game.timestampsBackdated = true;
  }
  recomputeDerivedStats(game);
}

function invalidateComputedCaches() {
  leaderboardCache = null;
  winSharesWeightsCache = null;
  calibrationCache = null;
}

// The same text from format.ts, which keeps one formatter instead of building one for every date (2026-12-13).
function formatDateDisplay(dateStr) {
  return formatDateShort(dateStr);
}

function renderStandingsSidebar(containerId) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;
  const rows = computeLeaderboard().filter(r => r.gp > 0).sort((a, b) => b.twoWayPer25 - a.twoWayPer25);
  if (rows.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No games with players yet.</p>';
    return;
  }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <table class="standings-mini-table">
      <thead><tr><th>#</th><th>Player</th><th>W-L</th><th>Two-Way/G</th></tr></thead>
      <tbody>
        ${rows.map((r, i) => `
          <tr>
            <td>${i + 1}</td>
            <td class="standings-mini-name"><button type="button" class="icon-btn standings-mini-player-btn" data-player-id="${escapeHtml(r.player.id)}">${renderPlayerAvatar(r.player)}${escapeHtml(r.player.name)}</button></td>
            <td>${r.wins}-${r.losses}${r.ties ? `-${r.ties}` : ""}</td>
            <td class="num-cell">${r.twoWayPer25.toFixed(1)}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
  wrap.querySelectorAll(".standings-mini-player-btn").forEach(btn => {
    btn.addEventListener("click", () => openPlayerDetail(btn.dataset.playerId));
  });
}

function renderGamesSidebarRecent() {
  const wrap = document.getElementById("gamesSidebarRecent");
  if (!wrap) return;
  const games = [...state.games].sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 5);
  if (games.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No games logged yet.</p>';
    return;
  }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <ul class="sidebar-recent-games-list">
      ${games.map(g => {
        const reviewed = g.scoringEvents.length > 0;
        const scoreLine = reviewed ? `${teamScore(g, g.teamA)}–${teamScore(g, g.teamB)}` : "Not reviewed";
        return `
          <li>
            <button type="button" class="icon-btn sidebar-recent-game-btn" data-game-id="${escapeHtml(g.id)}">
              <span class="sidebar-recent-game-date">${escapeHtml(formatDateDisplay(g.date))}</span>
              <span class="${reviewed ? "sidebar-recent-game-score" : "sidebar-recent-game-unreviewed"}">${scoreLine}</span>
            </button>
          </li>
        `;
      }).join("")}
    </ul>
  `;
  wrap.querySelectorAll(".sidebar-recent-game-btn").forEach(btn => {
    btn.addEventListener("click", () => openGame(btn.dataset.gameId));
  });
}

function renderLeaderboardHighlights() {
  const wrap = document.getElementById("leaderboardSidebarHighlights");
  if (!wrap) return;
  const board = computeLeaderboard().filter(r => r.gp > 0);
  const cards = [];

  // Biggest positive Last 5 vs. season Two-Way/G gap, not just the highest raw Last 5 number —
  // a great player having a normal week shouldn't outrank someone actually trending up. Needs at
  // least 3 of their last 5 games logged to count as a real trend, and a real ▲ (same >0.5
  // threshold the Last 5 column itself uses), not just noise around a flat week.
  const hotStreak = board
    .filter(r => r.last5Gp >= 3)
    .map(r => ({ player: r.player, delta: r.last5TwoWayPer25 - r.twoWayPer25, last5: r.last5TwoWayPer25, season: r.twoWayPer25 }))
    .filter(r => r.delta > 0.5)
    .sort((a, b) => b.delta - a.delta)[0];
  if (hotStreak) {
    cards.push({ icon: icon("flame"), label: "Hot Streak", player: hotStreak.player,
      detail: `${hotStreak.last5.toFixed(1)} Two-Way/G over their last 5, up from ${hotStreak.season.toFixed(1)} on the season` });
  }

  // Same ranking as the full Consistency panel, just the #1 surfaced here.
  const consistent = computeConsistencyStandings()[0];
  if (consistent) {
    cards.push({ icon: icon("target"), label: "Most Consistent", player: consistent.player,
      detail: `±${consistent.stdDev.toFixed(1)} Two-Way/G std dev across ${consistent.gp} games` });
  }

  // Best TS% in games decided by the calibrated close-game margin or fewer — needs at least 5
  // combined FGA+FTA in those games so one hot make doesn't read as a real clutch performer.
  const clutch = computeCloseGameShooting().filter(r => r.attempts >= 5).sort((a, b) => b.ts - a.ts)[0];
  if (clutch) {
    cards.push({ icon: icon("gem"), label: "Clutch", player: clutch.player,
      detail: `${clutch.ts}% TS in ${clutch.gp} close game${clutch.gp === 1 ? "" : "s"} (${clutch.attempts} att)` });
  }

  // The single most-repeated passer-to-scorer connection, league-wide — same data as the
  // Assist Connections panel, just its #1 row surfaced here.
  const topDuo = computeAssistConnections()[0];
  if (topDuo) {
    cards.push({ icon: icon("link"), label: "Top Assist Duo", player: topDuo.passer,
      detail: `${topDuo.count} assist${topDuo.count === 1 ? "" : "s"} to ${playerLink(topDuo.scorer.id, topDuo.scorer.name)}` });
  }

  // League's top Def Rating/G — every other card here leans offense/situational, so this rounds
  // things out with a defense-focused one. Same formula and column as the main table's own
  // Def Rating/G, just the #1 surfaced here instead of requiring a sort click.
  const bestDefender = [...board]
    .map(r => ({ player: r.player, defRating: defensiveRating(r.rate, r.rateDefense) }))
    .sort((a, b) => b.defRating - a.defRating)[0];
  if (bestDefender) {
    cards.push({ icon: icon("shield"), label: "Best Defender", player: bestDefender.player,
      detail: `${bestDefender.defRating.toFixed(1)} Def Rating/G` });
  }

  if (cards.length === 0) {
    wrap.innerHTML = '<p class="empty-state">Not enough games logged yet for any highlight to qualify.</p>';
    return;
  }

  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = cards.map(c => `
    <div class="sidebar-highlight-card">
      <div class="sidebar-highlight-label">${c.icon} ${escapeHtml(c.label)}</div>
      <button type="button" class="icon-btn standings-mini-player-btn sidebar-highlight-player" data-player-id="${escapeHtml(c.player.id)}">${renderPlayerAvatar(c.player)}${escapeHtml(c.player.name)}</button>
      <div class="sidebar-highlight-detail">${c.detail}</div>
    </div>
  `).join("");
  wrap.querySelectorAll(".sidebar-highlight-player").forEach(btn => {
    btn.addEventListener("click", () => openPlayerDetail(btn.dataset.playerId));
  });
}

function physicalProfileTags(phys) {
  if (!phys) return [];
  return phys.roles.map(r => ({ label: PHYSICAL_ROLE_LABELS[r], kind: r }));
}

let editingPhysicalProfileId = null;

let playersRoleFilter = new Set();

function renderPlayersRoleFilter() {
  const wrap = document.getElementById("playersRoleFilter");
  if (!wrap) return;
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  wrap.innerHTML = Object.entries(PHYSICAL_ROLE_LABELS).map(([key, label]) => {
    const active = playersRoleFilter.has(key);
    return `<button type="button" class="profile-tag profile-tag-${key} role-filter-chip${active ? " active" : ""}" data-role="${key}">${escapeHtml(label)}</button>`;
  }).join("");
  wrap.querySelectorAll(".role-filter-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      const role = chip.dataset.role;
      if (playersRoleFilter.has(role)) playersRoleFilter.delete(role);
      else playersRoleFilter.add(role);
      renderPlayers();
    });
  });
}

const PLAYER_PHOTO_FILES = {
  adam: "adam.jpg", alex: "alex.png", ben: "ben.png", evan: "evan.jpg",
  "g-danny": "g-danny.jpg", "g-ian": "g-ian.jpg", "g-lukas": "g-lukas.jpg",
  "g-michael-k": "g-michael-k.jpg", "g-michael-t": "g-michael-t.jpg",
  jason: "jason.jpg", kayla: "kayla.jpg", "logan-hoskins": "logan-hoskins.jpg",
  "logan-watson": "logan-watson.jpg", phillip: "phillip.jpg",
  reilly: "reilly.jpg", ryder: "ryder.png", sean: "sean.jpg", viraj: "viraj.png",
  will: "will.png", zach: "zach.jpg"
};

function avatarHueForPlayer(id) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return hash % 360;
}

function renderPlayerAvatar(player, size = "normal", ringClass = "") {
  if (!player) return "";
  const ring = ringClass ? ` ${ringClass}` : "";
  const photoFile = PLAYER_PHOTO_FILES[player.id];
  if (photoFile) {
    return `<img src="${import.meta.env.BASE_URL}photos/sm/${photoFile.replace(/\.[^.]+$/, ".webp")}" alt="" loading="lazy" decoding="async" class="player-avatar player-avatar-${size}${ring}">`;
  }
  const initial = (player.name.trim().charAt(0) || "?").toUpperCase();
  const hue = avatarHueForPlayer(player.id);
  return `<span class="player-avatar player-avatar-${size}${ring}" style="background:hsl(${hue}, 55%, 42%)">${escapeHtml(initial)}</span>`;
}

function playerAvatarRingClass(playerId) {
  const t = computePlayerAwardTier(playerId);
  return t ? `player-avatar-ring-${t.color}-${t.isCurrent ? "current" : "past"}` : "";
}

function renderPlayers() {
  renderPlayersRoleFilter();
  const list = document.getElementById("playersList");
  list.innerHTML = "";
  if (state.players.length === 0) {
    list.innerHTML = '<p class="empty-state">No players yet. Add one above.</p>';
    return;
  }
  const sortedPlayers = [...state.players].sort((a, b) => a.name.localeCompare(b.name));
  const visiblePlayers = playersRoleFilter.size === 0
    ? sortedPlayers
    : sortedPlayers.filter(p => (getPlayerPhysicalData(p.id)?.roles || []).some(r => playersRoleFilter.has(r)));
  if (visiblePlayers.length === 0) {
    list.innerHTML = '<p class="empty-state">No players match the selected role filter.</p>';
    return;
  }
  visiblePlayers.forEach(p => {
    const row = document.createElement("div");
    row.className = "roster-row";
    // Notable things from Ben's own Player Profiles scouting — role(s) plus build, but only when
    // build is notable (skinny/strong end of the scale, not "Average") — a quick visual scan of
    // who's who on the roster, same profile data the Balance Teams tiebreak already reads, just
    // surfaced here too, editable from this tab (see renderPhysicalProfileEditor() below). Hover
    // any tag for Ben's original scouting sentence.
    const phys = getPlayerPhysicalData(p.id);
    const tags = physicalProfileTags(phys);
    // Effort deliberately never becomes its own tag pill (see PLAYER_PHYSICAL_DATA's own
    // comment) — this hover title is the one place it's visible on this row.
    const tagsTitleText = phys?.effort !== undefined
      ? `Effort: ${EFFORT_LABELS[phys.effort]}${phys.note ? " (" + phys.note + ")" : ""}`
      : (phys?.note || "");
    const tagsTitle = tagsTitleText ? ` title="${escapeHtml(tagsTitleText)}"` : "";
    const tagsHtml = tags.length > 0
      ? `<span class="profile-tags"${tagsTitle}>${tags.map(t => `<span class="profile-tag profile-tag-${t.kind}">${escapeHtml(t.label)}</span>`).join("")}</span>`
      : "";
    // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
    row.innerHTML = `<span class="roster-row-name">${renderPlayerAvatar(p)}${playerLink(p.id, p.name, false)}${tagsHtml}</span>`;

    const editBtn = document.createElement("button");
    editBtn.className = "icon-btn roster-edit-btn";
    editBtn.textContent = editingPhysicalProfileId === p.id ? "Close" : "Edit Tags";
    editBtn.addEventListener("click", () => {
      editingPhysicalProfileId = editingPhysicalProfileId === p.id ? null : p.id;
      renderPlayers();
    });
    row.appendChild(editBtn);

    const delBtn = document.createElement("button");
    delBtn.className = "icon-btn roster-remove-btn";
    delBtn.textContent = "Remove";
    delBtn.addEventListener("click", () => {
      if (!confirm(`Remove ${p.name} from the roster? Their recorded stats stay in past games.`)) return;
      state.players = state.players.filter(pl => pl.id !== p.id);
      saveState();
      renderPlayers();
    });
    row.appendChild(delBtn);
    list.appendChild(row);

    if (editingPhysicalProfileId === p.id) {
      list.appendChild(renderPhysicalProfileEditor(p, phys));
    }
  });
}

function renderPhysicalProfileEditor(p, phys) {
  const wrap = document.createElement("div");
  wrap.className = "physical-profile-editor";
  const heightFt = phys ? Math.floor(phys.heightIn / 12) : 5;
  const heightIn = phys ? phys.heightIn % 12 : 10;
  const build = phys?.build ?? 3;
  const effort = phys?.effort ?? 2;
  const roles = phys?.roles ?? [];
  const note = phys?.note ?? "";
  const hasOverride = !!state.playerPhysicalOverrides[p.id];

  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `
    <div class="physical-profile-editor-row">
      <label>Height
        <span class="physical-profile-height-inputs">
          <input type="number" min="3" max="8" class="physHeightFt" value="${heightFt}"> ft
          <input type="number" min="0" max="11" class="physHeightIn" value="${heightIn}"> in
        </span>
      </label>
      <label>Build
        <select class="physBuild">
          ${Object.entries(BUILD_LABELS).map(([v, label]) => `<option value="${v}" ${Number(v) === build ? "selected" : ""}>${escapeHtml(label)}</option>`).join("")}
        </select>
      </label>
      <label>Effort
        <select class="physEffort">
          ${Object.entries(EFFORT_LABELS).map(([v, label]) => `<option value="${v}" ${Number(v) === effort ? "selected" : ""}>${escapeHtml(label)}</option>`).join("")}
        </select>
      </label>
      <label class="physical-profile-note-label">Note
        <input type="text" class="physNote" value="${escapeHtml(note)}" placeholder="e.g. Lockdown defender on top opponent">
      </label>
    </div>
    <div class="physical-profile-editor-row physical-profile-roles">
      ${Object.entries(PHYSICAL_ROLE_LABELS).map(([key, label]) => `
        <label class="physical-profile-role-check">
          <input type="checkbox" class="physRole" value="${key}" ${roles.includes(key) ? "checked" : ""}>
          ${escapeHtml(label)}
        </label>
      `).join("")}
    </div>
    <div class="physical-profile-editor-actions">
      <button type="button" class="secondary-btn physSaveBtn">Save</button>
      <button type="button" class="icon-btn physCancelBtn">Cancel</button>
      ${hasOverride ? '<button type="button" class="icon-btn physResetBtn">Reset to Default</button>' : ""}
    </div>
  `;

  wrap.querySelector(".physSaveBtn").addEventListener("click", () => {
    const ft = parseInt(wrap.querySelector(".physHeightFt").value, 10) || 0;
    const inches = parseInt(wrap.querySelector(".physHeightIn").value, 10) || 0;
    const buildVal = parseInt(wrap.querySelector(".physBuild").value, 10);
    const effortVal = parseInt(wrap.querySelector(".physEffort").value, 10);
    const selectedRoles = Array.from(wrap.querySelectorAll(".physRole:checked")).map(cb => cb.value);
    const noteVal = wrap.querySelector(".physNote").value.trim();
    state.playerPhysicalOverrides[p.id] = { heightIn: ft * 12 + inches, build: buildVal, effort: effortVal, roles: selectedRoles, note: noteVal };
    saveState();
    editingPhysicalProfileId = null;
    renderPlayers();
  });
  wrap.querySelector(".physCancelBtn").addEventListener("click", () => {
    editingPhysicalProfileId = null;
    renderPlayers();
  });
  const resetBtn = wrap.querySelector(".physResetBtn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      delete state.playerPhysicalOverrides[p.id];
      saveState();
      editingPhysicalProfileId = null;
      renderPlayers();
    });
  }
  return wrap;
}

function renderRsvpRecentList() {
  renderBalanceRsvpDateSelect();
  const wrap = document.getElementById("rsvpRecentList");
  if (!wrap) return;
  if (state.rsvps.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No RSVPs saved yet.</p>';
    return;
  }
  const sorted = [...state.rsvps].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  wrap.innerHTML = sorted.map(r => {
    const names = r.playerIds.map(id => state.players.find(p => p.id === id)?.name).filter(Boolean);
    const hasGame = state.games.some(g => g.date === r.date);
    let statusHtml;
    if (!hasGame) {
      statusHtml = ' <span class="badge">Pending: no game logged yet</span>';
    } else {
      const missed = r.playerIds.filter(id => !playerAttendedDate(id, r.date));
      statusHtml = missed.length === 0
        ? ' <span class="badge badge-highlight">Everyone showed</span>'
        : ` <span class="badge badge-lowlight">${missed.length} missed: ${escapeHtml(missed.map(id => state.players.find(p => p.id === id)?.name || "?").join(", "))}</span>`;
    }
    return `<div class="roster-row">
      <span>${escapeHtml(formatDateDisplay(r.date))}: ${escapeHtml(names.join(", ") || "nobody")}${statusHtml}</span>
      <button type="button" class="icon-btn" data-delete-rsvp="${escapeHtml(r.id)}">Delete</button>
    </div>`;
  }).join("");
  wrap.querySelectorAll("[data-delete-rsvp]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.rsvps = state.rsvps.filter(r => r.id !== btn.dataset.deleteRsvp);
      saveState();
      renderRsvpRecentList();
    });
  });
}

let gamesFilterText = "";

function gameMatchesFilter(game, filterText) {
  if (!filterText) return true;
  const playerNames = [...game.teamA, ...game.teamB]
    .map(id => state.players.find(p => p.id === id))
    .filter(Boolean)
    .map(p => p.name.toLowerCase());
  const haystack = [game.date || "", formatDateDisplay(game.date).toLowerCase(), (game.notes || "").toLowerCase(), ...playerNames].join(" ");
  return haystack.includes(filterText);
}

let gamesFilterPlayerIds = new Set();

let gamesFilterTeamMode = "either";

let gamesFilterDateFrom = "";

let gamesFilterDateTo = "";

let gamesFilterStat = { playerId: "", field: "pts", op: "gte", value: "" };

function getGameStatValue(game, playerId, field) {
  const s = getOrCreatePlayerStats(game, playerId);
  if (["pts", "oreb", "dreb", "ast", "stl", "blk", "tov", "pf"].includes(field)) return s[field];
  const sh = shootingStats(game, playerId);
  if (field === "offRtg") return offensiveRating(s, sh);
  if (field === "twoWay") {
    const def = gameDefenseStats(game, playerId);
    return twoWayScore(s, sh, def);
  }
  return null;
}

function gameMatchesAdvancedFilters(game) {
  const rosterIds = [...game.teamA, ...game.teamB];

  if (gamesFilterPlayerIds.size > 0) {
    const selected = [...gamesFilterPlayerIds];
    if (!selected.every(id => rosterIds.includes(id))) return false;
    if (gamesFilterTeamMode === "together") {
      const allOnA = selected.every(id => game.teamA.includes(id));
      const allOnB = selected.every(id => game.teamB.includes(id));
      if (!allOnA && !allOnB) return false;
    } else if (gamesFilterTeamMode === "against") {
      const anyOnA = selected.some(id => game.teamA.includes(id));
      const anyOnB = selected.some(id => game.teamB.includes(id));
      if (!anyOnA || !anyOnB) return false;
    }
  }

  if (gamesFilterDateFrom && (game.date || "") < gamesFilterDateFrom) return false;
  if (gamesFilterDateTo && (game.date || "") > gamesFilterDateTo) return false;

  if (gamesFilterStat.playerId && gamesFilterStat.value !== "") {
    if (!rosterIds.includes(gamesFilterStat.playerId)) return false;
    const val = getGameStatValue(game, gamesFilterStat.playerId, gamesFilterStat.field);
    const threshold = parseFloat(gamesFilterStat.value);
    if (val === null || Number.isNaN(threshold)) return false;
    if (gamesFilterStat.op === "gte" && !(val >= threshold)) return false;
    if (gamesFilterStat.op === "lte" && !(val <= threshold)) return false;
    if (gamesFilterStat.op === "eq" && !(Math.abs(val - threshold) < 0.05)) return false;
  }

  return true;
}

function shareOrCopy({ title, text, url }, btn) {
  const flash = (label) => {
    const original = btn.textContent;
    btn.textContent = label;
    btn.disabled = true;
    setTimeout(() => { btn.textContent = original; btn.disabled = false; }, 1500);
  };
  const fullText = `${text}\n${url}`;
  const copyFallback = () => {
    const onFail = () => {
      const textarea = document.createElement("textarea");
      textarea.value = fullText;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        flash("Copied!");
      } catch (e) {
        flash("Copy failed");
      }
      document.body.removeChild(textarea);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(fullText).then(() => flash("Copied!"), onFail);
    } else {
      onFail();
    }
  };
  if (navigator.share) {
    // A user-cancelled share sheet rejects with an AbortError — that's not a failure needing a
    // clipboard fallback, just someone changing their mind, so it's the one rejection this
    // swallows silently instead of falling through to copyFallback().
    navigator.share({ title, text, url }).catch(err => { if (err?.name !== "AbortError") copyFallback(); });
  } else {
    copyFallback();
  }
}

function buildGameShareText(game) {
  const scoreA = teamScore(game, game.teamA);
  const scoreB = teamScore(game, game.teamB);
  const teamANames = game.teamA.map(id => state.players.find(p => p.id === id)?.name).filter(Boolean).join(", ") || "Team A";
  const teamBNames = game.teamB.map(id => state.players.find(p => p.id === id)?.name).filter(Boolean).join(", ") || "Team B";
  return `${formatDateDisplay(game.date)}: ${teamANames} ${scoreA} - ${scoreB} ${teamBNames}`;
}

function copyGameShareLink(game, btn) {
  shareOrCopy({
    title: "Poolean",
    text: buildGameShareText(game),
    url: `${SITE}#game=${encodeURIComponent(game.id)}`
  }, btn);
}

function renderGames() {
  renderNeedsReviewSummary();
  renderRealSiteCheck();
  renderBackupReminder();
  renderShotLocationGapSummary();
  // A game being created/deleted can resolve (or un-resolve) a pending RSVP entry for that same
  // date, so the recent-RSVP list's Pending/Everyone showed/missed status needs to stay in sync
  // with whatever renderGames() itself is reacting to.
  renderRsvpRecentList();
  renderStandingsSidebar("gamesSidebarStandings");
  renderGamesSidebarRecent();
  const list = document.getElementById("gamesList");
  list.innerHTML = "";
  if (state.games.length === 0) {
    list.innerHTML = '<p class="empty-state">No games yet. Create one above.</p>';
    return;
  }
  const filtered = [...state.games]
    .sort((x, y) => (x.date || "").localeCompare(y.date || ""))
    .filter(game => gameMatchesFilter(game, gamesFilterText) && gameMatchesAdvancedFilters(game));
  if (filtered.length === 0) {
    list.innerHTML = '<p class="empty-state">No games match that filter.</p>';
    return;
  }
  filtered.forEach((game, i) => {
    const liveOnly = isLiveScoreOnly(game);
    const scoreA = liveOnly ? liveScoreOf(game, game.teamA) : teamScore(game, game.teamA);
    const scoreB = liveOnly ? liveScoreOf(game, game.teamB) : teamScore(game, game.teamB);
    const card = document.createElement("div");
    card.className = "game-card";
    card.dataset.gameId = game.id;
    // A quick staggered entrance instead of the whole list just appearing at once -- capped so a
    // long filtered list doesn't leave the last cards visibly waiting their turn.
    card.style.animationDelay = `${Math.min(i, 10) * 30}ms`;
    const hasKnownVideo = !!(game.videoUrl || game.masterVideoId);
    const videoBadge = hasKnownVideo ? ` <span class="badge badge-video">${icon("video")} Video</span>` : '<span class="video-badge-slot"></span>';
    const needsReview = game.scoringEvents.length === 0;
    // "Needs Review" only means anything once there's actually a video to review — a game with
    // no video at all just hasn't reached that point yet, not fallen behind. Local-video-only
    // games don't know their video status synchronously, so they get a slot too (resolved
    // alongside the video badge itself in markGamesWithLocalVideo).
    const reviewBadge = hasKnownVideo && needsReview
      ? ` <span class="badge badge-review">${icon("pencil")} Needs Review</span>`
      : (needsReview ? '<span class="review-badge-slot"></span>' : '');
    const imbalancedBadge = isBalancedGame(game)
      ? ""
      : ` <span class="badge badge-imbalanced" title="Team A has ${game.teamA.length}, Team B has ${game.teamB.length}. Excluded from Stats page rates and every other computed comparison unless the Include Imbalanced Games toggle on the Leaderboard is on.">${icon("scale")} ${game.teamA.length}v${game.teamB.length}</span>`;
    const pastSeasonBadge = isCurrentSeasonGame(game)
      ? ""
      : ` <span class="badge badge-past-season" title="From a season closed out before this one. Excluded from Stats page rates and every other computed comparison unless the Include Past Seasons toggle on the Leaderboard is on. See Closed Seasons in This App on each player's page for that season's final numbers.">${icon("calendar")} Past Season</span>`;
    const liveBadge = game.liveInProgress
      ? ` <span class="badge badge-review" title="Being scored live right now.">${icon("megaphone")} Live now</span>`
      : liveOnly ? ` <span class="badge badge-review" title="Only who scored was tracked live. Log it from film in Stat Entry for it to count toward stats.">${icon("megaphone")} Live score only</span>` : "";
    const stoppedEarlyBadge = game.stoppedEarly
      ? ` <span class="badge badge-lowlight" title="This game ended early. Not comparable to a complete game: excluded from Best/Worst Games, Power Ranking vs. Performance, Shot Attempt Differential, Pace/PPP, and Win Shares. Season-total rates still include it.">${icon("stop")} Stopped Early</span>`
      : "";
    // Best/worst-of-the-game badge — same Two-Way score Best & Worst Individual Games ranks by
    // (Off Rating + Def Rating for that one game, not a per-game rate or season number), just
    // scoped to this specific game's own roster instead of pooled across the whole season. Only
    // meaningful once there's real data to rank and at least two players to compare, so an
    // unreviewed game or a lone-player roster gets neither badge rather than a trivial or
    // misleading one.
    const rosterIds = [...game.teamA, ...game.teamB];
    let starBadge = "", coldBadge = "";
    if (game.scoringEvents.length > 0 && rosterIds.length >= 2) {
      const performances = rosterIds.map(pid => {
        const player = state.players.find(p => p.id === pid);
        if (!player) return null;
        const s = getOrCreatePlayerStats(game, pid);
        const sh = shootingStats(game, pid);
        const def = gameDefenseStats(game, pid);
        return { player, twoWay: twoWayScore(s, sh, def) };
      }).filter(Boolean);
      if (performances.length >= 2) {
        const best = performances.reduce((a, b) => b.twoWay > a.twoWay ? b : a);
        const worst = performances.reduce((a, b) => b.twoWay < a.twoWay ? b : a);
        starBadge = ` <span class="badge badge-highlight" title="Best individual performance this game by Two-Way score.">${icon('flame')} ${playerLink(best.player.id, best.player.name)} ${best.twoWay >= 0 ? "+" : ""}${best.twoWay.toFixed(1)}</span>`;
        if (worst.player.id !== best.player.id) {
          coldBadge = ` <span class="badge" title="Lowest Two-Way score of the game. Every game has one, and it is usually a close call.">${playerLink(worst.player.id, worst.player.name)} ${worst.twoWay >= 0 ? "+" : ""}${worst.twoWay.toFixed(1)}</span>`;
        }
      }
    }
    const teamANames = game.teamA.map(id => state.players.find(p => p.id === id)?.name).filter(Boolean).join(", ") || "Team A";
    const teamBNames = game.teamB.map(id => state.players.find(p => p.id === id)?.name).filter(Boolean).join(", ") || "Team B";
    // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
    card.innerHTML = `
      <div>
        <div class="matchup-line">${escapeHtml(teamANames)} ${scoreA} - ${scoreB} ${escapeHtml(teamBNames)}</div>
        <div class="date-line">${escapeHtml(formatDateDisplay(game.date))} · ${game.teamA.length + game.teamB.length} players${game.notes ? " · " + escapeHtml(game.notes) : ""}${videoBadge}${reviewBadge}${liveBadge}${imbalancedBadge}${pastSeasonBadge}${stoppedEarlyBadge}${starBadge}${coldBadge}</div>
      </div>
    `;
    const shareBtn = document.createElement("button");
    shareBtn.className = "icon-btn game-share-btn";
    shareBtn.textContent = "Share";
    shareBtn.title = "Copy a link straight to this game";
    shareBtn.addEventListener("click", ev => {
      ev.stopPropagation();
      copyGameShareLink(game, shareBtn);
    });
    card.appendChild(shareBtn);

    const delBtn = document.createElement("button");
    delBtn.className = "icon-btn game-delete-btn";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", ev => {
      ev.stopPropagation();
      if (!confirm("Delete this game and all its stats?")) return;
      state.games = state.games.filter(g => g.id !== game.id);
      saveState();
      renderGames();
    });
    card.appendChild(delBtn);
    card.addEventListener("click", () => openGame(game.id));
    list.appendChild(card);
  });

  markGamesWithLocalVideo();
  renderGamesSectionTeasers();
}

async function markGamesWithLocalVideo() {
  const ids = await getAllStoredVideoIds();
  ids.forEach(gameId => {
    const card = document.querySelector(`.game-card[data-game-id="${gameId}"]`);
    if (!card) return;
    const videoSlot = card.querySelector(".video-badge-slot");
    // security-ok: interpolations are a count and an icon from the app's own icon table
    if (videoSlot) videoSlot.outerHTML = ` <span class="badge badge-video">${icon("video")} Video</span>`;
    const reviewSlot = card.querySelector(".review-badge-slot");
    // security-ok: interpolations are a count and an icon from the app's own icon table
    if (reviewSlot) reviewSlot.outerHTML = ` <span class="badge badge-review">${icon("pencil")} Needs Review</span>`;
  });
}

async function renderNeedsReviewSummary() {
  const el = document.getElementById("needsReviewSummary");
  if (!el) return;
  const localVideoIds = new Set(await getAllStoredVideoIds());
  const count = state.games.filter(g => g.scoringEvents.length === 0 && (g.videoUrl || g.masterVideoId || localVideoIds.has(g.id))).length;
  el.textContent = count > 0
    ? `${icon("clipboard")} ${count} game${count === 1 ? "" : "s"} with video still need${count === 1 ? "s" : ""} review.`
    : "";
}

function renderShotLocationGapSummary() {
  const el = document.getElementById("shotLocationGapSummary");
  if (!el) return;
  const gamesWithGaps = state.games.filter(g =>
    g.scoringEvents.length > 0 &&
    g.scoringEvents.some(ev => (ev.points === 2 || ev.points === 3) && !ev.shotLocation)
  ).length;
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  el.innerHTML = gamesWithGaps > 0
    ? `${icon("pin")} ${gamesWithGaps} reviewed game${gamesWithGaps === 1 ? "" : "s"} still missing shot locations on some makes/misses. <button type="button" class="icon-btn" id="jumpToBackfillBtn" style="padding:2px 8px">Fill them in</button>`
    : "";
  document.getElementById("jumpToBackfillBtn")?.addEventListener("click", () => {
    showTab("export");
    document.getElementById("backfillShotLocations")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

const PLAYER_REPUTATION_DATA = [
  { slug: "phillip", avgPercentile: 100, parties: 4 },
  { slug: "logan-hoskins", avgPercentile: 88.9, parties: 1 },
  { slug: "ben", avgPercentile: 73.3, parties: 15 },
  { slug: "reilly", avgPercentile: 73, parties: 7 },
  { slug: "evan", avgPercentile: 65.1, parties: 4 },
  { slug: "adam", avgPercentile: 63.2, parties: 15 },
  { slug: "sean", avgPercentile: 63, parties: 3 },
  { slug: "jason", avgPercentile: 52.9, parties: 3 },
  { slug: "zach", avgPercentile: 42.1, parties: 15 },
  { slug: "alex", avgPercentile: 35.6, parties: 9 },
  { slug: "will", avgPercentile: 35.5, parties: 6 },
  { slug: "g-ian", avgPercentile: 20.8, parties: 3 },
  { slug: "logan-watson", avgPercentile: 16.2, parties: 3 },
  { slug: "viraj", avgPercentile: 15.3, parties: 3 },
  { slug: "g-lukas", avgPercentile: 8.3, parties: 3 },
  { slug: "ryder", avgPercentile: 0, parties: 2 },
  { slug: "kayla", avgPercentile: 0, parties: 2 },
  { slug: "g-michael-t", avgPercentile: 0, parties: 1 },
  { slug: "g-danny", avgPercentile: 0, parties: 1 }
  // "michael" and "g-michael-k" have no parties logged in the source sheet at all, so they get
  // no reputation fallback either — same neutral 0.0 default as anyone with truly no signal.
];

const PLAYER_REPUTATION_BY_ID = {};

PLAYER_REPUTATION_DATA.forEach(r => { PLAYER_REPUTATION_BY_ID[r.slug] = r; });

const PLAYER_PHYSICAL_DATA = {
  ben: { heightIn: 72, build: 3, effort: 4, roles: ["defender", "playmaker"], note: "" },
  adam: { heightIn: 64, build: 5, effort: 4, roles: ["scorer", "defender"], note: "" },
  zach: { heightIn: 67, build: 1, effort: 4, roles: ["scorer"], note: "" },
  alex: { heightIn: 72, build: 3, effort: 4, roles: ["scorer"], note: "" },
  evan: { heightIn: 69, build: 4, effort: 3, roles: ["scorer"], note: "" },
  "g-ian": { heightIn: 70, build: 4, effort: 3, roles: ["physical"], note: "" },
  "g-michael-t": { heightIn: 70, build: 2, effort: 2, roles: ["scorer"], note: "" },
  "g-lukas": { heightIn: 67, build: 3, effort: 3, roles: ["physical", "defender"], note: "" },
  reilly: { heightIn: 71, build: 3, effort: 2, roles: ["scorer"], note: "" },
  viraj: { heightIn: 69, build: 2, effort: 2, roles: ["role-player"], note: "" },
  sean: { heightIn: 72, build: 4, effort: 3, roles: ["defender", "scorer"], note: "" },
  will: { heightIn: 68, build: 4, effort: 3, roles: ["physical"], note: "" },
  phillip: { heightIn: 73, build: 4, effort: 4, roles: ["scorer", "defender"], note: "" },
  jason: { heightIn: 70, build: 2, effort: 3, roles: ["defender"], note: "" },
  "logan-hoskins": { heightIn: 72, build: 4, effort: 1, roles: ["defender", "scorer"], note: "" },
  "logan-watson": { heightIn: 69, build: 3, effort: 3, roles: ["role-player"], note: "" },
  kayla: { heightIn: 67, build: 3, effort: 2, roles: ["role-player"], note: "" },
  ryder: { heightIn: 70, build: 2, effort: 3, roles: ["playmaker"], note: "" },
  "g-danny": { heightIn: 70, build: 5, effort: 2, roles: ["physical"], note: "" },
  "g-michael-k": { heightIn: 70, build: 2, effort: 2, roles: ["scorer"], note: "" }
};

const PHYSICAL_ROLE_LABELS = { scorer: "Scorer", defender: "Defender", physical: "Physical", playmaker: "Playmaker", "role-player": "Role Player" };

const BUILD_LABELS = { 1: "Very Skinny", 2: "Skinny", 3: "Average", 4: "Strong", 5: "Very Strong" };

const EFFORT_LABELS = { 1: "Low", 2: "Medium", 3: "High", 4: "Very High" };

function getPlayerPhysicalData(id) {
  return state.playerPhysicalOverrides?.[id] || PLAYER_PHYSICAL_DATA[id];
}

const CLEAN_SWEEP_BONUS = 1.5;

function estimatedQualityFromReputation(avgPercentile, parties) {
  const base = (avgPercentile - 50) / 8;
  return avgPercentile === 100 && parties >= 2 ? base + CLEAN_SWEEP_BONUS : base;
}

const UNKNOWN_PLAYER_PCT = 10;

function computePooleanReputation(playerId) {
  const card = typeof POOLEAN_SEASON_CARDS !== "undefined" ? POOLEAN_SEASON_CARDS[playerId] : null;
  if (card) return { avgPercentile: card.powerPct, parties: card.parties };
  const rep = PLAYER_REPUTATION_BY_ID[playerId];
  return rep ? { avgPercentile: rep.avgPercentile, parties: rep.parties } : null;
}

function computeBalanceQualityMap() {
  const board = computeLeaderboard();
  const map = {};
  board.forEach(r => {
    if (r.gp > 0) {
      map[r.player.id] = { quality: r.twoWayPer25, source: "stats" };
    } else {
      const rep = computePooleanReputation(r.player.id);
      map[r.player.id] = rep
        ? { quality: estimatedQualityFromReputation(rep.avgPercentile, rep.parties), source: "reputation", avgPercentile: rep.avgPercentile, parties: rep.parties }
        : { quality: estimatedQualityFromReputation(UNKNOWN_PLAYER_PCT, 0), source: "none" };
    }
  });
  return map;
}

function renderBalanceRsvpDateSelect() {
  const sel = document.getElementById("balanceRsvpDateSelect");
  const btn = document.getElementById("loadRsvpToBalanceBtn");
  if (!sel || !btn) return;
  const sorted = [...state.rsvps].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  if (sorted.length === 0) {
    sel.innerHTML = '<option value="">No RSVPs saved yet</option>';
    sel.disabled = true;
    btn.disabled = true;
    return;
  }
  sel.disabled = false;
  btn.disabled = false;
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  sel.innerHTML = sorted.map(r => `<option value="${escapeHtml(r.id)}">${escapeHtml(formatDateDisplay(r.date))} (${r.playerIds.length})</option>`).join("");
}

function computeChemistryLiftMap(attendeeIds) {
  const map = {};
  attendeeIds.forEach(playerId => {
    computeTeammateSynergy(playerId).forEach(r => {
      if (!attendeeIds.includes(r.teammate.id)) return;
      if (r.with.gp === 0 || r.without.gp === 0) return;
      const lift = r.with.twoWayPer25 - r.without.twoWayPer25;
      const confidence = Math.min(1, r.with.gp / 3);
      map[`${playerId}|${r.teammate.id}`] = { value: lift * confidence, gp: r.with.gp };
    });
  });
  return map;
}

function computeTeamWinRateMap(attendeeIds) {
  const map = {};
  const qualifyingGames = state.games.filter(isQualifyingGame);
  const hasRealTogether = typeof POOLEAN_TOGETHER !== "undefined";
  for (let i = 0; i < attendeeIds.length; i++) {
    for (let j = i + 1; j < attendeeIds.length; j++) {
      const [a, b] = [attendeeIds[i], attendeeIds[j]];
      let gp, winPct;
      const real = hasRealTogether ? POOLEAN_TOGETHER[[a, b].sort().join("|")] : null;
      if (real) {
        gp = real.gp;
        winPct = (real.w / real.gp) * 100;
      } else {
        let wins = 0, losses = 0, ties = 0;
        qualifyingGames.forEach(g => {
          const together = (g.teamA.includes(a) && g.teamA.includes(b)) || (g.teamB.includes(a) && g.teamB.includes(b));
          if (!together) return;
          const result = playerGameResult(g, a); // same team, so same result for b
          if (result === "W") wins++;
          else if (result === "L") losses++;
          else if (result === "T") ties++;
        });
        gp = wins + losses + ties;
        if (gp === 0) continue;
        winPct = ((wins + ties * 0.5) / gp) * 100;
      }
      const confidence = Math.min(1, gp / 3);
      map[`${a}|${b}`] = { value: ((winPct - 50) / 8) * confidence, gp, real: !!real };
    }
  }
  return map;
}

const REAL_AGAINST_WARNING_MIN_GP = 4;

const REAL_AGAINST_WARNING_THRESHOLD = 0.75;

function computeCrossTeamRivalryWarnings(teams) {
  if (typeof POOLEAN_AGAINST === "undefined") return [];
  const warnings = [];
  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) {
      teams[i].forEach(a => {
        teams[j].forEach(b => {
          const v = POOLEAN_AGAINST[`${a}|${b}`];
          if (!v || v.gp < REAL_AGAINST_WARNING_MIN_GP) return;
          if (v.w / v.gp >= REAL_AGAINST_WARNING_THRESHOLD) warnings.push({ dominant: a, dominated: b, w: v.w, l: v.l });
        });
      });
    }
  }
  return warnings;
}

const REAL_MATCHUP_MIN_GAMES = 15;


const REAL_MATCHUP_FACTOR_LABELS = ["Power rankings", "Extra player", "History together and against"];

function realSeasonsInOrder() {
  if (typeof POOLEAN_SEASONS === "undefined" || typeof POOLEAN_SEASON_LIST === "undefined") return [];
  return POOLEAN_SEASON_LIST.map(y => POOLEAN_SEASONS[String(y)]).filter(Boolean);
}

const sigmoid = z => 1 / (1 + Math.exp(-z));

const byPlayOrder = (x, y) => x.date.localeCompare(y.date) || (x.created && y.created ? x.created.localeCompare(y.created) : 0) || x.n - y.n;

const shrunkEdge = rec => rec ? (rec.w + 2.5) / (rec.gp + 5) - 0.5 : 0;

// The matchup model lives in matchup.ts (the version the site's odds, balancer and live screens use); the classic panels ask it too, so the
// two can never disagree. Replaced the copy that used to live here on 2026-11-28, when the model changed (team strength as a sum of
// rankings, newcomers rated from their results).
function getRealMatchupModel() {
  return modernMatchupModel();
}

function predictRealMatchup(teamA, teamB) {
  return modernPredictMatchup(teamA, teamB);
}

function realMatchupPlayerPool() {
  const ids = new Set(state.players.map(p => p.id));
  // Old-site names only count for people who actually appear there; the name list keeps stray aliases like a bare "Michael".
  if (typeof POOLEAN_SEASONS !== "undefined") realPlayerIds().forEach(id => ids.add(id));
  return [...ids].map(id => ({ id, name: poolNameOf(id) })).sort((a, b) => a.name.localeCompare(b.name));
}

function computeRealMatchupTrackRecord() {
  return modernMatchupTrackRecord();
}

function predictTeamWinChances(teams) {
  if (teams.length < 2 || !getRealMatchupModel()) return null;
  const vs = teams.map(() => []);
  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) {
      const p = predictRealMatchup(teams[i], teams[j]).pA;
      vs[i].push(p);
      vs[j].push(1 - p);
    }
  }
  return vs.map(v => v.reduce((a, b) => a + b, 0) / v.length);
}

function computeCrossTeamMatchups(teamA, teamB) {
  const { cellFor } = computeMatchupGrid();
  const rows = [];
  const addPairs = (scorers, defenders) => {
    scorers.forEach(scorerId => {
      defenders.forEach(defenderId => {
        const cell = cellFor(scorerId, defenderId);
        if (cell) rows.push({ scorerId, defenderId, fgm: cell.fgm, fga: cell.fga });
      });
    });
  };
  addPairs(teamA, teamB);
  addPairs(teamB, teamA);
  return rows.sort((a, b) => b.fga - a.fga);
}

function liveScoreOf(game, team) {
  return (game.liveScores || []).filter(s => team.includes(s.pid)).reduce((sum, s) => sum + s.points, 0);
}

function isLiveScoreOnly(game) {
  return game.scoringEvents.length === 0 && (game.liveScores || []).length > 0;
}

const LIVE_HANDOFF_PREFIX = "POOLEAN1:";

function buildLiveHandoffCode(game, target) {
  const roster = [...game.teamA, ...game.teamB];
  const shots = (game.liveScores || []).map(s => [roster.indexOf(s.pid), s.points]);
  const payload = { d: game.date, a: game.teamA, b: game.teamB, t: target || 21, s: shots };
  return LIVE_HANDOFF_PREFIX + btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
}

function localGameResult(game) {
  if (game.liveInProgress) return null;
  if (game.scoringEvents.length > 0) {
    const a = teamScore(game, game.teamA), b = teamScore(game, game.teamB);
    return a > b ? "A" : b > a ? "B" : null;
  }
  return (game.liveScores || []).length ? game.winner : null;
}

function computeRealSiteCheck() {
  if (typeof POOLEAN_SEASONS === "undefined") return null;
  const realGames = realSeasonsInOrder().flatMap(season => season.games);
  const realDates = new Set(realGames.map(g => g.date));
  const rosterKey = ids => [...ids].sort().join("|");
  const out = { agree: [], disagree: [], unmatched: [], noRealNight: 0 };

  const buckets = new Map(); // `${date}::${pairKey}` -> { date, xKey, yKey, games: [local games] }
  state.games.forEach(game => {
    const result = localGameResult(game);
    if (!result) return;
    if (!realDates.has(game.date)) { out.noRealNight++; return; }
    const [xKey, yKey] = [rosterKey(game.teamA), rosterKey(game.teamB)].sort();
    const bucketKey = `${game.date}::${xKey}__${yKey}`;
    if (!buckets.has(bucketKey)) buckets.set(bucketKey, { date: game.date, xKey, yKey, games: [] });
    buckets.get(bucketKey).games.push(game);
  });

  buckets.forEach(bucket => {
    const winnerKey = (teamA, teamB, winnerIsA) => rosterKey(winnerIsA ? teamA : teamB);
    let localX = 0, localY = 0;
    bucket.games.forEach(game => {
      const wKey = winnerKey(game.teamA, game.teamB, localGameResult(game) === "A");
      if (wKey === bucket.xKey) localX++; else localY++;
    });
    const realMatches = realGames.filter(g => g.date === bucket.date &&
      [rosterKey(g.a), rosterKey(g.b)].sort().join("__") === `${bucket.xKey}__${bucket.yKey}`);
    if (realMatches.length === 0) {
      bucket.games.forEach(game => out.unmatched.push({ game }));
      return;
    }
    let realX = 0, realY = 0;
    realMatches.forEach(g => {
      const wKey = winnerKey(g.a, g.b, g.w === "A");
      if (wKey === bucket.xKey) realX++; else realY++;
    });
    // Feasible as long as neither side's logged win count exceeds what the real site has any
    // record of at all -- true regardless of which specific local game maps to which real one.
    if (localX <= realX && localY <= realY) {
      bucket.games.forEach(game => out.agree.push({ game }));
    } else {
      out.disagree.push({ bucket, localX, localY, realX, realY });
    }
  });
  return out;
}

function renderRealSiteCheck() {
  const wrap = document.getElementById("realSiteCheck");
  const summary = document.getElementById("realSiteMismatchSummary");
  const check = computeRealSiteCheck();
  const problems = check ? check.disagree.length + check.unmatched.length : 0;
  if (summary) {
    // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
    summary.innerHTML = problems
      ? `${icon("warning")} ${problems} thing${problems === 1 ? "" : "s"} here ${problems === 1 ? "doesn't" : "don't"} match the real site. <button type="button" class="secondary-btn" id="jumpToRealSiteCheckBtn">Review</button>`
      : "";
    document.getElementById("jumpToRealSiteCheckBtn")?.addEventListener("click", () => {
      showTab("export");
      document.getElementById("realSiteCheck")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  if (!wrap) return;
  if (!check) { wrap.innerHTML = '<p class="empty-state">No real-site data loaded yet.</p>'; return; }
  const names = ids => ids.map(id => escapeHtml(poolNameOf(id))).join(", ");
  const openButtons = games => games.map(game => `<button type="button" class="secondary-btn" data-open-game="${escapeHtml(game.id)}">Open</button>`).join(" ");
  const disagreeHtml = check.disagree.map(({ bucket, localX, localY, realX, realY }) => `<li>
      ${openButtons(bucket.games)}
      ${escapeHtml(formatDateDisplay(bucket.date))}: ${names(bucket.xKey.split("|"))} vs. ${names(bucket.yKey.split("|"))}
      <span class="hint" style="margin:0">here: won ${localX}, lost ${localY} (of ${bucket.games.length} logged); real site: won ${realX}, lost ${realY}</span>
    </li>`).join("");
  const unmatchedHtml = check.unmatched.map(({ game }) => `<li>
      ${openButtons([game])}
      ${escapeHtml(formatDateDisplay(game.date))}: ${names(game.teamA)} vs. ${names(game.teamB)}
      <span class="hint" style="margin:0">no real game that night with these teams</span>
    </li>`).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<p class="hint" style="margin:0 0 10px">${check.agree.length} match${check.agree.length === 1 ? "es" : ""} the real site.${check.noRealNight ? ` ${check.noRealNight} ${check.noRealNight === 1 ? "is" : "are"} from nights the real site has no games for yet.` : ""}</p>
    ${disagreeHtml ? `<h4 style="margin:10px 0 6px">Doesn't fit the real record</h4><ul class="real-check-list">${disagreeHtml}</ul>` : ""}
    ${unmatchedHtml ? `<h4 style="margin:10px 0 6px">No matching real game</h4><ul class="real-check-list">${unmatchedHtml}</ul>` : ""}
    ${!disagreeHtml && !unmatchedHtml ? '<p class="empty-state">Nothing to fix.</p>' : ""}`;
  wrap.querySelectorAll("[data-open-game]").forEach(btn => btn.addEventListener("click", () => openGame(btn.dataset.openGame)));
}

function teamScore(game, playerIds) {
  return playerIds.reduce((sum, pid) => {
    const s = game.stats.find(st => st.playerId === pid);
    return sum + (s ? s.pts : 0);
  }, 0);
}

function gameTotalPoints(game) {
  return teamScore(game, game.teamA) + teamScore(game, game.teamB);
}

// The denominator of every per-game rate: how much game this was, in trips (see per.ts).
function paceOf(game) {
  return gamePace(game, gameTotalPoints(game));
}

function playerGameResult(game, playerId) {
  const onA = game.teamA.includes(playerId);
  const onB = game.teamB.includes(playerId);
  if (!onA && !onB) return null;

  let outcome; // "A" | "B" | "T"
  if (game.scoringEvents.length > 0) {
    const scoreA = teamScore(game, game.teamA);
    const scoreB = teamScore(game, game.teamB);
    outcome = scoreA === scoreB ? "T" : (scoreA > scoreB ? "A" : "B");
  } else if (game.winner === "A" || game.winner === "B") {
    outcome = game.winner;
  } else {
    return null;
  }

  if (outcome === "T") return "T";
  const wonIt = (onA && outcome === "A") || (onB && outcome === "B");
  return wonIt ? "W" : "L";
}

function openGameAndSeek(gameId, videoTime) {
  window.dispatchEvent(new CustomEvent("legacy-open-game", { detail: { id: gameId, time: videoTime === undefined ? null : videoTime } }));
}

async function loadInlineVideo(game, videoEl, videoTime) {
  let url = null;
  if (game.masterVideoId) {
    if (!masterVideoBlobUrls[game.masterVideoId]) {
      const file = await getVideoFile(game.masterVideoId);
      if (file) masterVideoBlobUrls[game.masterVideoId] = URL.createObjectURL(file);
    }
    url = masterVideoBlobUrls[game.masterVideoId] || cloudVideoUrl(game);
  } else {
    if (!localVideoBlobUrls[game.id]) {
      const file = await getVideoFile(game.id);
      if (file) localVideoBlobUrls[game.id] = URL.createObjectURL(file);
    }
    url = localVideoBlobUrls[game.id] || cloudVideoUrl(game);
  }
  // A YouTube or Vimeo link cannot play in a bare video tag; those open from the game page instead.
  if (!url || /youtu\.?be|vimeo/i.test(url)) return false;
  if (videoEl.dataset.loadedUrl !== url) {
    videoEl.src = url;
    videoEl.dataset.loadedUrl = url;
  }
  const seekAndPlay = () => {
    if (videoTime !== null && videoTime !== undefined) videoEl.currentTime = videoTime;
    videoEl.play();
  };
  if (videoEl.readyState >= 1) seekAndPlay();
  else videoEl.addEventListener("loadedmetadata", seekAndPlay, { once: true });
  return true;
}

function ensureInlineVideoPlayer(wrap) {
  let player = wrap.querySelector(".inline-video-player");
  if (!player) {
    player = document.createElement("div");
    player.className = "inline-video-player";
    player.innerHTML = '<p class="hint inline-video-label" style="margin:0 0 4px"></p><video controls style="max-width:100%;display:block;margin-bottom:10px"></video>';
    player.querySelector("video").addEventListener("error", () => {
      player.querySelector(".inline-video-label").textContent = "This browser could not play the video. Try another browser or your phone.";
    });
    wrap.prepend(player); // top of the panel, not the bottom -- no scrolling past a long list to see it
  }
  return player;
}

async function playInlineVideoAt(wrap, gameId, videoTime) {
  const game = state.games.find(g => g.id === gameId);
  const player = ensureInlineVideoPlayer(wrap);
  const video = player.querySelector("video");
  const labelEl = player.querySelector(".inline-video-label");
  if (!game) {
    labelEl.textContent = "Game not found.";
    return;
  }
  labelEl.textContent = `Loading ${formatDateDisplay(game.date)}…`;
  const ok = await loadInlineVideo(game, video, videoTime);
  labelEl.textContent = ok
    ? `${formatDateDisplay(game.date)}${videoTime !== null && videoTime !== undefined ? " · " + formatVideoTime(videoTime) : ""}`
    : `No video available for ${formatDateDisplay(game.date)}.`;
  player.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function watchFilmLinksHtml(games) {
  if (!games || games.length === 0) return "";
  return `<div class="player-tip-watch">Watch film: ${games.map(g => {
    const label = g.videoTime !== null && g.videoTime !== undefined
      ? `${formatDateDisplay(g.date)} · ${formatVideoTime(g.videoTime)}`
      : formatDateDisplay(g.date);
    const timeAttr = g.videoTime !== null && g.videoTime !== undefined ? ` data-video-time="${g.videoTime}"` : "";
    return `<button type="button" class="icon-btn player-tip-game-btn" data-game-id="${escapeHtml(g.id)}"${timeAttr}>${escapeHtml(label)}</button>`;
  }).join(" ")}</div>`;
}

function wireWatchFilmButtons(root) {
  root.querySelectorAll(".player-tip-game-btn").forEach(btn => {
    const videoTime = btn.dataset.videoTime !== undefined ? parseFloat(btn.dataset.videoTime) : null;
    btn.addEventListener("click", () => playInlineVideoAt(root, btn.dataset.gameId, videoTime));
  });
}

const masterVideoBlobUrls = {};

function getOrCreatePlayerStats(game, playerId) {
  let s = game.stats.find(st => st.playerId === playerId);
  if (!s) {
    s = { playerId, pts: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 };
    game.stats.push(s);
  }
  return s;
}

function sameTeam(game, playerIdA, playerIdB) {
  return (game.teamA.includes(playerIdA) && game.teamA.includes(playerIdB)) ||
    (game.teamB.includes(playerIdA) && game.teamB.includes(playerIdB));
}

const SHOT_CHART_VIEWBOX_W = 100;

const SHOT_CHART_VIEWBOX_H = 200;

function shotChartVbX(storedX) { return (storedX / 100) * SHOT_CHART_VIEWBOX_W; }

function shotChartVbY(storedY) { return SHOT_CHART_VIEWBOX_H - (storedY / 100) * SHOT_CHART_VIEWBOX_H; }

function renderShotChartBaseSvg(extraAttrs = "") {
  const threePtVbY = shotChartVbY(60);
  const hoopVbY = shotChartVbY(7);
  return `
    <svg class="shot-chart" viewBox="0 0 ${SHOT_CHART_VIEWBOX_W} ${SHOT_CHART_VIEWBOX_H}" ${extraAttrs}>
      <rect x="1" y="1" width="${SHOT_CHART_VIEWBOX_W - 2}" height="${SHOT_CHART_VIEWBOX_H - 2}" rx="4" class="shot-chart-court" />
      <line x1="1" y1="${threePtVbY}" x2="${SHOT_CHART_VIEWBOX_W - 1}" y2="${threePtVbY}" class="shot-chart-3pt-line" />
      <text x="${SHOT_CHART_VIEWBOX_W - 3}" y="${threePtVbY - 3}" class="shot-chart-label" text-anchor="end">3PT</text>
      <circle cx="${SHOT_CHART_VIEWBOX_W / 2}" cy="${hoopVbY}" r="4" class="shot-chart-hoop" />
    </svg>
  `;
}

const HEATMAP_COLS = 5;

const HEATMAP_ROW_BOUNDARIES = [0, 15, 30, 45, 60, 80, 100];

function heatmapRowForY(y) {
  const rowCount = HEATMAP_ROW_BOUNDARIES.length - 1;
  for (let r = 0; r < rowCount; r++) {
    if (y < HEATMAP_ROW_BOUNDARIES[r + 1]) return r;
  }
  return rowCount - 1; // y === 100, the top boundary itself
}

function computeHeatmapCells(shots) {
  const cellW = 100 / HEATMAP_COLS;
  const rowCount = HEATMAP_ROW_BOUNDARIES.length - 1;
  const cells = [];
  for (let r = 0; r < rowCount; r++) {
    const y = HEATMAP_ROW_BOUNDARIES[r];
    const h = HEATMAP_ROW_BOUNDARIES[r + 1] - y;
    for (let c = 0; c < HEATMAP_COLS; c++) {
      cells.push({ x: c * cellW, y, w: cellW, h, attempts: 0, makes: 0 });
    }
  }
  shots.forEach(ev => {
    const col = Math.max(0, Math.min(HEATMAP_COLS - 1, Math.floor(ev.shotLocation.x / cellW)));
    const row = heatmapRowForY(Math.max(0, Math.min(100, ev.shotLocation.y)));
    const cell = cells[row * HEATMAP_COLS + col];
    cell.attempts++;
    if (ev.made !== false) cell.makes++;
  });
  return cells;
}

function heatmapCellColor(cell) {
  const fgFrac = cell.makes / cell.attempts;
  const hue = fgFrac * 120;
  const opacity = Math.min(0.85, 0.32 + cell.attempts * 0.1);
  return `color-mix(in oklab, color-mix(in oklab, var(--neg), var(--pos) ${hue / 120 * 100}%) ${opacity * 100}%, transparent)`;
}

function defensiveHeatmapCellColor(cell) {
  const fgFrac = cell.makes / cell.attempts;
  const hue = (1 - fgFrac) * 120;
  const opacity = Math.min(0.85, 0.32 + cell.attempts * 0.1);
  return `color-mix(in oklab, color-mix(in oklab, var(--neg), var(--pos) ${hue / 120 * 100}%) ${opacity * 100}%, transparent)`;
}

function renderHeatmapInto(containerId, allFieldGoals, colorFn = heatmapCellColor) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const withLocation = allFieldGoals.filter(ev => ev.shotLocation);
  const svg = renderHeatmapSvg(withLocation, colorFn);
  if (!svg) {
    container.innerHTML = '<p class="empty-state">No shots with a location marked yet.</p>';
    return;
  }
  const missing = allFieldGoals.length - withLocation.length;
  // security-ok: SVG whose interpolations are computed coordinates, numbers and prebuilt SVG pieces that escape their labels
  container.innerHTML = `
    <div class="shot-chart-wrap">${svg}</div>
    <p class="hint" style="margin:0">${withLocation.length} of ${allFieldGoals.length} field goal${allFieldGoals.length === 1 ? "" : "s"} plotted${missing > 0 ? ` (${missing} still missing a location)` : ""}.</p>
  `;
}

function renderPlayerHeatmap(playerId) {
  const shots = [];
  state.games.filter(isQualifyingGame).forEach(g => g.scoringEvents.forEach(ev => {
    if (ev.scorerId === playerId && (ev.points === 2 || ev.points === 3)) shots.push(ev);
  }));
  renderHeatmapInto("playerHeatmap", shots);
}

function renderPlayerDefensiveHeatmap(playerId) {
  const shots = [];
  state.games.filter(isQualifyingGame).forEach(g => g.scoringEvents.forEach(ev => {
    if ((ev.points === 2 || ev.points === 3) && (ev.defenderIds || []).includes(playerId)) shots.push(ev);
  }));
  renderHeatmapInto("playerDefensiveHeatmap", shots, defensiveHeatmapCellColor);
}

function renderPlayerShotChart(playerId) {
  const wrap = document.getElementById("playerShotChart");
  if (!wrap) return;
  const shots = [];
  state.games.forEach(g => g.scoringEvents.forEach(ev => {
    if (ev.scorerId === playerId && (ev.points === 2 || ev.points === 3) && ev.shotLocation) shots.push(ev);
  }));
  if (shots.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No shots with a marked location yet.</p>';
    return;
  }
  const makes = shots.filter(ev => ev.made !== false).length;
  const misses = shots.length - makes;
  const typeCounts = {};
  shots.forEach(ev => { const k = effShotType(ev) || "untagged"; typeCounts[k] = (typeCounts[k] || 0) + 1; });
  const dotsSvg = shots.map(ev => {
    const cx = shotChartVbX(ev.shotLocation.x);
    const cy = shotChartVbY(ev.shotLocation.y);
    const type = effShotType(ev);
    const cls = (ev.made !== false ? "shot-dot-make" : "shot-dot-miss") + (type ? "" : " shot-dot-untagged");
    const label = `${ev.made !== false ? "Make" : "Miss"}, ${ev.points}pt${type ? ", " + shotTypeLabel(type) : ", no shot type yet"}`;
    return shotTypeShape(type, cx, cy, cls, label);
  }).join("");
  // The legend keys the shapes (only the types this player has), next to the make/miss colors.
  const shapeLegend = Object.keys(typeCounts).some(k => k !== "untagged") ? SHOT_TYPES.filter(t => typeCounts[t.key]).map(t =>
    `<span class="legend-item"><svg class="legend-shape" viewBox="-4 -4 8 8" width="11" height="11">${shotTypeShape(t.key, 0, 0, "legend-shape-fill")}</svg>${escapeHtml(t.label)} (${typeCounts[t.key]})</span>`
  ).join("") + (typeCounts.untagged ? `<span class="legend-item"><svg class="legend-shape" viewBox="-4 -4 8 8" width="11" height="11">${shotTypeShape(null, 0, 0, "legend-shape-fill shot-dot-untagged")}</svg>Not tagged (${typeCounts.untagged})</span>` : "") : "";
  const threePtVbY = shotChartVbY(60);
  const hoopVbY = shotChartVbY(7);
  // security-ok: SVG whose interpolations are computed coordinates, numbers and prebuilt SVG pieces that escape their labels
  wrap.innerHTML = `
    <div class="shot-chart-wrap">
      <svg class="shot-chart heatmap-chart" viewBox="0 0 ${SHOT_CHART_VIEWBOX_W} ${SHOT_CHART_VIEWBOX_H}">
        <rect x="1" y="1" width="${SHOT_CHART_VIEWBOX_W - 2}" height="${SHOT_CHART_VIEWBOX_H - 2}" rx="4" class="shot-chart-court" />
        <circle cx="${SHOT_CHART_VIEWBOX_W / 2}" cy="${hoopVbY}" r="4" class="shot-chart-hoop" />
        ${dotsSvg}
        <line x1="1" y1="${threePtVbY}" x2="${SHOT_CHART_VIEWBOX_W - 1}" y2="${threePtVbY}" class="shot-chart-3pt-line" />
        <text x="${SHOT_CHART_VIEWBOX_W - 3}" y="${threePtVbY - 3}" class="shot-chart-label" text-anchor="end">3PT</text>
      </svg>
      <div class="shot-chart-legend">
        <span class="legend-item"><span class="legend-dot legend-dot-make"></span>Make (${makes})</span>
        <span class="legend-item"><span class="legend-dot legend-dot-miss"></span>Miss (${misses})</span>
      </div>
      ${shapeLegend ? `<div class="shot-chart-legend">${shapeLegend}</div>` : ""}
    </div>
  `;
}

function shotTypeShape(type, cx, cy, cls, label) {
  const title = label ? `<title>${escapeHtml(label)}</title>` : "";
  const c = `class="${cls}"`;
  if (type === "dunk") {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 3.4 : 1.5, a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
    }
    return `<polygon points="${pts.join(" ")}" ${c}>${title}</polygon>`;
  }
  if (type === "drive") return `<rect x="${cx - 2}" y="${cy - 2}" width="4" height="4" ${c}>${title}</rect>`;
  if (type === "deepHeave") return `<polygon points="${cx},${cy - 2.9} ${cx - 2.6},${cy + 2} ${cx + 2.6},${cy + 2}" ${c}>${title}</polygon>`;
  if (type === "move") return `<polygon points="${cx},${cy - 3} ${cx + 3},${cy} ${cx},${cy + 3} ${cx - 3},${cy}" ${c}>${title}</polygon>`;
  return `<circle cx="${cx}" cy="${cy}" r="2.2" ${c}>${title}</circle>`;
}

function renderLeagueHeatmap() {
  const shots = [];
  state.games.filter(isQualifyingGame).forEach(g => g.scoringEvents.forEach(ev => {
    if (ev.points === 2 || ev.points === 3) shots.push(ev);
  }));
  renderHeatmapInto("leagueHeatmap", shots);
}

function recomputeDerivedStats(game) {
  [...game.teamA, ...game.teamB].forEach(pid => {
    const s = getOrCreatePlayerStats(game, pid);
    s.pts = game.scoringEvents
      .filter(ev => ev.scorerId === pid && ev.made !== false)
      .reduce((sum, ev) => sum + ev.points, 0);
    s.ast = game.scoringEvents.filter(ev => ev.assistId === pid && ev.made !== false).length;
    s.blk = game.scoringEvents.filter(ev => ev.blockerId === pid && ev.made === false).length;
    const rebounded = game.scoringEvents.filter(ev => ev.made === false && ev.rebounderId === pid);
    s.oreb = rebounded.filter(ev => sameTeam(game, ev.scorerId, pid)).length;
    s.dreb = rebounded.filter(ev => !sameTeam(game, ev.scorerId, pid)).length;
    // Turnovers are live-ball only (Ben, 2026-12-18): a missed shot ruled out of bounds is logged as a turnover tied to the miss
    // (missEventId), but the shot already counts as a miss, so it is left out here and counted as a miss out of bounds instead.
    // Same rule as turnoversOf in stats.ts.
    s.tov = game.turnoverEvents.filter(ev => ev.playerId === pid && !ev.missEventId).length;
    s.liveBallTov = game.turnoverEvents.filter(ev => ev.playerId === pid && !ev.missEventId).length;
    s.stl = game.stealEvents.filter(ev => ev.playerId === pid).length;
    s.pf = game.foulEvents.filter(ev => ev.playerId === pid).length;
  });
}

function shotDistanceFromHoop(loc) {
  return Math.sqrt(Math.pow(loc.x - 50, 2) + Math.pow(loc.y, 2));
}

const CLOSE_RANGE_DEFAULT = 30;

const THREE_PT_DEEP_DEFAULT = 80;

const CLUTCH_MARGIN_DEFAULT = 5;

const SECOND_CHANCE_WINDOW_DEFAULT = 20;

const CALIBRATION_MIN_STAT = 10;

const CALIBRATION_MIN_SIDE = 15;

const SECOND_CHANCE_MIN_EXCESS = 5;

const SECOND_CHANCE_WINDOWS = [5, 10, 15, 20, 25, 30, 40, 50, 60];

function binomialLogLik(k, n) {
  if (n === 0) return 0;
  const p = k / n;
  return (k > 0 ? k * Math.log(p) : 0) + (n - k > 0 ? (n - k) * Math.log(1 - p) : 0);
}

function findShotBreakpoint(shots, lo, hi, minSide) {
  const total = shots.length;
  const totalMade = shots.filter(s => s.made).length;
  const nullLL = binomialLogLik(totalMade, total);
  let best = null;
  for (let t = lo; t <= hi; t++) {
    let nNear = 0, madeNear = 0;
    shots.forEach(s => { if (s.d <= t) { nNear++; if (s.made) madeNear++; } });
    const nFar = total - nNear, madeFar = totalMade - madeNear;
    if (nNear < minSide || nFar < minSide) continue;
    if (madeNear / nNear <= madeFar / nFar) continue;
    const ll = binomialLogLik(madeNear, nNear) + binomialLogLik(madeFar, nFar);
    if (!best || ll > best.ll) {
      best = { ll, value: t, nNear, fgNear: madeNear / nNear, nFar, fgFar: madeFar / nFar, stat: 2 * (ll - nullLL) };
    }
  }
  return best;
}

function gamesByDate(filterFn) {
  return state.games.filter(g => (g.scoringEvents || []).length > 0 && filterFn(g))
    .sort((a, b) => ((a.date || "") < (b.date || "") ? -1 : (a.date || "") > (b.date || "") ? 1 : 0));
}

function nextCheckpoint(total, minN, step) {
  if (total < minN) return minN;
  return minN + (Math.floor((total - minN) / step) + 1) * step;
}

function calibrateShotBoundary(points, cfg) {
  const shots = [];
  gamesByDate(() => true).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points === points && ev.shotLocation) {
        shots.push({ d: shotDistanceFromHoop(ev.shotLocation), made: ev.made !== false });
      }
    });
  });
  const history = [];
  let value = cfg.defaultValue;
  const pct0 = v => Math.round(v * 100) + "%";
  for (let n = cfg.minN; n <= shots.length; n += cfg.step) {
    const found = findShotBreakpoint(shots.slice(0, n), cfg.search[0], cfg.search[1], CALIBRATION_MIN_SIDE);
    const strong = !!found && found.stat >= CALIBRATION_MIN_STAT;
    const previous = value;
    if (strong) value = found.value;
    history.push({
      n, previous, value, strong,
      detail: found ? `Nearer: ${pct0(found.fgNear)} (${found.nNear} shots). Farther: ${pct0(found.fgFar)} (${found.nFar} shots).` : "Not enough shots on both sides."
    });
  }
  return { current: value, defaultValue: cfg.defaultValue, total: shots.length, unit: cfg.unit, noun: cfg.noun, history, nextAt: nextCheckpoint(shots.length, cfg.minN, cfg.step) };
}

function calibrateClutchMargin() {
  const margins = gamesByDate(isBalancedGame).map(g => Math.abs(teamScore(g, g.teamA) - teamScore(g, g.teamB)));
  const history = [];
  let value = CLUTCH_MARGIN_DEFAULT;
  const MIN_N = 6, STEP = 3;
  for (let n = MIN_N; n <= margins.length; n += STEP) {
    const sorted = margins.slice(0, n).sort((a, b) => a - b);
    const thr = sorted[Math.ceil(n / 3) - 1];
    const previous = value;
    value = thr;
    const count = sorted.filter(m => m <= thr).length;
    history.push({ n, previous, value, strong: true, detail: `${count} of ${n} games finished within ${thr} points.` });
  }
  return { current: value, defaultValue: CLUTCH_MARGIN_DEFAULT, total: margins.length, unit: "points", noun: "games", history, nextAt: nextCheckpoint(margins.length, MIN_N, STEP) };
}

function calibrateSecondChanceWindow() {
  // One observation per offensive rebound with a video time: how long until the rebounder next
  // scored or assisted (or never), and how often that player scores or assists at all (per second
  // of that game), which is the chance a score lands in any window by luck alone.
  const obs = [];
  gamesByDate(() => true).forEach(game => {
    const events = game.scoringEvents;
    const times = events.map(e => e.videoTime).filter(t => t !== null && t !== undefined);
    if (times.length < 2) return;
    const duration = Math.max(...times) - Math.min(...times);
    if (duration <= 0) return;
    events.forEach(ev => {
      if (ev.made !== false || !ev.rebounderId || !sameTeam(game, ev.scorerId, ev.rebounderId)) return;
      if (ev.videoTime === null || ev.videoTime === undefined) return;
      const involved = events.filter(c => c !== ev && c.made !== false && c.videoTime !== null && c.videoTime !== undefined
        && (c.scorerId === ev.rebounderId || c.assistId === ev.rebounderId));
      const lags = involved.map(c => c.videoTime - ev.videoTime).filter(l => l >= 0);
      obs.push({ lag: lags.length ? Math.min(...lags) : null, rate: involved.length / duration });
    });
  });
  const history = [];
  let value = SECOND_CHANCE_WINDOW_DEFAULT;
  const MIN_N = 25, STEP = 25;
  for (let n = MIN_N; n <= obs.length; n += STEP) {
    const slice = obs.slice(0, n);
    let best = null;
    SECOND_CHANCE_WINDOWS.forEach(w => {
      const conv = slice.filter(o => o.lag !== null && o.lag <= w).length;
      const chance = slice.reduce((sum, o) => sum + Math.min(1, o.rate * w), 0);
      const excess = conv - chance;
      if (!best || excess > best.excess) best = { w, conv, chance, excess };
    });
    const strong = best.excess >= SECOND_CHANCE_MIN_EXCESS;
    const previous = value;
    if (strong) value = best.w;
    history.push({
      n, previous, value, strong,
      detail: `${best.conv} of ${n} rebounds led to a score or assist by the rebounder within ${best.w}s, against about ${best.chance.toFixed(1)} expected by chance.`
    });
  }
  return { current: value, defaultValue: SECOND_CHANCE_WINDOW_DEFAULT, total: obs.length, unit: "seconds", noun: "offensive rebounds", history, nextAt: nextCheckpoint(obs.length, MIN_N, STEP) };
}

let calibrationCache = null;

function getCalibrations() {
  if (calibrationCache) return calibrationCache;
  calibrationCache = {
    closeRange: calibrateShotBoundary(2, { defaultValue: CLOSE_RANGE_DEFAULT, search: [12, 50], minN: 100, step: 50, unit: "shot-map points from the hoop (the map runs 0 to 100 across)", noun: "2-point shots" }),
    threePtDeep: calibrateShotBoundary(3, { defaultValue: THREE_PT_DEEP_DEFAULT, search: [70, 100], minN: 50, step: 25, unit: "shot-map points from the hoop (the map runs 0 to 100 across)", noun: "3-point shots" }),
    clutchMargin: calibrateClutchMargin(),
    secondChanceWindow: calibrateSecondChanceWindow()
  };
  return calibrationCache;
}

function closeRangeThreshold() { return getCalibrations().closeRange.current; }

function threePtDeepThreshold() { return getCalibrations().threePtDeep.current; }

function clutchMarginThreshold() { return getCalibrations().clutchMargin.current; }

function secondChanceWindowSeconds() { return getCalibrations().secondChanceWindow.current; }

function shotBand(loc, points) {
  const distance = shotDistanceFromHoop(loc);
  if (points === 3) return distance > threePtDeepThreshold() ? "deep" : "arc";
  return distance > closeRangeThreshold() ? "mid" : "close";
}

function renderCalibrationPanel() {
  const wrap = document.getElementById("calibrationPanel");
  if (!wrap) return;
  const cal = getCalibrations();
  const sections = [
    { title: "Close/Midrange boundary (2-point shots)", c: cal.closeRange },
    { title: "Line/Deep boundary (3-point shots)", c: cal.threePtDeep },
    { title: "Close-game margin", c: cal.clutchMargin },
    { title: "Second-chance window", c: cal.secondChanceWindow }
  ];
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  wrap.innerHTML = sections.map(({ title, c }) => {
    const head = `<h3 style="margin:16px 0 4px;font-size:1rem">${escapeHtml(title)}</h3>`;
    if (c.history.length === 0) {
      return `${head}<p class="hint" style="margin-top:0">Using ${c.defaultValue} ${c.unit} until enough data is logged (${c.total} ${c.noun} so far, first check at ${c.nextAt}).</p>`;
    }
    const rows = c.history.map(h => {
      const result = !h.strong ? `Kept ${h.previous} (no clear signal yet)`
        : h.value === h.previous ? `Stayed at ${h.value}`
        : `Moved from ${h.previous} to ${h.value}`;
      return `<tr><td>${h.n}</td><td>${result}</td><td>${escapeHtml(h.detail)}</td></tr>`;
    }).join("");
    const started = c.history[0].previous;
    return `${head}
      <p class="hint" style="margin-top:0">Now <strong>${c.current}</strong> ${c.unit}${c.current !== started ? ` (started at ${started})` : ""}. Next check at ${c.nextAt} ${c.noun}.</p>
      <div class="table-scroll"><table class="matchup-table">
        <thead><tr><th>${escapeHtml(c.noun.charAt(0).toUpperCase() + c.noun.slice(1))} used</th><th>Result</th><th>Detail</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>`;
  }).join("");
}

function shootingStats(game, playerId) {
  const shots = game.scoringEvents.filter(ev => ev.scorerId === playerId);
  const made = ev => ev.made !== false;
  const fg = shots.filter(ev => ev.points === 2 || ev.points === 3);
  const two = shots.filter(ev => ev.points === 2);
  const three = shots.filter(ev => ev.points === 3);
  const ft = shots.filter(ev => ev.points === 1);
  // Banded splits — only among attempts with a marked shot location (banding needs x/y to
  // measure distance). An unmarked attempt still counts in fgm/fga/tpm/tpa above, just not in
  // any band below — same as the heatmap/backfill tools treat an unmarked shot as excluded, so
  // e.g. tpArcA + tpDeepA can be less than tpa until every 3PT attempt has a location marked.
  const close = two.filter(ev => ev.shotLocation && shotBand(ev.shotLocation, 2) === "close");
  const mid = two.filter(ev => ev.shotLocation && shotBand(ev.shotLocation, 2) === "mid");
  const threeArc = three.filter(ev => ev.shotLocation && shotBand(ev.shotLocation, 3) === "arc");
  const threeDeep = three.filter(ev => ev.shotLocation && shotBand(ev.shotLocation, 3) === "deep");
  const dunk = two.filter(ev => ev.dunk === true);
  return {
    fgm: fg.filter(made).length, fga: fg.length,
    tpm: three.filter(made).length, tpa: three.length,
    ftm: ft.filter(made).length, fta: ft.length,
    closeM: close.filter(made).length, closeA: close.length,
    midM: mid.filter(made).length, midA: mid.length,
    tpArcM: threeArc.filter(made).length, tpArcA: threeArc.length,
    tpDeepM: threeDeep.filter(made).length, tpDeepA: threeDeep.length,
    dunkM: dunk.filter(made).length, dunkA: dunk.length
  };
}

function defensiveShootingStats(game, playerId) {
  const shots = game.scoringEvents.filter(ev => (ev.defenderIds || []).includes(playerId));
  const made = ev => ev.made !== false;
  const fg = shots.filter(ev => ev.points === 2 || ev.points === 3);
  const two = shots.filter(ev => ev.points === 2);
  const three = shots.filter(ev => ev.points === 3);
  const close = two.filter(ev => ev.shotLocation && shotBand(ev.shotLocation, 2) === "close");
  const mid = two.filter(ev => ev.shotLocation && shotBand(ev.shotLocation, 2) === "mid");
  const threeArc = three.filter(ev => ev.shotLocation && shotBand(ev.shotLocation, 3) === "arc");
  const threeDeep = three.filter(ev => ev.shotLocation && shotBand(ev.shotLocation, 3) === "deep");
  return {
    fgm: fg.filter(made).length, fga: fg.length,
    tpm: three.filter(made).length, tpa: three.length,
    closeM: close.filter(made).length, closeA: close.length,
    midM: mid.filter(made).length, midA: mid.length,
    tpArcM: threeArc.filter(made).length, tpArcA: threeArc.length,
    tpDeepM: threeDeep.filter(made).length, tpDeepA: threeDeep.length,
  };
}

function pct(made, attempted) {
  return attempted > 0 ? Math.round((made / attempted) * 100) : null;
}

function trueShootingPct(pts, fga, fta) {
  const denom = 2 * (fga + 0.44 * fta);
  return denom > 0 ? Math.round((pts / denom) * 100) : null;
}

function turnoverPct(tov, fga, fta) {
  const denom = fga + 0.44 * fta + tov;
  return denom > 0 ? Math.round((tov / denom) * 100) : null;
}

function computeTovSplit(playerId) {
  let liveBall = 0, shotBased = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.turnoverEvents.filter(ev => ev.playerId === playerId).forEach(ev => {
      if (ev.missEventId) shotBased++;
      else liveBall++;
    });
  });
  return { liveBall, shotBased, total: liveBall + shotBased };
}

function effectiveFgPct(fgm, tpm, fga) {
  return fga > 0 ? Math.round(((fgm + 0.5 * tpm) / fga) * 100) : null;
}

function formatPct(v) {
  return v === null ? "—" : `${Math.round(v)}%`;
}

function directionLabel(dir) {
  return dir === "left" ? "Deck" : dir === "right" ? "Bushes" : "?";
}

function playerShotDirection(game, playerId) {
  if (!game.teamADirection) return null;
  if (game.teamA.includes(playerId)) return game.teamADirection;
  if (game.teamB.includes(playerId)) return game.teamADirection === "left" ? "right" : "left";
  return null;
}

const OTHER_EVENTS_COLUMNS = [
  { key: "type", label: "Type", accessor: r => r.cfg.verb },
  { key: "player", label: "Player", accessor: r => r.playerName },
  { key: "opponent", label: "Opponent", accessor: r => r.opponentName },
  { key: "time", label: "Time", accessor: r => r.videoTime }
];

const SHOT_LOG_COLUMNS = [
  { key: "shooter", label: "Shooter", accessor: r => r.scorerName },
  { key: "result", label: "Result", accessor: r => r.made ? "Make" : "Miss" },
  { key: "value", label: "Value", accessor: r => r.points },
  { key: "assist", label: "Assist", accessor: r => r.assisterName },
  { key: "defender", label: "Defender", accessor: r => r.defenderLabel },
  { key: "time", label: "Time", accessor: r => r.videoTime }
];

let currentVideoEl = null;

function gameDefenseStats(game, playerId) {
  const against = game.scoringEvents.filter(ev => (ev.defenderIds || []).includes(playerId));
  const madeAgainst = against.filter(ev => ev.made !== false);
  // A double team splits each shot between its defenders (half each for two), so nobody carries a teammate's share.
  const share = list => list.reduce((n, ev) => n + defenderShare(ev), 0);
  const timesBeaten = share(madeAgainst);
  const stops = share(against.filter(ev => ev.made === false));
  // Misses off a shot where this defender got beat earn no Stop credit (Opp FG% still counts them, so `stops` stays every miss).
  const beatMisses = share(against.filter(ev => ev.made === false && ev.contestLevel === "beat"));
  // Made 3s against, specifically -- needed for Opponent eFG% (see poolean-defensive-mirrors-
  // spec.md). Free throws are never tagged with a defender at all (see Stat Entry: the defender
  // picker only shows for a 2/3-point shot).
  const tpmAgainst = share(madeAgainst.filter(ev => ev.points === 3));
  // Blocks this player gets extra defensive credit for in defensiveRating(), beyond the Stop
  // credit above — only counted here when the block ISN'T also one of their own tagged Stops
  // already (the common case, since a shot-blocker is almost always also the tagged on-ball
  // defender). Crediting a blocked-and-tagged shot in both places would double-count one
  // defensive possession.
  const blocksNotAlreadyStopped = game.scoringEvents.filter(ev =>
    ev.blockerId === playerId && ev.made === false && !(ev.defenderIds || []).includes(playerId)
  ).length;
  return {
    ptsAllowed: madeAgainst.reduce((sum, ev) => sum + ev.points * defenderShare(ev), 0),
    timesBeaten,
    stops,
    beatMisses,
    tpmAgainst,
    oppFgPct: pct(timesBeaten, timesBeaten + stops),
    blocksNotAlreadyStopped
  };
}

function defenderNames(defenderIds) {
  if (!defenderIds || defenderIds.length === 0) return "No defender";
  return defenderIds.map(id => {
    const p = state.players.find(pl => pl.id === id);
    return p ? escapeHtml(p.name) : "?";
  }).join(" + ");
}

function formatShootingSplit(m, a, asRate = false) {
  return a > 0 ? `${asRate ? m.toFixed(1) : m}/${asRate ? a.toFixed(1) : a} (${pct(m, a)}%)` : "—";
}

function formatAstTov(ast, tov) {
  if (tov === 0) return ast === 0 ? "0.0" : "∞";
  return (ast / tov).toFixed(1);
}

function offensiveRating(s, sh) {
  return s.pts + 0.4 * sh.fgm - 0.7 * sh.fga - 0.4 * (sh.fta - sh.ftm)
    + 0.7 * s.oreb + 0.3 * s.dreb + 0.7 * s.ast - 0.4 * s.pf - s.tov;
}

function defensiveRating(s, def) {
  return s.stl + 0.7 * def.blocksNotAlreadyStopped + (def.stops - (def.beatMisses || 0)) - def.timesBeaten - 0.4 * def.ptsAllowed;
}

function twoWayScore(s, sh, def) {
  return offensiveRating(s, sh) + defensiveRating(s, def);
}

const FOUL_OUT_THRESHOLD = 3;

function foulCellHtml(pf) {
  return pf >= FOUL_OUT_THRESHOLD
    ? `${pf} <span class="badge badge-lowlight" title="${FOUL_OUT_THRESHOLD} fouls: ejected for the rest of this game">${icon("ban")} OUT</span>`
    : String(pf);
}

const GAME_STATS_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "team", label: "Team", accessor: r => r.team },
  { key: "pts", label: "PTS", accessor: r => r.s.pts },
  { key: "fg", label: "FG", accessor: r => r.sh.fga },
  { key: "tpt", label: "3PT", accessor: r => r.sh.tpa },
  { key: "ft", label: "FT", accessor: r => r.sh.fta },
  { key: "efg", label: "eFG%", accessor: r => effectiveFgPct(r.sh.fgm, r.sh.tpm, r.sh.fga) },
  { key: "ts", label: "TS%", accessor: r => trueShootingPct(r.s.pts, r.sh.fga, r.sh.fta) },
  { key: "oreb", label: "OREB", accessor: r => r.s.oreb },
  { key: "dreb", label: "DREB", accessor: r => r.s.dreb },
  { key: "ast", label: "AST", accessor: r => r.s.ast },
  { key: "stl", label: "STL", accessor: r => r.s.stl },
  { key: "blk", label: "BLK", accessor: r => r.s.blk },
  { key: "tov", label: "TOV", accessor: r => r.s.tov },
  { key: "atov", label: "A/TO", accessor: r => r.s.liveBallTov === 0 ? (r.s.ast === 0 ? 0 : Infinity) : r.s.ast / r.s.liveBallTov },
  { key: "pf", label: "PF", accessor: r => r.s.pf },
  { key: "ptsAllowed", label: "Pts Allowed", accessor: r => r.def.ptsAllowed, display: r => fmtCount(r.def.ptsAllowed) },
  { key: "oppfg", label: "Opp FG%", accessor: r => r.def.oppFgPct },
  { key: "beaten", label: "Beaten", accessor: r => r.def.timesBeaten, display: r => fmtCount(r.def.timesBeaten) },
  { key: "stops", label: "Stops", accessor: r => r.def.stops - (r.def.beatMisses || 0), display: r => fmtCount(r.def.stops - (r.def.beatMisses || 0)) },
  { key: "offrtg", label: "Off Rating", accessor: r => r.offRtg },
  { key: "twoway", label: "Two-Way", accessor: r => r.twoWay }
];

function formatTime(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function formatVideoTime(videoTime) {
  return videoTime === null || videoTime === undefined ? "—" : formatTime(videoTime);
}

const JUMP_LEAD_SECONDS = 5;

function padJumpTime(videoTime) {
  return videoTime === null || videoTime === undefined ? videoTime : Math.max(0, videoTime - JUMP_LEAD_SECONDS);
}

function computeSuggestedPlays(game) {
  const suggestions = [];
  const alreadyAdded = (playerId, type, videoTime) => game.plays.some(p =>
    p.playerId === playerId && p.type === type && Math.abs((p.start + 5) - videoTime) < 3
  );
  const add = (playerId, type, videoTime, reason) => {
    if (!playerId || videoTime === null || videoTime === undefined) return;
    if (alreadyAdded(playerId, type, videoTime)) return;
    suggestions.push({ playerId, type, videoTime, reason });
  };

  game.scoringEvents.forEach(ev => {
    if (ev.dunk && ev.made !== false) add(ev.scorerId, "highlight", ev.videoTime, "Dunk");
    if (ev.dunk && ev.made === false) add(ev.scorerId, "lowlight", ev.videoTime, "Missed dunk attempt");
    if (ev.made !== false && (ev.defenderIds || []).length >= 2) {
      add(ev.scorerId, "highlight", ev.videoTime, `Contested make (${ev.defenderIds.length} defenders)`);
    }
    if (ev.blockerId) {
      add(ev.blockerId, "highlight", ev.videoTime, "Block");
      add(ev.scorerId, "lowlight", ev.videoTime, "Shot blocked");
    }
    if (ev.made !== false && ev.points === 3 && ev.shotLocation && shotBand(ev.shotLocation, 3) === "deep") {
      add(ev.scorerId, "highlight", ev.videoTime, "Deep 3");
    }
    // An out-of-bounds turnover was tried here too, but it's just a routine missed shot most of
    // the time -- not a real lowlight-worthy moment the way a blown dunk or getting blocked is,
    // so it was pure noise in this list rather than something worth clipping.
  });
  game.stealEvents.forEach(ev => add(ev.playerId, "highlight", ev.videoTime, "Steal"));
  const gws = gameWinningShot(game);
  if (gws) add(gws.scorerId, "highlight", gws.videoTime, "Game-winning bucket");

  suggestions.sort((a, b) => a.videoTime - b.videoTime);
  return suggestions;
}

const REEL_COLUMNS = [
  { key: "type", label: "Type", accessor: r => r.type },
  { key: "start", label: "Start", accessor: r => r.start },
  { key: "end", label: "End", accessor: r => r.end },
  { key: "player", label: "Player", accessor: r => r.playerName },
  { key: "note", label: "Note", accessor: r => r.note || "" }
];

function reelClipsChronological(game) {
  return [...game.plays].filter(p => p.end > p.start).sort((a, b) => a.start - b.start);
}

function pickRecorderMimeType() {
  const candidates = [
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4;codecs=avc1",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm"
  ];
  return candidates.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "";
}

function pickRecorderExtension(mimeType) {
  return mimeType.startsWith("video/mp4") ? "mp4" : "webm";
}

function waitForSeek(video, time, timeoutMs = 15000) {
  return new Promise(resolve => {
    if (Math.abs(video.currentTime - time) < 0.05) { resolve("done"); return; }
    let settled = false;
    const onSeeked = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener("seeked", onSeeked);
      clearTimeout(timeout);
      resolve("done");
    };
    video.addEventListener("seeked", onSeeked);
    video.currentTime = time;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      video.removeEventListener("seeked", onSeeked);
      resolve("timeout");
    }, timeoutMs);
  });
}

function waitUntilTime(video, endTime, timeoutMs = 30000) {
  return new Promise(resolve => {
    let settled = false;
    const interval = setInterval(() => {
      if (settled) return;
      if (video.currentTime >= endTime || video.ended) {
        settled = true;
        clearInterval(interval);
        clearTimeout(timeout);
        resolve("done");
      }
    }, 50);
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      clearInterval(interval);
      resolve("timeout");
    }, timeoutMs);
  });
}

function raceCancel(promise, cancelPromise) {
  return Promise.race([promise, cancelPromise.then(() => "cancelled")]);
}

const MATCHUP_TABLE_COLUMNS = [
  { key: "defender", label: "Defender", accessor: r => r.defenderName },
  { key: "guarded", label: "Guarded", accessor: r => r.offenderName },
  { key: "note", label: "Note", accessor: r => r.m.note || "" },
  { key: "time", label: "Time", accessor: r => r.m.videoTime }
];

const DEFENSIVE_LOAD_MIN_SHARE = 8;

// How often a player was the tagged defender on a shot and got beat. Shown as its own column on the defense panels; the
// beaten shots are not real contests, so they stay out of Real Contested Opp FG%.
function computeGotBeat(playerId) {
  let beat = 0, tagged = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      if (!(ev.defenderIds || []).includes(playerId)) return;
      tagged += defenderShare(ev);
      if (ev.contestLevel === "beat") beat += defenderShare(ev);
    });
  });
  return { beat, tagged };
}
const GOT_BEAT_MIN = 10; // tagged shots before a rate is shown and ranked
const gotBeatRate = g => g.tagged >= GOT_BEAT_MIN ? g.beat / g.tagged : null;
const gotBeatText = g => g.tagged === 0 ? "-" : `${fmtCount(g.beat)} of ${fmtCount(g.tagged)}${g.tagged >= GOT_BEAT_MIN ? ` (${Math.round(g.beat / g.tagged * 100)}%)` : ""}`;

function computeDefensiveLoad(playerId) {
  const games = qualifyingGamesForPlayer(playerId);
  let taggedSum = 0, shareSum = 0;
  games.forEach(game => {
    const myTeam = game.teamA.includes(playerId) ? game.teamA : game.teamB;
    const oppTeam = game.teamA.includes(playerId) ? game.teamB : game.teamA;
    if (myTeam.length === 0) return;
    // Every opponent field-goal attempt with at least one tagged defender -- untagged shots are
    // deliberately excluded from this count entirely, not just from this player's own numerator.
    // Tested including them: it systematically drags EVERY player's ratio below 1.0, a pure data
    // artifact (untagged shots dilute everyone's expected share equally and say nothing about how
    // the tagged defensive load was actually distributed), not a real finding. Do not "fix" this
    // by folding untagged shots back into the denominator -- that reintroduces the exact bug this
    // formula was deliberately built to avoid.
    const taggedOppFga = game.scoringEvents.filter(ev =>
      oppTeam.includes(ev.scorerId) && (ev.points === 2 || ev.points === 3) && (ev.defenderIds || []).length > 0
      // A shot off a beaten defender is a breakdown, not defending done: it is left out of both the player's count and the team's.
      && ev.contestLevel !== "beat"
    );
    if (taggedOppFga.length === 0) return;
    shareSum += taggedOppFga.length / myTeam.length;
    taggedSum += taggedOppFga.filter(ev => ev.defenderIds.includes(playerId)).reduce((n, ev) => n + defenderShare(ev), 0);
  });
  if (shareSum < DEFENSIVE_LOAD_MIN_SHARE) return null;
  return taggedSum / shareSum;
}

const DEFENSIVE_LOAD_LOW = 0.8;

const DEFENSIVE_LOAD_HIGH = 1.2;

function describeDefensiveLoad(load, oppFgPct, leagueAvgOppFg) {
  if (load === null || load === undefined || oppFgPct === null || leagueAvgOppFg === null) return "";
  const low = oppFgPct < leagueAvgOppFg;
  if (load < DEFENSIVE_LOAD_LOW) {
    return low
      ? "Faces few shots, and stops them well: possibly avoided as a tough matchup."
      : "Faces few shots: not enough data to say whether this is a strength or just low defensive involvement.";
  }
  if (load > DEFENSIVE_LOAD_HIGH) {
    return low
      ? "Takes on a heavy share of the defensive workload and handles it well: a real two-way contributor, not just efficient in a light role."
      : "Takes on a heavy defensive workload but is being scored on: likely a tough or heavily-targeted matchup.";
  }
  return "Faces a roughly even share of the team's tagged defensive workload.";
}

function computeLeagueAvgOppFg(board) {
  const vals = board.map(r => pct(r.defense.timesBeaten, r.defense.timesBeaten + r.defense.stops)).filter(v => v !== null);
  return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

let leaderboardCache = null;

function computeLeaderboard() {
  if (leaderboardCache !== null) return leaderboardCache;
  leaderboardCache = computeLeaderboardUncached();
  return leaderboardCache;
}

function computeLeaderboardUncached() {
  // Computed once, not once per player -- computeLeagueZonePointsPerAttempt() is a league-wide
  // constant that doesn't depend on which player is being looked at, so calling it fresh inside
  // the per-player map below (once for every one of ~20 players) would redo the exact same
  // full-league scan 20 times over for no reason.
  const zonePpa = computeLeagueZonePointsPerAttempt();
  // Same one-time-not-per-player reasoning as zonePpa above: the regression is fit once against
  // the whole league's current player-games, not refit fresh for each player being scored by it.
  // Fitted only when something reads a row's win shares (see the getter below): the fit is by far the slowest step here, and the
  // first screen of the Leaderboard does not show it.
  return state.players.map(p => {
    // Only games actually logged with real shots count toward GP/averages — a game that's
    // just been rostered (or only carries a historical winner imported with no shot-level
    // detail, see playerGameResult()) has nothing to average, and counting it would drag
    // every average toward 0 for a game nobody has reviewed yet. qualifyingGamesForPlayer()
    // also excludes an imbalanced (e.g. 3-on-2) game unless includeImbalancedGames is toggled
    // on, and this player's own statistical outlier games if Exclude Outlier Games is on.
    const gamesPlayed = qualifyingGamesForPlayer(p.id);
    const totals = { pts: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 };
    const shooting = { fgm: 0, fga: 0, tpm: 0, tpa: 0, closeM: 0, closeA: 0, midM: 0, midA: 0, tpArcM: 0, tpArcA: 0, tpDeepM: 0, tpDeepA: 0, ftm: 0, fta: 0, dunkM: 0, dunkA: 0 };
    const defense = { ptsAllowed: 0, timesBeaten: 0, stops: 0, beatMisses: 0, tpmAgainst: 0, blocksNotAlreadyStopped: 0 };
    let wins = 0, losses = 0, ties = 0, combinedPoints = 0, teamFgaTotal = 0, teamAstTotal = 0, orebPoolTotal = 0, drebPoolTotal = 0, missChances = 0, oppPlays = 0, mateBaskets = 0;
    gamesPlayed.forEach(g => {
      const s = g.stats.find(st => st.playerId === p.id);
      if (s) STAT_FIELDS.forEach(f => totals[f] += s[f]);
      const sh = shootingStats(g, p.id);
      Object.keys(shooting).forEach(k => shooting[k] += sh[k]);
      const def = gameDefenseStats(g, p.id);
      defense.ptsAllowed += def.ptsAllowed;
      defense.timesBeaten += def.timesBeaten;
      defense.stops += def.stops;
      defense.beatMisses += def.beatMisses;
      defense.tpmAgainst += def.tpmAgainst;
      defense.blocksNotAlreadyStopped += def.blocksNotAlreadyStopped;
      combinedPoints += paceOf(g);
      // Shot%/AST% denominators: this player's own team's total in this game (themselves
      // included), so "what share of the team's shots/assists were theirs" — not the league's,
      // since a team's own diet in each category is the meaningful comparison for who's actually
      // doing it on a given night.
      const myTeam = g.teamA.includes(p.id) ? g.teamA : g.teamB;
      const oppTeam = g.teamA.includes(p.id) ? g.teamB : g.teamA;
      teamFgaTotal += myTeam.reduce((sum, id) => sum + shootingStats(g, id).fga, 0);
      teamAstTotal += myTeam.reduce((sum, id) => { const ts = g.stats.find(st => st.playerId === id); return sum + (ts ? ts.ast : 0); }, 0);
      // OREB%/DREB% denominators: the real "available rebounds" pool a rebound percentage is
      // supposed to be measured against — both teams' rebounds on that category of miss, not
      // just this player's own team (unlike Shot%/AST% above, since a rebound is contested
      // between both teams on the floor, not a stat only one side can produce). Normally this
      // needs minutes played to scope it to when a player was actually on the floor, which this
      // tool doesn't track — but Poolean has no substitutions, so anyone rostered for a game is
      // on the floor for the whole thing, and that term drops out on its own.
      const teamOreb = myTeam.reduce((sum, id) => { const ts = g.stats.find(st => st.playerId === id); return sum + (ts ? ts.oreb : 0); }, 0);
      const teamDreb = myTeam.reduce((sum, id) => { const ts = g.stats.find(st => st.playerId === id); return sum + (ts ? ts.dreb : 0); }, 0);
      const oppOreb = oppTeam.reduce((sum, id) => { const ts = g.stats.find(st => st.playerId === id); return sum + (ts ? ts.oreb : 0); }, 0);
      const oppDreb = oppTeam.reduce((sum, id) => { const ts = g.stats.find(st => st.playerId === id); return sum + (ts ? ts.dreb : 0); }, 0);
      orebPoolTotal += teamOreb + oppDreb;
      // Chance-based denominators, so a stat is measured against the chances to produce it rather than against how many
      // points were scored: missed shots by either team (rebounds), the other team's plays, meaning its shots and
      // turnovers (steals), and teammates' made field goals (assists). Free throws are not plays here.
      const fieldShot = ev => ev.points === 2 || ev.points === 3;
      missChances += g.scoringEvents.filter(ev => fieldShot(ev) && ev.made === false).length;
      oppPlays += g.scoringEvents.filter(ev => fieldShot(ev) && oppTeam.includes(ev.scorerId)).length + g.turnoverEvents.filter(t => oppTeam.includes(t.playerId) && !t.missEventId).length;
      mateBaskets += g.scoringEvents.filter(ev => fieldShot(ev) && ev.made !== false && ev.scorerId !== p.id && myTeam.includes(ev.scorerId)).length;
      drebPoolTotal += teamDreb + oppOreb;
      const result = playerGameResult(g, p.id);
      if (result === "W") wins++;
      else if (result === "L") losses++;
      else if (result === "T") ties++;
    });
    const gp = gamesPlayed.length;
    // Both are linear combinations of raw counts, so the season total equals the sum of each
    // game's value — computing once on the summed totals gives the same result as summing
    // per-game numbers would.
    const totalOffRating = offensiveRating(totals, shooting);
    const totalTwoWay = totalOffRating + defensiveRating(totals, defense);
    // Every counting stat on the Leaderboard is a rate per game in the
    // game, not a per-game average — games are capped at different totals (16 or 21), so a
    // player who mostly plays 16-point games isn't fairly compared to one who mostly plays
    // 21s by a plain per-game average. The combined final score stands in for "how much game
    // happened," since possessions aren't tracked. This is the same reasoning PTS/G and
    // Off Rating/G always used, just applied uniformly instead of singling those two out.
    const per25 = value => combinedPoints > 0 ? (value / combinedPoints) * PER : 0;
    const rate = {};
    STAT_FIELDS.forEach(f => { rate[f] = per25(totals[f]); });
    const rateShooting = {};
    Object.keys(shooting).forEach(k => { rateShooting[k] = per25(shooting[k]); });
    const rateDefense = {
      ptsAllowed: per25(defense.ptsAllowed),
      timesBeaten: per25(defense.timesBeaten),
      stops: per25(defense.stops),
      beatMisses: per25(defense.beatMisses),
      blocksNotAlreadyStopped: per25(defense.blocksNotAlreadyStopped)
    };
    // Last 5 games (by date, not insertion order), same per-game math as the season — a quick
    // "how are they trending lately" read next to the season number, not a separate stat family.
    // Fewer than 5 games played just means fewer games in the window, not a blank/"—" — the
    // comparison still means something with 2-3 games, just noisier.
    const last5Games = [...gamesPlayed].sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 5);
    const last5 = computeRateSummaryForGames(p.id, last5Games);
    const seasonOffRatingPer25 = per25(totalOffRating);
    const last5Delta = last5.gp > 0 ? last5.offRatingPer25 - seasonOffRatingPer25 : null;
    // ±0.5 counts as flat rather than a real trend — otherwise a 0.1 wobble reads as a signal.
    // "●" for flat, not "-"/"–" — a dash next to a number reads as a minus sign, not "no change."
    const last5Trend = last5Delta === null ? "" : last5Delta > 0.6 ? "▲" : last5Delta < -0.6 ? "▼" : "●";
    const tovSplit = computeTovSplit(p.id);
    return {
      player: p, gp, totals, shooting, defense, rate, rateShooting, rateDefense,
      wins, losses, ties,
      winPct: (wins + losses) > 0 ? pct(wins, wins + losses) : null,
      offRatingPer25: seasonOffRatingPer25,
      twoWayPer25: per25(totalTwoWay),
      // Season-long sums, not per-game rates — for the rare comparison (MVP) where "played a lot
      // and contributed a lot" should outweigh a slightly higher rate over fewer games.
      offRatingTotal: totalOffRating,
      twoWayTotal: totalTwoWay,
      stocks: totals.stl + totals.blk,
      dunks: shooting.dunkM,
      dunkPct: pct(shooting.dunkA, shooting.fga),
      defensiveLoad: computeDefensiveLoad(p.id),
      expectedPoints: computeExpectedPoints(p.id, zonePpa),
      expectedPointsAgainst: computeExpectedPointsAgainst(p.id, zonePpa),
      shotCreation: computeTrueSelfCreationRate(p.id),
      realPlaymaking: computeRealPlaymakingVolume(p.id),
      passQuality: computeWeightedPassQuality(p.id, zonePpa),
      pointsOffTakeaways: computePointsOffTakeaways(p.id),
      turnoverCredit: computeTurnoverCreditRate(p.id),
      shotAttemptDiff: computeShotAttemptDifferential(p.id),
      reboundDiff: computeReboundDifferential(p.id),
      paceAndPpp: computePaceAndPpp(p.id),
      get winShares() {
        const value = computeWinShares(p.id, computeWinSharesWeights());
        Object.defineProperty(this, "winShares", { value, enumerable: true, writable: true, configurable: true });
        return value;
      },
      shotPct: pct(shooting.fga, teamFgaTotal),
      astPct: pct(totals.ast, teamAstTotal),
      orebPct: pct(totals.oreb, orebPoolTotal),
      drebPct: pct(totals.dreb, drebPoolTotal),
      trebPct: pct(totals.oreb + totals.dreb, orebPoolTotal + drebPoolTotal),
      rebPerMiss: pct(totals.oreb + totals.dreb, missChances),
      stlPerOppPlay: pct(totals.stl, oppPlays),
      astPerMateFg: pct(totals.ast, mateBaskets),
      tovSplit,
      // Both now driven by live-ball TOV only, not the blended total that includes shot-based
      // (OOB-miss) turnovers -- see computeTovSplit above and Section 0 of
      // poolean-turnover-type-spec.md. The raw box-score TOV column elsewhere stays the total,
      // since that's what actually happened in the game, not a rate stat.
      tovPct: turnoverPct(tovSplit.liveBall, shooting.fga, shooting.fta),
      liveTovPer25: per25(tovSplit.liveBall),
      liveTovShare: pct(tovSplit.liveBall, tovSplit.total),
      astTov: formatAstTov(totals.ast, tovSplit.liveBall),
      last5Gp: last5.gp, last5OffRatingPer25: last5.offRatingPer25, last5TwoWayPer25: last5.twoWayPer25, last5Trend
    };
  });
}

function computeConsistencyStandings() {
  const board = computeLeaderboard().filter(r => r.gp >= 2);
  return board.map(r => {
    const values = computeTwoWayTrend(r.player.id).points.map(p => p.value);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
    return { player: r.player, gp: r.gp, twoWayPer25: r.twoWayPer25, stdDev: Math.sqrt(variance) };
  }).sort((a, b) => a.stdDev - b.stdDev);
}

function renderConsistencyStandings() {
  const wrap = document.getElementById("consistencyStandings");
  if (!wrap) return;
  const rows = computeConsistencyStandings();
  if (rows.length === 0) {
    wrap.innerHTML = '<p class="empty-state">Nobody has 2+ qualifying games yet.</p>';
    return;
  }
  const rowsHtml = rows.map((r, i) => `<tr>
    <td>${i + 1}</td>
    <td><button type="button" class="icon-btn consistency-player-btn" style="color:var(--accent);font-weight:700" data-player-id="${escapeHtml(r.player.id)}">${escapeHtml(r.player.name)}</button></td>
    <td>${r.stdDev.toFixed(1)}</td>
    <td>${r.twoWayPer25.toFixed(1)}</td>
    <td>${r.gp}</td>
  </tr>`).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <div class="table-scroll">
      <table class="matchup-table">
        <thead><tr><th>#</th><th>Player</th><th>Two-Way Std Dev</th><th>Two-Way/G</th><th>GP</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
  wrap.querySelectorAll(".consistency-player-btn").forEach(btn => {
    btn.addEventListener("click", () => openPlayerDetail(btn.dataset.playerId));
  });
}

function computeAssistConnections() {
  const totals = {}; // "passerId|scorerId" -> count
  state.games.filter(isQualifyingGame).forEach(g => {
    g.scoringEvents.forEach(ev => {
      if (!ev.assistId || ev.made === false) return;
      const key = `${ev.assistId}|${ev.scorerId}`;
      totals[key] = (totals[key] || 0) + 1;
    });
  });
  return Object.entries(totals).map(([key, count]) => {
    const [passerId, scorerId] = key.split("|");
    return {
      passer: state.players.find(p => p.id === passerId),
      scorer: state.players.find(p => p.id === scorerId),
      count
    };
  }).filter(r => r.passer && r.scorer).sort((a, b) => b.count - a.count);
}

function gameWinningShot(game) {
  if (!isQualifyingGame(game)) return null;
  const scoreA = teamScore(game, game.teamA);
  const scoreB = teamScore(game, game.teamB);
  if (scoreA === scoreB) return null;
  const winningTeam = scoreA > scoreB ? game.teamA : game.teamB;
  const makes = game.scoringEvents.filter(ev => ev.made !== false);
  if (makes.length === 0) return null;
  // Only trust the ordering when *every* make in the game has a real timestamp — a single
  // untimed shot could have happened at any point in the game, early or late, so a partial set
  // of timestamps can't reliably say which specific shot actually came last.
  if (makes.some(ev => ev.videoTime === null || ev.videoTime === undefined)) return null;
  const last = [...makes].sort((a, b) => a.videoTime - b.videoTime)[makes.length - 1];
  return winningTeam.includes(last.scorerId) ? last : null;
}

function computeGameWinningBuckets() {
  const totals = {};
  state.games.forEach(game => {
    const shot = gameWinningShot(game);
    if (shot) totals[shot.scorerId] = (totals[shot.scorerId] || 0) + 1;
  });
  return Object.entries(totals)
    .map(([playerId, count]) => ({ player: state.players.find(p => p.id === playerId), count }))
    .filter(r => r.player)
    .sort((a, b) => b.count - a.count);
}

function renderGameWinningBucketsPanel() {
  const body = document.getElementById("gameWinningBucketsBody");
  if (!body) return;
  const rows = computeGameWinningBuckets();
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.length === 0
    ? '<tr><td colspan="2" class="empty-state">No game-winning buckets identified yet. Needs a timestamped make that closes out a decided game.</td></tr>'
    : rows.map(r => `<tr><td>${playerLink(r.player.id, r.player.name)}</td><td>${r.count}</td></tr>`).join("");
}

function computeDefensiveLoadPanelRows() {
  const board = computeLeaderboard();
  const leagueAvgOppFg = computeLeagueAvgOppFg(board);
  return board
    .filter(r => r.defensiveLoad !== null)
    .map(r => {
      const oppFgPct = pct(r.defense.timesBeaten, r.defense.timesBeaten + r.defense.stops);
      const defRtg = defensiveRating(r.rate, r.rateDefense);
      return {
        player: r.player, load: r.defensiveLoad, oppFgPct, defRtg,
        // Real Contested Opp FG% (medium/heavy contestLevel only) is now the headline number --
        // see computeRealContestedDefense() -- with the old any-tag oppFgPct kept alongside it
        // only as a labeled "vs. old methodology" comparison for this first release.
        realContested: computeRealContestedDefense(r.player.id),
        gotBeat: computeGotBeat(r.player.id),
        halfCourt: computeHalfCourtOppFg(r.player.id),
        sentence: describeDefensiveLoad(r.defensiveLoad, oppFgPct, leagueAvgOppFg),
        // Own gate (10+ tagged defended shots, see computeExpectedPointsAgainst), separate from
        // Defensive Load's own (8+ expected tagged possessions) -- a player can clear one without
        // the other, so this is nullable here even for a row that otherwise has a real Def Load.
        pointsAllowedUnderExpected: r.expectedPointsAgainst ? r.expectedPointsAgainst.pointsAllowedUnderExpected : null,
      };
    });
}

const DEFENSIVE_LOAD_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "load", label: "Def Load", accessor: r => r.load, display: r => `${r.load.toFixed(2)}x` },
  {
    key: "oppfg", label: "Real Contested Opp FG%",
    accessor: r => r.realContested ? r.realContested.fgPct : null,
    display: r => r.realContested === null
      ? `Not enough contested volume yet<br><span class="hint" style="margin:0">was ${formatPct(r.oppFgPct)} any-tag</span>`
      : `${formatPct(r.realContested.fgPct)}<br><span class="hint" style="margin:0">${fmtCount(r.realContested.made)}/${fmtCount(r.realContested.attempts)} medium/heavy · was ${formatPct(r.oppFgPct)} any-tag</span>`,
  },
  { key: "defrtg", label: "Def Rating/G", accessor: r => r.defRtg, display: r => r.defRtg.toFixed(1) },
  {
    key: "xpa", label: "Pts Allowed Under Exp",
    accessor: r => r.pointsAllowedUnderExpected,
    display: r => r.pointsAllowedUnderExpected === null ? "—" : `${r.pointsAllowedUnderExpected >= 0 ? "+" : ""}${r.pointsAllowedUnderExpected.toFixed(1)}`,
  },
  { key: "gotbeat", label: "Got Beat Rate", accessor: r => gotBeatRate(r.gotBeat), display: r => gotBeatText(r.gotBeat) },
  { key: "read", label: "Read", accessor: r => r.sentence },
  { key: "halfcourt", label: "Half-Court Opp FG%", accessor: r => r.halfCourt ? r.halfCourt.fgPct : null,
    display: r => r.halfCourt ? `${formatPct(r.halfCourt.fgPct)}<br><span class="hint" style="margin:0">${fmtCount(r.halfCourt.made)}/${fmtCount(r.halfCourt.attempts)} with the defense set</span>` : "-",
    tooltip: "Opp FG% on shots this player defended in the half court only, leaving out shots within 8 seconds of a turnover or steal, when a defender often had no chance to get back. Lower is better." },
];

// Opp FG% in the half court: every tagged shot against this player except transition shots (within 8 seconds of a turnover or steal).
// A double team splits the shot, as everywhere else.
function computeHalfCourtOppFg(playerId) {
  let made = 0, attempts = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      if (!(ev.defenderIds || []).includes(playerId) || isTransition(game, ev)) return;
      attempts += defenderShare(ev);
      if (ev.made !== false) made += defenderShare(ev);
    });
  });
  if (attempts < REAL_CONTESTED_MIN_FGA) return null;
  return { made, attempts, fgPct: pct(made, attempts) };
}

let defensiveLoadPanelSort = { key: "load", dir: "desc" };

function renderDefensiveLoadPanel() {
  const headerRow = document.getElementById("defensiveLoadPanelHeaderRow");
  const body = document.getElementById("defensiveLoadPanelBody");
  if (!body) return;
  renderSortableHeader(headerRow, DEFENSIVE_LOAD_COLUMNS, defensiveLoadPanelSort, renderDefensiveLoadPanel);
  const rows = computeDefensiveLoadPanelRows();
  if (rows.length === 0) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    body.innerHTML = `<tr><td colspan="7" class="empty-state">Nobody has enough tagged defensive volume yet (needs ${DEFENSIVE_LOAD_MIN_SHARE}+ expected tagged possessions across enough games).</td></tr>`;
    return;
  }
  const sortCol = DEFENSIVE_LOAD_COLUMNS.find(c => c.key === defensiveLoadPanelSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), defensiveLoadPanelSort.dir));
  const oppFgCell = r => r.realContested === null
    ? `Not enough contested volume yet<br><span class="hint" style="margin:0">was ${formatPct(r.oppFgPct)} any-tag</span>`
    : `${formatPct(r.realContested.fgPct)}<br><span class="hint" style="margin:0">${fmtCount(r.realContested.made)}/${fmtCount(r.realContested.attempts)} medium/heavy · was ${formatPct(r.oppFgPct)} any-tag</span>`;
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  body.innerHTML = rows.map(r => `<tr>
    <td><button type="button" class="icon-btn defload-player-btn" data-player-id="${escapeHtml(r.player.id)}" style="padding:0;font-weight:700;color:var(--accent)">${escapeHtml(r.player.name)}</button></td>
    <td>${r.load.toFixed(2)}x</td>
    <td>${oppFgCell(r)}</td>
    <td>${r.defRtg.toFixed(1)}</td>
    <td>${r.pointsAllowedUnderExpected === null ? "—" : `${r.pointsAllowedUnderExpected >= 0 ? "+" : ""}${r.pointsAllowedUnderExpected.toFixed(1)}`}</td>
    <td>${gotBeatText(r.gotBeat)}</td>
    <td>${escapeHtml(r.sentence)}</td>
  </tr>`).join("");
  body.querySelectorAll(".defload-player-btn").forEach(btn => {
    btn.addEventListener("click", () => openPlayerDetail(btn.dataset.playerId));
  });
}

const CONTEST_ENGAGEMENT_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "engagement", label: "Engagement Rate", accessor: r => r.dist.engagementRate, display: r => r.dist.engagementRate === null ? "—" : formatPct(r.dist.engagementRate) },
  { key: "beat", label: "Got Beat", accessor: r => r.dist.counts.beat },
  { key: "light", label: "Light", accessor: r => r.dist.counts.light },
  { key: "medium", label: "Medium", accessor: r => r.dist.counts.medium },
  { key: "heavy", label: "Heavy", accessor: r => r.dist.counts.heavy },
  { key: "contested", label: "Real Contested Opp FG%", accessor: r => r.realContested ? r.realContested.fgPct : null, display: r => r.realContested === null ? "—" : formatPct(r.realContested.fgPct) },
];

let contestEngagementSort = { key: "engagement", dir: "desc" };

function computeContestEngagementRows() {
  return state.players.map(player => {
    const dist = computeContestLevelDistribution(player.id);
    if (dist.tagged === 0) return null;
    return { player, dist, realContested: computeRealContestedDefense(player.id) };
  }).filter(Boolean);
}

function renderContestEngagementPanel() {
  const headerRow = document.getElementById("contestEngagementHeaderRow");
  const body = document.getElementById("contestEngagementBody");
  const sanityWrap = document.getElementById("contestLevelSanityCheck");
  if (!body) return;
  if (sanityWrap) {
    const split = computeContestLevelFgSplit();
    sanityWrap.innerHTML = ["none", "beat", "light", "medium", "heavy"].map(k =>
      `<span class="legend-item">${contestLevelLabel(k)}: ${formatPct(split[k].fgPct)}<span class="hint" style="margin:0"> (${split[k].m}/${split[k].a})</span></span>`
    ).join("");
  }
  renderSortableHeader(headerRow, CONTEST_ENGAGEMENT_COLUMNS, contestEngagementSort, renderContestEngagementPanel);
  const rows = computeContestEngagementRows();
  if (rows.length === 0) {
    body.innerHTML = `<tr><td colspan="7" class="empty-state">Nobody has a tagged defensive assignment with a contest level yet.</td></tr>`;
    return;
  }
  const sortCol = CONTEST_ENGAGEMENT_COLUMNS.find(c => c.key === contestEngagementSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), contestEngagementSort.dir));
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  body.innerHTML = rows.map(r => `<tr>
    <td><button type="button" class="icon-btn" data-contest-eng-player="${escapeHtml(r.player.id)}" style="padding:0;font-weight:700;color:var(--accent)">${escapeHtml(r.player.name)}</button></td>
    <td>${r.dist.engagementRate === null ? `—<br><span class="hint" style="margin:0">needs ${CONTEST_ENGAGEMENT_MIN_TAGGED}+ tagged</span>` : formatPct(r.dist.engagementRate)}</td>
    <td>${r.dist.counts.beat}</td>
    <td>${r.dist.counts.light}</td>
    <td>${r.dist.counts.medium}</td>
    <td>${r.dist.counts.heavy}</td>
    <td>${r.realContested === null ? "—" : formatPct(r.realContested.fgPct)}</td>
  </tr>`).join("");
  body.querySelectorAll("[data-contest-eng-player]").forEach(btn => {
    btn.addEventListener("click", () => openPlayerDetail(btn.dataset.contestEngPlayer));
  });
}

const SHOOTER_QUALITY_DEF_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "n", label: "Shots", accessor: r => r.adj.n },
  { key: "shooterq", label: "Shooter Quality Faced (TS%)", accessor: r => r.adj.shooterQualityFaced, display: r => formatPct(r.adj.shooterQualityFaced) },
  { key: "realfg", label: "Real Contested Opp FG%", accessor: r => r.adj.realContestedFgPct, display: r => formatPct(r.adj.realContestedFgPct) },
  { key: "dae", label: "Defense Above Expected", accessor: r => r.adj.defenseAboveExpected, display: r => `${r.adj.defenseAboveExpected >= 0 ? "+" : ""}${r.adj.defenseAboveExpected.toFixed(1)}` },
  { key: "gotbeat", label: "Got Beat Rate", accessor: r => gotBeatRate(r.gotBeat), display: r => gotBeatText(r.gotBeat) },
];

let shooterQualityDefSort = { key: "dae", dir: "desc" };

function computeShooterQualityDefRows() {
  const qualityMap = {};
  state.players.forEach(p => { qualityMap[p.id] = computeShooterQualityBaseline(p.id); });
  return state.players.map(player => {
    const adj = computeShooterQualityAdjustedDefense(player.id, qualityMap);
    return adj ? { player, adj, gotBeat: computeGotBeat(player.id) } : null;
  }).filter(Boolean);
}

function renderShooterQualityDefPanel() {
  const headerRow = document.getElementById("shooterQualityDefHeaderRow");
  const body = document.getElementById("shooterQualityDefBody");
  const gateEl = document.getElementById("shooterQualityGateStatus");
  if (!body) return;
  if (gateEl) {
    const gate = computeShooterQualityGateStatus();
    gateEl.textContent = `${gate.ready} of ${gate.total} players with any shots logged have the spec's recommended ${SHOOTER_QUALITY_GATE_FGA}+ tagged attempts for a trustworthy quality baseline: read direction here, not magnitude.`;
  }
  renderSortableHeader(headerRow, SHOOTER_QUALITY_DEF_COLUMNS, shooterQualityDefSort, renderShooterQualityDefPanel);
  const rows = computeShooterQualityDefRows();
  if (rows.length === 0) {
    body.innerHTML = `<tr><td colspan="6" class="empty-state">Nobody has enough real-contested defensive volume yet.</td></tr>`;
    return;
  }
  const sortCol = SHOOTER_QUALITY_DEF_COLUMNS.find(c => c.key === shooterQualityDefSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), shooterQualityDefSort.dir));
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  body.innerHTML = rows.map(r => `<tr>
    <td>${playerLink(r.player.id, r.player.name)}</td>
    <td>${r.adj.n}</td>
    <td>${formatPct(r.adj.shooterQualityFaced)}</td>
    <td>${formatPct(r.adj.realContestedFgPct)}</td>
    <td>${r.adj.defenseAboveExpected >= 0 ? "+" : ""}${r.adj.defenseAboveExpected.toFixed(1)}</td>
    <td>${gotBeatText(r.gotBeat)}</td>
  </tr>`).join("");
}

const DEFENDER_QUALITY_OFF_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "n", label: "Shots", accessor: r => r.adj.n },
  { key: "ownfg", label: "Own Real Contested FG%", accessor: r => r.adj.ownFgPct, display: r => formatPct(r.adj.ownFgPct) },
  { key: "defq", label: "Defender Quality Faced", accessor: r => r.adj.defenderQualityFaced, display: r => formatPct(r.adj.defenderQualityFaced) },
  { key: "oae", label: "Offense Above Expected", accessor: r => r.adj.offenseAboveExpected, display: r => `${r.adj.offenseAboveExpected >= 0 ? "+" : ""}${r.adj.offenseAboveExpected.toFixed(1)}` },
];

let defenderQualityOffSort = { key: "oae", dir: "desc" };

function computeDefenderQualityOffRows() {
  const defenseMap = {};
  state.players.forEach(p => { defenseMap[p.id] = computeRealContestedDefense(p.id); });
  return state.players.map(player => {
    const adj = computeDefenderQualityAdjustedOffense(player.id, defenseMap);
    return adj ? { player, adj } : null;
  }).filter(Boolean);
}

function renderDefenderQualityOffPanel() {
  const headerRow = document.getElementById("defenderQualityOffHeaderRow");
  const body = document.getElementById("defenderQualityOffBody");
  const gateEl = document.getElementById("defenderQualityGateStatus");
  if (!body) return;
  if (gateEl) {
    const gate = computeDefenderQualityGateStatus();
    gateEl.textContent = `${gate.ready} of ${gate.total} defenders with real-contested volume have the spec's recommended ${DEFENDER_QUALITY_GATE_FGA}+ threshold for a trustworthy quality baseline: read direction here, not magnitude.`;
  }
  renderSortableHeader(headerRow, DEFENDER_QUALITY_OFF_COLUMNS, defenderQualityOffSort, renderDefenderQualityOffPanel);
  const rows = computeDefenderQualityOffRows();
  if (rows.length === 0) {
    body.innerHTML = `<tr><td colspan="5" class="empty-state">Nobody has enough real-contested offensive volume yet.</td></tr>`;
    return;
  }
  const sortCol = DEFENDER_QUALITY_OFF_COLUMNS.find(c => c.key === defenderQualityOffSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), defenderQualityOffSort.dir));
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  body.innerHTML = rows.map(r => `<tr>
    <td>${playerLink(r.player.id, r.player.name)}</td>
    <td>${r.adj.n}</td>
    <td>${formatPct(r.adj.ownFgPct)}</td>
    <td>${formatPct(r.adj.defenderQualityFaced)}</td>
    <td>${r.adj.offenseAboveExpected >= 0 ? "+" : ""}${r.adj.offenseAboveExpected.toFixed(1)}</td>
  </tr>`).join("");
}

function computeCloseGameShooting() {
  const closeGames = state.games.filter(g => {
    if (!isQualifyingGame(g)) return false;
    return Math.abs(teamScore(g, g.teamA) - teamScore(g, g.teamB)) <= clutchMarginThreshold();
  });
  const totals = {}; // playerId -> { pts, fga, fta, gp }
  closeGames.forEach(game => {
    [...game.teamA, ...game.teamB].forEach(playerId => {
      const sh = shootingStats(game, playerId);
      if (sh.fga + sh.fta === 0) return;
      const s = getOrCreatePlayerStats(game, playerId);
      const t = totals[playerId] = totals[playerId] || { pts: 0, fga: 0, fta: 0, gp: 0 };
      t.pts += s.pts;
      t.fga += sh.fga;
      t.fta += sh.fta;
      t.gp++;
    });
  });
  return Object.entries(totals)
    .map(([playerId, v]) => ({
      player: state.players.find(p => p.id === playerId),
      gp: v.gp,
      attempts: v.fga + v.fta,
      ts: trueShootingPct(v.pts, v.fga, v.fta)
    }))
    .filter(r => r.player && r.ts !== null);
}

const CLOSE_GAME_SHOOTING_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "gp", label: "Close Games", accessor: r => r.gp },
  { key: "attempts", label: "FGA+FTA", accessor: r => r.attempts },
  { key: "ts", label: "TS%", accessor: r => r.ts }
];

let closeGameShootingSort = { key: "ts", dir: "desc" };

function renderCloseGameShootingPanel() {
  const headerRow = document.getElementById("closeGameShootingHeaderRow");
  if (!headerRow) return;
  renderSortableHeader(headerRow, CLOSE_GAME_SHOOTING_COLUMNS, closeGameShootingSort, renderCloseGameShootingPanel);
  const body = document.getElementById("closeGameShootingBody");
  const rows = computeCloseGameShooting();
  const sortCol = CLOSE_GAME_SHOOTING_COLUMNS.find(c => c.key === closeGameShootingSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), closeGameShootingSort.dir));
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.length === 0
    ? `<tr><td colspan="4" class="empty-state">No games decided by ${clutchMarginThreshold()} points or fewer yet.</td></tr>`
    : rows.map(r => `<tr><td>${playerLink(r.player.id, r.player.name)}</td><td>${r.gp}</td><td>${r.attempts}</td><td>${formatPct(r.ts)}</td></tr>`).join("");
}

function computeCloseGameDefense() {
  const closeGames = state.games.filter(g => {
    if (!isQualifyingGame(g)) return false;
    return Math.abs(teamScore(g, g.teamA) - teamScore(g, g.teamB)) <= clutchMarginThreshold();
  });
  const totals = {}; // playerId -> { timesBeaten, stops, gp }
  closeGames.forEach(game => {
    [...game.teamA, ...game.teamB].forEach(playerId => {
      // Shots off a beaten defender are a breakdown, not defending done, so they are left out here (same as Defensive Load).
      const against = game.scoringEvents.filter(ev => (ev.defenderIds || []).includes(playerId) && ev.contestLevel !== "beat");
      const timesBeaten = against.filter(ev => ev.made !== false).reduce((n, ev) => n + defenderShare(ev), 0);
      const stops = against.reduce((n, ev) => n + defenderShare(ev), 0) - timesBeaten;
      if (timesBeaten + stops === 0) return;
      const t = totals[playerId] = totals[playerId] || { timesBeaten: 0, stops: 0, gp: 0 };
      t.timesBeaten += timesBeaten;
      t.stops += stops;
      t.gp++;
    });
  });
  return Object.entries(totals)
    .map(([playerId, v]) => ({
      player: state.players.find(p => p.id === playerId),
      gp: v.gp,
      attempts: v.timesBeaten + v.stops,
      oppFgPct: pct(v.timesBeaten, v.timesBeaten + v.stops)
    }))
    .filter(r => r.player && r.oppFgPct !== null);
}

const CLOSE_GAME_DEFENSE_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "gp", label: "Close Games", accessor: r => r.gp },
  { key: "attempts", label: "Shots Defended", accessor: r => r.attempts },
  { key: "oppfg", label: "Opp FG%", accessor: r => r.oppFgPct }
];

let closeGameDefenseSort = { key: "oppfg", dir: "asc" };

function renderCloseGameDefensePanel() {
  const headerRow = document.getElementById("closeGameDefenseHeaderRow");
  if (!headerRow) return;
  renderSortableHeader(headerRow, CLOSE_GAME_DEFENSE_COLUMNS, closeGameDefenseSort, renderCloseGameDefensePanel);
  const body = document.getElementById("closeGameDefenseBody");
  const rows = computeCloseGameDefense();
  const sortCol = CLOSE_GAME_DEFENSE_COLUMNS.find(c => c.key === closeGameDefenseSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), closeGameDefenseSort.dir));
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.length === 0
    ? `<tr><td colspan="4" class="empty-state">No games decided by ${clutchMarginThreshold()} points or fewer yet.</td></tr>`
    : rows.map(r => `<tr><td>${playerLink(r.player.id, r.player.name)}</td><td>${r.gp}</td><td>${r.attempts}</td><td>${formatPct(r.oppFgPct)}</td></tr>`).join("");
}

function computeIndividualGamePerformances() {
  const rows = [];
  state.games.filter(g => isQualifyingGame(g) && !g.stoppedEarly).forEach(game => {
    [...game.teamA, ...game.teamB].forEach(playerId => {
      const player = state.players.find(p => p.id === playerId);
      if (!player) return;
      const s = getOrCreatePlayerStats(game, playerId);
      const sh = shootingStats(game, playerId);
      const def = gameDefenseStats(game, playerId);
      const offRtg = offensiveRating(s, sh);
      const defRtg = defensiveRating(s, def);
      rows.push({ player, game, pts: s.pts, offRtg, defRtg, twoWay: offRtg + defRtg });
    });
  });
  return rows;
}

const INDIVIDUAL_GAMES_MODES = {
  twoway: { label: "Overall", valueOf: r => r.twoWay, unit: "Two-Way" },
  offense: { label: "Offense", valueOf: r => r.offRtg, unit: "Off Rating" },
  defense: { label: "Defense", valueOf: r => r.defRtg, unit: "Def Rating" },
};

let individualGamesMode = "twoway";

function renderIndividualGamePerformances() {
  const wrap = document.getElementById("individualGamePerformances");
  if (!wrap) return;
  const rows = computeIndividualGamePerformances();
  if (rows.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No games logged yet.</p>';
    return;
  }
  const mode = INDIVIDUAL_GAMES_MODES[individualGamesMode];
  const sorted = [...rows].sort((a, b) => mode.valueOf(b) - mode.valueOf(a));
  // Capped so best/worst never overlap on a thin season — with few enough rows, showing the same
  // handful of games in both lists (just reversed) would read as a bug, not a real result.
  const n = Math.min(10, Math.max(1, Math.floor(sorted.length / 2)));
  const best = sorted.slice(0, n);
  const worst = sorted.slice(-n).reverse();
  const li = r => {
    const val = mode.valueOf(r);
    return `
    <li>
      <span class="award-standings-name"><button type="button" class="icon-btn indiv-game-player-btn" data-player-id="${escapeHtml(r.player.id)}" style="padding:0;font-weight:700;color:var(--accent)">${escapeHtml(r.player.name)}</button> <button type="button" class="icon-btn indiv-game-date-btn" data-game-id="${escapeHtml(r.game.id)}" style="padding:0;font-weight:600;color:var(--accent)">(${escapeHtml(formatDateDisplay(r.game.date))})</button></span>
      <span>${val >= 0 ? "+" : ""}${val.toFixed(1)} ${mode.unit} <span class="hint" style="margin:0">(${r.pts} pts)</span></span>
    </li>
  `;
  };
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <div class="button-row" style="margin-bottom:10px">
      ${Object.entries(INDIVIDUAL_GAMES_MODES).map(([key, m]) =>
        `<button type="button" class="secondary-btn indiv-games-mode-btn${key === individualGamesMode ? " selected" : ""}" data-mode="${key}">${m.label}</button>`
      ).join("")}
    </div>
    <div class="award-standings-wrap">
      <div class="award-standings-col">
        <h4 class="award-standings-heading">Best</h4>
        <ol class="award-standings">${best.map(li).join("")}</ol>
      </div>
      <div class="award-standings-col">
        <h4 class="award-standings-heading">Roughest</h4>
        <ol class="award-standings">${worst.map(li).join("")}</ol>
      </div>
    </div>
  `;
  wrap.querySelectorAll(".indiv-games-mode-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      individualGamesMode = btn.dataset.mode;
      renderIndividualGamePerformances();
    });
  });
  wrap.querySelectorAll(".indiv-game-player-btn").forEach(btn => {
    btn.addEventListener("click", () => openPlayerDetail(btn.dataset.playerId));
  });
  wrap.querySelectorAll(".indiv-game-date-btn").forEach(btn => {
    btn.addEventListener("click", () => openGame(btn.dataset.gameId));
  });
}

const AWARD_LABELS = {
  mvp: "MVP", "best-player": "Best Player", dpoy: "Defensive Player of the Year", clutch: "Clutch",
  "mip-season": "Most Improved (Season)", "mip-yoy": "Most Improved (Year-over-Year)",
  teammate: "Best Teammate", "first-team": "First Team", "second-team": "Second Team",
  "best-duo": "Best Duo", "worst-duo": "Worst Duo"
};

const AWARD_STAT_KEYS = {
  mvp: "twoWayTotal", "best-player": "twoWay", dpoy: "defRating", clutch: "closeGameTs",
  "mip-season": "trend", "mip-yoy": null, teammate: "teammateLift",
  "first-team": "twoWay", "second-team": "twoWay", "best-duo": null, "worst-duo": null
};

const AWARD_IS_DUO = new Set(["best-duo", "worst-duo"]);

const MANUAL_AWARD_RESULTS = [
  { season: 2026, key: "mvp", label: "MVP", winners: ["ben"], statKey: "twoWayTotal", votedStandings: [
    { slug: "ben", name: "Ben", points: 18 }, { slug: "adam", name: "Adam", points: 11 },
    { slug: "phillip", name: "Phillip", points: 7 }, { slug: "reilly", name: "Reilly", points: 6 },
    { slug: "zach", name: "Zach", points: 5 }, { slug: "evan", name: "Evan", points: 1 }
  ] },
  { season: 2026, key: "best-player", label: "Best Player", winners: ["phillip"], statKey: "twoWay", votedStandings: [
    { slug: "phillip", name: "Phillip", points: 21 }, { slug: "ben", name: "Ben", points: 7 },
    { slug: "logan-hoskins", name: "Logan H", points: 6 }, { slug: "adam", name: "Adam", points: 4 },
    { slug: "evan", name: "Evan", points: 4 }, { slug: "reilly", name: "Reilly", points: 3 },
    { slug: "sean", name: "Sean", points: 2 }, { slug: "kayla", name: "Kayla", points: 1 }
  ] },
  { season: 2026, key: "dpoy", label: "Defensive Player of the Year", winners: ["adam"], statKey: "defRating", votedStandings: [
    { slug: "adam", name: "Adam", points: 9 }, { slug: "jason", name: "Jason", points: 9 },
    { slug: "phillip", name: "Phillip", points: 6 }, { slug: "ben", name: "Ben", points: 4 },
    { slug: "logan-hoskins", name: "Logan H", points: 3 }, { slug: "sean", name: "Sean", points: 3 },
    { slug: "g-ian", name: "Ian", points: 2 }, { slug: "reilly", name: "Reilly", points: 2 },
    { slug: "will", name: "Will", points: 2 }, { slug: "evan", name: "Evan", points: 1 },
    { slug: "zach", name: "Zach", points: 1 }
  ] },
  { season: 2026, key: "clutch", label: "Clutch", winners: ["zach"], statKey: "closeGameTs", votedStandings: [
    { slug: "phillip", name: "Phillip", points: 7 }, { slug: "zach", name: "Zach", points: 7 },
    { slug: "adam", name: "Adam", points: 5 }, { slug: "evan", name: "Evan", points: 5 },
    { slug: "alex", name: "Alex", points: 4 }, { slug: "reilly", name: "Reilly", points: 4 },
    { slug: "ben", name: "Ben", points: 3 }, { slug: "viraj", name: "Viraj", points: 1 }
  ] },
  { season: 2026, key: "mip-season", label: "Most Improved (Season)", winners: ["zach"], statKey: "trend", votedStandings: [
    { slug: "zach", name: "Zach", points: 19 }, { slug: "ben", name: "Ben", points: 7 },
    { slug: "alex", name: "Alex", points: 4 }, { slug: "evan", name: "Evan", points: 4 },
    { slug: "g-lukas", name: "Lukas", points: 4 }, { slug: "adam", name: "Adam", points: 2 },
    { slug: "jason", name: "Jason", points: 2 }
  ] },
  { season: 2026, key: "mip-yoy", label: "Most Improved (Year-over-Year)", winners: ["zach"], statKey: null, votedStandings: [
    { slug: "zach", name: "Zach", points: 9 }, { slug: "ben", name: "Ben", points: 6 },
    { slug: "adam", name: "Adam", points: 5 }, { slug: "alex", name: "Alex", points: 3 },
    { slug: "jason", name: "Jason", points: 3 }, { slug: "viraj", name: "Viraj", points: 3 },
    { slug: "logan-watson", name: "Logan W", points: 2 }, { slug: "ryder", name: "Ryder", points: 2 },
    { slug: "sean", name: "Sean", points: 2 }, { slug: "evan", name: "Evan", points: 1 }
  ] },
  { season: 2026, key: "teammate", label: "Best Teammate", winners: ["ben"], statKey: "teammateLift", votedStandings: [
    { slug: "ben", name: "Ben", points: 10 }, { slug: "reilly", name: "Reilly", points: 6 },
    { slug: "sean", name: "Sean", points: 6 }, { slug: "evan", name: "Evan", points: 4 },
    { slug: "jason", name: "Jason", points: 4 }, { slug: "adam", name: "Adam", points: 3 },
    { slug: "logan-hoskins", name: "Logan H", points: 3 }, { slug: "phillip", name: "Phillip", points: 2 },
    { slug: "alex", name: "Alex", points: 1 }, { slug: "g-ian", name: "Ian", points: 1 },
    { slug: "will", name: "Will", points: 1 }, { slug: "zach", name: "Zach", points: 1 }
  ] },
  { season: 2026, key: "first-team", label: "First Team", winners: ["phillip", "ben", "sean"], statKey: "twoWay", votedStandings: [
    { slug: "phillip", name: "Phillip", points: 29 }, { slug: "ben", name: "Ben", points: 22 },
    { slug: "sean", name: "Sean", points: 13 }, { slug: "adam", name: "Adam", points: 12 },
    { slug: "reilly", name: "Reilly", points: 10 }, { slug: "evan", name: "Evan", points: 9 },
    { slug: "logan-hoskins", name: "Logan H", points: 7 }, { slug: "zach", name: "Zach", points: 3 }
  ] },
  { season: 2026, key: "second-team", label: "Second Team", winners: ["adam", "reilly", "evan"], statKey: "twoWay", votedStandings: [
    { slug: "phillip", name: "Phillip", points: 29 }, { slug: "ben", name: "Ben", points: 22 },
    { slug: "sean", name: "Sean", points: 13 }, { slug: "adam", name: "Adam", points: 12 },
    { slug: "reilly", name: "Reilly", points: 10 }, { slug: "evan", name: "Evan", points: 9 },
    { slug: "logan-hoskins", name: "Logan H", points: 7 }, { slug: "zach", name: "Zach", points: 3 }
  ] },
  { season: 2026, key: "best-duo", label: "Best Duo", winners: ["phillip", "ben"], statKey: null, isDuo: true, votedStandings: [
    { slug: "ben|phillip", name: "Ben + Phillip", points: 3 }, { slug: "alex|kayla", name: "Alex + Kayla", points: 1 },
    { slug: "alex|viraj", name: "Alex + Viraj", points: 1 }
  ] },
  { season: 2026, key: "worst-duo", label: "Worst Duo", winners: ["phillip", "viraj"], statKey: null, isDuo: true, votedStandings: [
    { slug: "phillip|viraj", name: "Phillip + Viraj", points: 4 }, { slug: "adam|zach", name: "Adam + Zach", points: 1 },
    { slug: "alex|viraj", name: "Alex + Viraj", points: 1 }
  ] }
];

function computeAllAwardResults() {
  const imported = [];
  if (typeof POOLEAN_SEASONS !== "undefined") {
    Object.keys(POOLEAN_SEASONS).forEach(year => {
      (POOLEAN_SEASONS[year].awards || []).forEach(a => imported.push({
        season: Number(year), key: a.key, label: AWARD_LABELS[a.key] || a.key,
        winners: a.winners, statKey: AWARD_STAT_KEYS[a.key] ?? null,
        isDuo: AWARD_IS_DUO.has(a.key), votedStandings: a.votedStandings
      }));
    });
  }
  const importedSeasons = new Set(imported.map(a => a.season));
  const manual = MANUAL_AWARD_RESULTS.filter(a => !importedSeasons.has(a.season));
  return [...manual, ...imported];
}

const ALL_AWARD_RESULTS = computeAllAwardResults();

let AWARD_RESULTS = ALL_AWARD_RESULTS;

function computeAwardStandings() {
  const board = computeLeaderboard().filter(r => r.gp > 0);
  const teammateLift = state.players.map(p => {
    const lifts = [];
    state.players.forEach(other => {
      if (other.id === p.id) return;
      const synergy = computeTeammateSynergy(other.id).find(s => s.teammate.id === p.id);
      if (synergy && synergy.with.gp > 0 && synergy.without.gp > 0) lifts.push(synergy.with.twoWayPer25 - synergy.without.twoWayPer25);
    });
    if (lifts.length === 0) return null;
    const avg = lifts.reduce((a, b) => a + b, 0) / lifts.length;
    return { player: p, value: avg, display: `${avg >= 0 ? "+" : ""}${avg.toFixed(1)} Two-Way/G avg lift (${lifts.length} teammate${lifts.length === 1 ? "" : "s"})` };
  }).filter(Boolean).sort((a, b) => b.value - a.value);

  return {
    twoWay: [...board].sort((a, b) => b.twoWayPer25 - a.twoWayPer25)
      .map(r => ({ player: r.player, value: r.twoWayPer25, display: `${r.twoWayPer25.toFixed(1)} Two-Way/G` })),
    twoWayTotal: [...board].sort((a, b) => b.twoWayTotal - a.twoWayTotal)
      .map(r => ({ player: r.player, value: r.twoWayTotal, display: `${r.twoWayTotal.toFixed(1)} Two-Way (season)` })),
    defRating: [...board].sort((a, b) => defensiveRating(b.rate, b.rateDefense) - defensiveRating(a.rate, a.rateDefense))
      .map(r => ({ player: r.player, value: defensiveRating(r.rate, r.rateDefense), display: `${defensiveRating(r.rate, r.rateDefense).toFixed(1)} Def Rating/G` })),
    gwb: computeGameWinningBuckets()
      .map(r => ({ player: r.player, value: r.count, display: `${r.count} game-winning bucket${r.count === 1 ? "" : "s"}` })),
    closeGameTs: [...computeCloseGameShooting()].sort((a, b) => b.ts - a.ts)
      .map(r => ({ player: r.player, value: r.ts, display: `${r.ts}% TS in close games (${r.gp} game${r.gp === 1 ? "" : "s"}, ${r.attempts} att)` })),
    trend: [...board].sort((a, b) => b.last5TwoWayPer25 - a.last5TwoWayPer25)
      .map(r => ({ player: r.player, value: r.last5TwoWayPer25, display: `Last 5: ${r.last5Trend} ${r.last5TwoWayPer25.toFixed(1)} vs. season ${r.twoWayPer25.toFixed(1)} Two-Way/G` })),
    teammateLift
  };
}

const AWARD_NOT_FOUND_TEXT = {
  gwb: "0 game-winning buckets this season",
  closeGameTs: "No games decided by 5 points or fewer yet",
  teammateLift: "Not enough With/Without games logged yet"
};

const AWARD_ICONS = {
  mvp: "🏆", "best-player": "🛡️", dpoy: "🧱", clutch: "🧊", "mip-season": "📈", "mip-yoy": "📊",
  teammate: "🤝", "first-team": "⭐", "second-team": "🥈", "best-duo": "🔥", "worst-duo": "🥴"
};

const AWARD_ICON_KEYS = {
  mvp: "trophy", "best-player": "shield", dpoy: "wall", clutch: "gem", "mip-season": "trendingUp",
  "mip-yoy": "chart", teammate: "link", "first-team": "star", "second-team": "medal",
  "best-duo": "flame", "worst-duo": "sadface"
};

function awardIconSvg(key) { return icon(AWARD_ICON_KEYS[key] || "trophy"); }

const AWARD_TIER = {
  mvp: 1, "best-player": 1,
  "mip-season": 2, "mip-yoy": 2, dpoy: 2, "first-team": 2,
  "best-duo": 3, "second-team": 3, teammate: 3, clutch: 3,
  "worst-duo": null
};

const AWARD_TIER_COLOR = { 1: "gold", 2: "silver", 3: "bronze" };

const AWARD_PLACEMENT_LABEL = { 1: "Runner-up", 2: "Honorable mention" };

function computePlayerAwardBadges(playerId) {
  return [...ALL_AWARD_RESULTS].sort((a, b) => b.season - a.season).map(award => {
    const isWinner = award.winners.includes(playerId);
    let placementIndex = isWinner ? 0 : -1;
    if (!isWinner) {
      placementIndex = award.votedStandings.findIndex(entry => entry.slug.split("|").includes(playerId));
      if (placementIndex < 1 || placementIndex > 2) return null; // only 2nd/3rd count as a placement badge
    }
    // The duo this placement belongs to: the winning pair for a win, otherwise whichever
    // votedStandings pair this player's own placement came from.
    const pairSlugs = award.isDuo
      ? (isWinner ? award.winners : award.votedStandings[placementIndex].slug.split("|"))
      : null;
    const partnerId = pairSlugs ? pairSlugs.find(id => id !== playerId) || null : null;
    return {
      key: award.key, label: award.label, icon: AWARD_ICONS[award.key] || "🏅", iconSvg: awardIconSvg(award.key), season: award.season,
      isWinner, tier: AWARD_TIER[award.key] || null, color: AWARD_TIER_COLOR[AWARD_TIER[award.key]] || null,
      placementLabel: isWinner ? String(award.season) : `${AWARD_PLACEMENT_LABEL[placementIndex]} ${award.season}`,
      partnerName: partnerId ? poolNameOf(partnerId) : null, partnerId
    };
  }).filter(Boolean);
}

function computePlayerAwardTier(playerId) {
  const wins = ALL_AWARD_RESULTS.filter(a => a.winners.includes(playerId) && AWARD_TIER[a.key]);
  if (wins.length === 0) return null;
  const latest = Math.max(...ALL_AWARD_RESULTS.map(a => a.season));
  const currentWins = wins.filter(a => a.season === latest);
  const pool = currentWins.length > 0 ? currentWins : wins;
  const tier = Math.min(...pool.map(a => AWARD_TIER[a.key]));
  return { tier, color: AWARD_TIER_COLOR[tier], isCurrent: currentWins.length > 0 };
}

let selectedPooleanSeason = null;

function pooleanSeasonList() {
  const years = new Set(ALL_AWARD_RESULTS.map(a => String(a.season)));
  if (typeof POOLEAN_SEASON_LIST !== "undefined") POOLEAN_SEASON_LIST.forEach(y => years.add(String(y)));
  return [...years].sort((a, b) => Number(a) - Number(b));
}

function setPooleanSeason(year) {
  const list = pooleanSeasonList();
  selectedPooleanSeason = list.includes(String(year)) ? String(year) : list[list.length - 1] || null;
  AWARD_RESULTS = ALL_AWARD_RESULTS.filter(a => String(a.season) === selectedPooleanSeason);
  if (typeof POOLEAN_SEASONS === "undefined") return;
  const d = POOLEAN_SEASONS[selectedPooleanSeason];
  // A season with awards but no imported site data leaves these undefined, so every real-data
  // panel shows its normal "no real-site data" empty state instead of another season's numbers.
  window.POOLEAN_RANKINGS = d ? d.rankings : undefined;
  window.POOLEAN_RECORD = d ? d.record : undefined;
  window.POOLEAN_TOGETHER = d ? d.together : undefined;
  window.POOLEAN_AGAINST = d ? d.against : undefined;
  window.POOLEAN_SEASON_CARDS = d ? d.cards : undefined;
  window.POOLEAN_GAMES = d ? d.games : undefined;
  if (d) window.POOLEAN_NAMES = d.names;
  // Power Rankings and Power Ranking vs. Performance read this copy; keep it on the same season.
  PARTY_RANKINGS = d ? d.rankings : [];
}

function computePlayerRealSeasons(playerId) {
  if (typeof POOLEAN_SEASONS === "undefined") return [];
  let prev = null;
  return pooleanSeasonList().map(year => {
    const card = POOLEAN_SEASONS[year]?.cards?.[playerId];
    if (!card) return null;
    const wins = ALL_AWARD_RESULTS.filter(a => String(a.season) === year && a.winners.includes(playerId));
    const row = { year, card, wins, powerDelta: prev ? card.powerPct - prev.powerPct : null, winDelta: prev ? card.winPct - prev.winPct : null };
    prev = card;
    return row;
  }).filter(Boolean);
}

function renderPlayerRealSeasons(playerId) {
  const wrap = document.getElementById("playerRealSeasons");
  if (!wrap) return;
  const rows = computePlayerRealSeasons(playerId);
  if (rows.length === 0) { wrap.innerHTML = '<p class="empty-state">No real-site season cards for this player yet.</p>'; return; }
  const delta = d => d === null ? "" : ` <span class="season-delta ${d > 0 ? "season-delta-up" : d < 0 ? "season-delta-down" : ""}">${Math.round(d) > 0 ? "+" : Math.round(d) === 0 ? "±" : ""}${Math.round(d)}</span>`;
  const body = [...rows].reverse().map(r => `
    <tr>
      <td><strong>${r.year}</strong></td>
      <td>${r.card.w}-${r.card.l}</td>
      <td>${Math.round(r.card.winPct)}%${delta(r.winDelta)}</td>
      <td>${Math.round(r.card.powerPct)}%${delta(r.powerDelta)}</td>
      <td>${r.card.crowns}</td>
      <td>${r.card.bestRank ? ordinal(r.card.bestRank) : "-"}</td>
      <td>${r.wins.length ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px">${r.wins.map(a => `<span title="${escapeHtml(a.label)}" style="display:inline-flex">${awardIconSvg(a.key)}</span>`).join("")}</div>` : "-"}</td>
    </tr>`).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<div class="table-scroll"><table class="matchup-table">
    <thead><tr><th>Season</th><th>Record</th><th>Win %</th><th>Power %</th><th>#1 nights</th><th>Best rank</th><th>Awards won</th></tr></thead>
    <tbody>${body}</tbody></table></div>
    ${rows.length === 1 ? '<p class="hint" style="margin:10px 0 0">Year-over-year changes show up here once a second season is imported.</p>' : ""}`;
}

function computeSeasonRecap() {
  if (typeof POOLEAN_SEASON_CARDS === "undefined") return null;
  // Every real slug (POOLEAN_NAMES), not just this browser's own local roster -- the champion,
  // top power rankings, and biggest mover all need to be right even when whoever they land on
  // isn't in the local roster yet, not silently skip that person and show second-best instead.
  const mvp = AWARD_RESULTS.find(a => a.key === "mvp");
  const champion = mvp ? { slug: mvp.winners[0], name: poolNameOf(mvp.winners[0]) } : null;
  const awardRows = AWARD_RESULTS.map(a => ({
    label: a.label, icon: awardIconSvg(a.key), color: AWARD_TIER_COLOR[AWARD_TIER[a.key]] || null,
    winners: a.winners.map(slug => ({ slug, name: poolNameOf(slug) }))
  }));
  const topPower = Object.entries(POOLEAN_SEASON_CARDS)
    .map(([slug, card]) => ({ slug, name: poolNameOf(slug), card }))
    .sort((a, b) => b.card.powerPct - a.card.powerPct)
    .slice(0, 3);
  // Biggest movers: each player's rank at the very first real party versus their FINAL overall
  // season rank (by season-long power ranking %, POOLEAN_SEASON_CARDS) -- not their last single
  // party's percentile, which is noisy (one good or bad night against a small field can swing it
  // to 0% or 100% on its own). Rank 1 is best either way, so a positive delta means moved up.
  let riser = null, faller = null;
  if (typeof POOLEAN_RANKINGS !== "undefined" && POOLEAN_RANKINGS.length >= 1) {
    const first = POOLEAN_RANKINGS[0];
    const overallRank = Object.fromEntries(
      Object.entries(POOLEAN_SEASON_CARDS).sort((a, b) => b[1].powerPct - a[1].powerPct).map(([slug], i) => [slug, i + 1])
    );
    const fieldSize = Object.keys(POOLEAN_SEASON_CARDS).length;
    Object.keys(POOLEAN_SEASON_CARDS).forEach(slug => {
      const f = first.players.find(x => x.slug === slug);
      const finalRank = overallRank[slug];
      if (!f || !finalRank) return;
      const delta = f.rank - finalRank;
      const entry = { slug, name: poolNameOf(slug), delta, from: f.rank, fromOf: first.players.length, to: finalRank, toOf: fieldSize };
      if (!riser || delta > riser.delta) riser = entry;
      if (!faller || delta < faller.delta) faller = entry;
    });
  }
  return { champion, mvpAward: mvp, awardRows, topPower, riser, faller };
}

function renderSeasonRecap() {
  const wrap = document.getElementById("seasonRecap");
  if (!wrap) return;
  const recap = computeSeasonRecap();
  if (!recap) {
    wrap.innerHTML = '<p class="empty-state">No real-site season data loaded yet.</p>';
    return;
  }
  const championHtml = recap.champion ? `
    <div class="award-marquee">
      <span class="award-marquee-icon">${icon("trophy")}</span>
      <span class="award-marquee-text"><strong>${escapeHtml(recap.champion.name)}</strong><span>Season Champion · ${escapeHtml(recap.mvpAward.label)}</span></span>
    </div>` : "";
  const awardsHtml = recap.awardRows.map(a => `
    <span class="award-badge${a.color ? ` award-badge-${a.color}` : " award-badge-untiered"}">
      <span class="award-badge-icon">${a.icon}</span>
      <span class="award-badge-label">${escapeHtml(a.label)}</span>
      <span class="award-badge-sub">${a.winners.map(w => escapeHtml(w.name)).join(" + ") || "—"}</span>
    </span>`).join("");
  const topPowerHtml = recap.topPower.map((r, i) => `
    <li>${i + 1}. ${poolPlayerLink(r.slug)} <span class="hint" style="margin:0">${r.card.powerPct}% · ${r.card.crowns}× #1</span></li>`).join("");
  const mover = (label, m) => !m ? "" : `<div class="real-partner-tile">
      <span class="real-partner-label">${label}</span>
      ${poolPlayerLink(m.slug)}
      <span class="real-partner-pct">${ordinal(m.from)} of ${m.fromOf} on Day 1 → ${ordinal(m.to)} overall (${m.delta >= 0 ? "+" : ""}${m.delta})</span>
    </div>`;
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    ${championHtml}
    <h4 style="margin:14px 0 8px">Season awards</h4>
    <div class="award-badge-grid">${awardsHtml}</div>
    <h4 style="margin:14px 0 8px">Final power rankings, top 3</h4>
    <ol class="award-standings">${topPowerHtml}</ol>
    <h4 style="margin:14px 0 8px">Biggest movers</h4>
    <div class="real-partner-grid">${mover("Biggest riser", recap.riser)}${mover("Biggest faller", recap.faller)}</div>`;
}

function computePlayerStreaks(playerId) {
  if (typeof POOLEAN_GAMES === "undefined") return null;
  const games = POOLEAN_GAMES.filter(g => g.a.includes(playerId) || g.b.includes(playerId)).sort(byPlayOrder);
  if (games.length === 0) return null;
  let curWin = 0, curLoss = 0, longestWin = 0, longestLoss = 0;
  games.forEach(g => {
    const onA = g.a.includes(playerId);
    const won = (onA && g.w === "A") || (!onA && g.w === "B");
    if (won) { curWin++; curLoss = 0; longestWin = Math.max(longestWin, curWin); }
    else { curLoss++; curWin = 0; longestLoss = Math.max(longestLoss, curLoss); }
  });
  const current = curWin > 0 ? { type: "W", n: curWin } : { type: "L", n: curLoss };
  return { current, longestWin, longestLoss, gp: games.length };
}

function renderPlayerStreaks(playerId) {
  const wrap = document.getElementById("playerStreaks");
  if (!wrap) return;
  const s = computePlayerStreaks(playerId);
  if (!s) { wrap.innerHTML = '<p class="empty-state">No real-site games for this player yet.</p>'; return; }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <div class="league-rank-grid">
      <div class="league-rank-badge${s.current.type === "W" ? " league-rank-top" : ""}"><span class="league-rank-place">${s.current.type === "W" ? icon("flame") : icon("snowflake")} ${s.current.n}</span><span class="league-rank-label">Current ${s.current.type === "W" ? "win" : "losing"} streak</span></div>
      <div class="league-rank-badge"><span class="league-rank-place">${s.longestWin}</span><span class="league-rank-label">Longest win streak</span></div>
      <div class="league-rank-badge"><span class="league-rank-place">${s.longestLoss}</span><span class="league-rank-label">Longest losing streak</span></div>
    </div>`;
}

const RIVALRY_MIN_GP = 5;

function poolNameOf(slug) {
  const p = state.players.find(x => x.id === slug);
  if (p) return p.name;
  return typeof POOLEAN_NAMES !== "undefined" ? POOLEAN_NAMES[slug] || slug : slug;
}

function poolPlayerLink(slug) {
  const p = state.players.find(x => x.id === slug);
  return p ? playerLink(p.id, p.name) : escapeHtml(poolNameOf(slug));
}

function poolKnownSlug(slug) {
  if (state.players.some(p => p.id === slug)) return true;
  return typeof POOLEAN_NAMES !== "undefined" && !!POOLEAN_NAMES[slug];
}

function computeRivalries() {
  if (typeof POOLEAN_TOGETHER === "undefined") return null;
  const pairLabel = key => key.split("|").map(poolNameOf);
  let mostPlayed = null, bestTeam = null, fiercestRivalry = null, mostLopsided = null;
  Object.entries(POOLEAN_TOGETHER).forEach(([key, v]) => {
    if (!poolKnownSlug(key.split("|")[0]) || !poolKnownSlug(key.split("|")[1])) return;
    if (!mostPlayed || v.gp > mostPlayed.gp) mostPlayed = { key, ...v };
    if (v.gp >= RIVALRY_MIN_GP) {
      const winPct = v.w / v.gp;
      if (!bestTeam || winPct > bestTeam.winPct) bestTeam = { key, ...v, winPct };
    }
  });
  Object.entries(POOLEAN_AGAINST).forEach(([key, v]) => {
    const [a, b] = key.split("|");
    if (!poolKnownSlug(a) || !poolKnownSlug(b) || a > b) return; // one direction per pair is enough to compare
    if (v.gp < RIVALRY_MIN_GP) return;
    const dist = Math.abs(v.w / v.gp - 0.5);
    if (!fiercestRivalry || dist < fiercestRivalry.dist) fiercestRivalry = { key, ...v, dist };
    if (!mostLopsided || dist > mostLopsided.dist) mostLopsided = { key, ...v, dist };
  });
  if (!mostPlayed && !bestTeam && !fiercestRivalry && !mostLopsided) return null;
  return { mostPlayed, bestTeam, fiercestRivalry, mostLopsided, pairLabel };
}

function renderRivalries() {
  const wrap = document.getElementById("rivalriesPanel");
  if (!wrap) return;
  const r = computeRivalries();
  if (!r) { wrap.innerHTML = '<p class="empty-state">No real-site pairwise data loaded yet.</p>'; return; }
  const tile = (label, entry, verb) => !entry ? "" : `<div class="real-partner-tile">
      <span class="real-partner-label">${label}</span>
      <span>${escapeHtml(r.pairLabel(entry.key).join(verb))}</span>
      <span class="real-partner-record">${entry.w}-${entry.l}</span>
      <span class="real-partner-pct">${entry.gp} games</span>
    </div>`;
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<div class="real-partner-grid">
    ${tile("Most-played pairing", r.mostPlayed, " & ")}
    ${tile(`Best record together (${RIVALRY_MIN_GP}+ games)`, r.bestTeam, " & ")}
    ${tile(`Fiercest rivalry (${RIVALRY_MIN_GP}+ games)`, r.fiercestRivalry, " vs. ")}
    ${tile(`Most lopsided matchup (${RIVALRY_MIN_GP}+ games)`, r.mostLopsided, " vs. ")}
  </div>`;
}

function computeTeamSizeAdvantagePct() {
  if (typeof POOLEAN_GAMES === "undefined") return 0;
  let biggerWins = 0, total = 0;
  POOLEAN_GAMES.forEach(g => {
    const diff = g.a.length - g.b.length;
    if (diff === 0) return;
    total++;
    if ((diff > 0 && g.w === "A") || (diff < 0 && g.w === "B")) biggerWins++;
  });
  if (total < 8) return 0;
  return ((biggerWins / total) * 100 - 50) * 2;
}

function computeUpsets() {
  if (typeof POOLEAN_GAMES === "undefined" || typeof POOLEAN_RANKINGS === "undefined") return null;
  const rankByDate = Object.fromEntries(POOLEAN_RANKINGS.map(r => [r.date, r.players]));
  const sizeAdvantage = computeTeamSizeAdvantagePct();
  const upsets = [];
  POOLEAN_GAMES.forEach(g => {
    const night = rankByDate[g.date];
    if (!night) return;
    const pctOf = slug => { const p = night.find(x => x.slug === slug); return p ? p.pct : null; };
    const avg = ids => { const vals = ids.map(pctOf).filter(v => v !== null); return vals.length === ids.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null; };
    let aPct = avg(g.a), bPct = avg(g.b);
    if (aPct === null || bPct === null) return;
    // Team-size adjustment: whichever side has more players gets sizeAdvantage points per extra
    // player added to ITS effective percentile for the favorite comparison only -- the real
    // (unadjusted) percentiles are still what gets reported in the result below.
    const sizeDiff = g.a.length - g.b.length;
    const aEff = aPct + Math.max(0, sizeDiff) * sizeAdvantage;
    const bEff = bPct + Math.max(0, -sizeDiff) * sizeAdvantage;
    if (aEff === bEff) return;
    const favorite = aEff > bEff ? "A" : "B";
    if (g.w === favorite) return; // favorite won, not an upset
    const winners = g.w === "A" ? g.a : g.b, losers = g.w === "A" ? g.b : g.a;
    const winPct = g.w === "A" ? aPct : bPct, losePct = g.w === "A" ? bPct : aPct;
    const winEff = g.w === "A" ? aEff : bEff, loseEff = g.w === "A" ? bEff : aEff;
    // Pre-game win odds for the team that actually won, from the same head-to-head model the
    // Matchup Predictor uses -- a more legible "how big an upset was this" number than two raw
    // power-ranking percentiles, since it's already a single probability the winner beat.
    const pred = predictRealMatchup(winners, losers);
    const winOdds = pred ? Math.round(pred.pA * 100) : null;
    upsets.push({ date: g.date, winners, losers, winPct, losePct, winOdds, uneven: sizeDiff !== 0, gap: loseEff - winEff });
  });
  upsets.sort((a, b) => b.gap - a.gap);
  return upsets;
}

function renderUpsetTracker() {
  const wrap = document.getElementById("upsetTracker");
  if (!wrap) return;
  const upsets = computeUpsets();
  if (!upsets) { wrap.innerHTML = '<p class="empty-state">No real-site game/ranking data loaded yet.</p>'; return; }
  if (upsets.length === 0) { wrap.innerHTML = '<p class="empty-state">No upsets: the favorite won every game.</p>'; return; }
  const nameOf = poolPlayerLink;
  const rows = upsets.slice(0, 10).map(u => `
    <tr>
      <td>${escapeHtml(formatDateDisplay(u.date))}</td>
      <td>${u.winners.map(nameOf).join(" & ")}</td>
      <td>${u.losers.map(nameOf).join(" & ")}</td>
      <td>${u.winOdds !== null ? `${u.winOdds}% predicted vs. ${100 - u.winOdds}%` : `${Math.round(u.winPct)}% vs. ${Math.round(u.losePct)}% <span class="hint" style="margin:0">(power ranking, not enough real games yet for predicted odds)</span>`}${u.uneven ? ` <span class="hint" style="margin:0">(uneven teams, size-adjusted)</span>` : ""}</td>
    </tr>`).join("");
  const unevenCount = upsets.filter(u => u.uneven).length;
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<div class="table-scroll"><table class="matchup-table">
    <thead><tr><th>Date</th><th>Won</th><th>Beat (the favorite)</th><th>Predicted odds (winner vs. favorite)</th></tr></thead>
    <tbody>${rows}</tbody></table></div>
    <p class="hint" style="margin:10px 0 0">${upsets.length} upset${upsets.length === 1 ? "" : "s"} total, biggest gap first${unevenCount > 0 ? ` (${unevenCount} on uneven teams, adjusted for the extra player)` : ""}.</p>`;
}

function computePartyRecap(date) {
  if (typeof POOLEAN_GAMES === "undefined") return null;
  const games = POOLEAN_GAMES.filter(g => g.date === date);
  if (games.length === 0) return null;
  const record = {};
  games.forEach(g => {
    [...g.a, ...g.b].forEach(slug => { record[slug] = record[slug] || { w: 0, l: 0 }; });
    g.a.forEach(slug => record[slug][g.w === "A" ? "w" : "l"]++);
    g.b.forEach(slug => record[slug][g.w === "B" ? "w" : "l"]++);
  });
  const standings = Object.entries(record)
    .map(([slug, wl]) => ({ slug, ...wl }))
    .sort((a, b) => (b.w - b.l) - (a.w - a.l) || b.w - a.w);
  const nightUpsets = (computeUpsets() || []).filter(u => u.date === date);
  return { date, games: games.length, standings, upsets: nightUpsets, climber: computeNightClimber(date) };
}

function renderPartyRecap() {
  const select = document.getElementById("partyRecapSelect");
  const wrap = document.getElementById("partyRecap");
  if (!select || !wrap) return;
  if (typeof POOLEAN_GAMES === "undefined") { wrap.innerHTML = '<p class="empty-state">No real-site game data loaded yet.</p>'; return; }
  const dates = [...new Set(POOLEAN_GAMES.map(g => g.date))].sort().reverse();
  // Refilled whenever the header season picker changes, since each season has its own nights.
  if (select.dataset.season !== String(selectedPooleanSeason)) {
    // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
    select.innerHTML = dates.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(formatDateDisplay(d))}</option>`).join("");
    select.dataset.season = String(selectedPooleanSeason);
  }
  if (!select.dataset.wired) {
    select.dataset.wired = "1";
    select.addEventListener("change", renderPartyRecap);
    document.getElementById("downloadPartyRecapBtn")?.addEventListener("click", downloadPartyRecapImage);
    document.getElementById("copyPartyRecapBtn")?.addEventListener("click", copyPartyRecapText);
  }
  const recap = computePartyRecap(select.value || dates[0]);
  if (!recap) { wrap.innerHTML = '<p class="empty-state">No games that night.</p>'; return; }
  const standingsHtml = recap.standings.map(r => `<li>${poolPlayerLink(r.slug)} <span class="hint" style="margin:0">${r.w}-${r.l}</span></li>`).join("");
  const upsetsHtml = recap.upsets.length === 0 ? "" : `<p class="hint" style="margin:10px 0 0">${icon("dice")} ${recap.upsets.length} upset${recap.upsets.length === 1 ? "" : "s"} that night.</p>`;
  const nightMilestones = computeMilestones().filter(m => m.date === recap.date);
  const milestoneHtml = nightMilestones.length ? `<p class="hint" style="margin:6px 0 0">${nightMilestones.map(m => `${m.iconSvg} ${poolPlayerLink(m.slug)} ${escapeHtml(m.text)}`).join("<br>")}</p>` : "";
  const climberHtml = recap.climber ? `<p class="hint" style="margin:6px 0 0">${icon("trendingUp")} Biggest climber: ${poolPlayerLink(recap.climber.slug)}, #${recap.climber.from} to #${recap.climber.to} in the season power rankings.</p>` : "";
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<p class="hint" style="margin:0 0 10px">${recap.games} game${recap.games === 1 ? "" : "s"} that night.</p>
    <ul class="player-tips-list" style="display:block">${standingsHtml}</ul>${upsetsHtml}${climberHtml}${milestoneHtml}`;
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  words.forEach(word => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
    else line = test;
  });
  if (line) lines.push(line);
  return lines;
}

function showImagePreview(canvas, filename) {
  if (!canvas) return;
  // The overlay sits at the end of the page, outside the panels, and its styles are scoped to .legacy, so it lives inside its own
  // .legacy box (it used to be unstyled and land below everything, so the Card button seemed to do nothing).
  let box = document.getElementById("imagePreviewBox");
  if (!box) {
    box = document.createElement("div");
    box.id = "imagePreviewBox";
    box.className = "legacy";
    document.body.appendChild(box);
  }
  let el = document.getElementById("imagePreviewOverlay");
  if (!el) {
    el = document.createElement("div");
    el.id = "imagePreviewOverlay";
    el.className = "image-preview-overlay";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Image preview");
    box.appendChild(el);
  }
  canvas.toBlob(blob => {
    const url = URL.createObjectURL(blob);
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    el.innerHTML = `
      <div class="image-preview-inner">
        <img class="image-preview-img" src="${url}" alt="Preview">
        <div class="image-preview-actions">
          <button type="button" class="secondary-btn" data-preview-close>Close</button>
          <button type="button" data-preview-download>Download</button>
        </div>
      </div>`;
    const close = () => { el.hidden = true; URL.revokeObjectURL(url); el.innerHTML = ""; };
    el.querySelector("[data-preview-close]").addEventListener("click", close);
    el.querySelector("[data-preview-download]").addEventListener("click", () => {
      const a = document.createElement("a");
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    });
    el.hidden = false;
  }, "image/png");
}

function generatePartyRecapCanvas(date) {
  const recap = computePartyRecap(date);
  if (!recap) return null;
  const W = 1080, rowH = 64, top = 330;
  const upset = recap.upsets[0] || null;
  const names = ids => ids.map(poolNameOf).join(" & ");
  const measure = document.createElement("canvas").getContext("2d");
  measure.font = "30px sans-serif";
  const upsetLines = upset ? wrapCanvasText(measure, `${names(upset.winners)} beat ${names(upset.losers)} (${Math.round(upset.winPct)}% vs. ${Math.round(upset.losePct)}% power ranking that night)`, W - 160) : [];
  const climber = recap.climber;
  const H = top + recap.standings.length * rowH + (upset ? 90 + upsetLines.length * 40 : 0) + (climber ? 90 : 0) + 120;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#12212b"); grad.addColorStop(1, "#1c2e3a");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#3FE0D4"; ctx.font = "bold 30px sans-serif";
  ctx.fillText("POOLEAN PARTY RECAP", 80, 120);
  ctx.fillStyle = "white"; ctx.font = "bold 72px sans-serif";
  ctx.fillText(formatDateDisplay(date), 80, 205);
  ctx.fillStyle = "rgba(255,255,255,0.65)"; ctx.font = "30px sans-serif";
  ctx.fillText(`${recap.games} game${recap.games === 1 ? "" : "s"} · ${recap.standings.length} players`, 80, 260);

  recap.standings.forEach((r, i) => {
    const y = top + i * rowH;
    if (i === 0) {
      ctx.fillStyle = "rgba(227,169,58,0.16)";
      ctx.fillRect(60, y - 8, W - 120, rowH - 8);
    }
    ctx.fillStyle = i === 0 ? "#E3A93A" : "rgba(255,255,255,0.45)";
    ctx.font = "bold 30px sans-serif"; ctx.textAlign = "left";
    ctx.fillText(String(i + 1), 84, y + 36);
    ctx.fillStyle = "white"; ctx.font = `${i === 0 ? "bold " : ""}34px sans-serif`;
    ctx.fillText(`${poolNameOf(r.slug)}${i === 0 ? "  👑" : ""}`, 150, y + 36);
    ctx.textAlign = "right";
    ctx.fillStyle = r.w > r.l ? "#3FE0D4" : r.w < r.l ? "#F0873A" : "rgba(255,255,255,0.8)";
    ctx.font = "bold 34px sans-serif";
    ctx.fillText(`${r.w}-${r.l}`, W - 84, y + 36);
  });

  let y = top + recap.standings.length * rowH + 40;
  if (upset) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#F0873A"; ctx.font = "bold 28px sans-serif";
    ctx.fillText(`BIGGEST UPSET${recap.upsets.length > 1 ? ` (of ${recap.upsets.length})` : ""}`, 80, y);
    y += 46;
    ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.font = "30px sans-serif";
    upsetLines.forEach(line => { ctx.fillText(line, 80, y); y += 40; });
    y += 20;
  }
  if (climber) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#3FE0D4"; ctx.font = "bold 28px sans-serif";
    ctx.fillText("BIGGEST CLIMBER", 80, y);
    y += 46;
    ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.font = "30px sans-serif";
    ctx.fillText(`${poolNameOf(climber.slug)}: #${climber.from} to #${climber.to} in the season rankings`, 80, y);
  }
  ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,255,255,0.4)"; ctx.font = "22px sans-serif";
  ctx.fillText("Poolean", W / 2, H - 40);
  return canvas;
}

function downloadPartyRecapImage() {
  const select = document.getElementById("partyRecapSelect");
  if (!select || !select.value) return;
  const canvas = generatePartyRecapCanvas(select.value);
  showImagePreview(canvas, `Poolean_recap_${select.value}.png`);
}

const AWARD_RACE_DUO_MIN_GP = 3;

function computeRealTeammateLift(slugs) {
  if (typeof POOLEAN_GAMES === "undefined") return [];
  const SHRINK = 30;
  return slugs.map(x => {
    let withWins = 0, withN = 0;
    const mates = new Set();
    POOLEAN_GAMES.forEach(g => {
      const side = g.a.includes(x) ? "a" : g.b.includes(x) ? "b" : null;
      if (!side) return;
      const won = g.w === side.toUpperCase();
      g[side].forEach(m => { if (m === x) return; mates.add(m); withN++; if (won) withWins++; });
    });
    let withoutWins = 0, withoutN = 0;
    POOLEAN_GAMES.forEach(g => ["a", "b"].forEach(side => {
      if (g[side].includes(x)) return;
      const won = g.w === side.toUpperCase();
      g[side].forEach(m => { if (mates.has(m)) { withoutN++; if (won) withoutWins++; } });
    }));
    if (withN < 10 || withoutN === 0) return null;
    const raw = (withWins / withN - withoutWins / withoutN) * 100;
    return { slug: x, lift: raw * withN / (withN + SHRINK), mateGames: withN };
  }).filter(Boolean).sort((a, b) => b.lift - a.lift);
}

function computeAwardRace() {
  const cards = typeof POOLEAN_SEASON_CARDS !== "undefined" ? POOLEAN_SEASON_CARDS : null;
  const rows = [];
  const pct = n => `${Math.round(n)}%`;
  let qualified = [];
  if (cards) {
    const maxParties = Math.max(...Object.values(cards).map(c => c.parties || 0), 0);
    // At least 3 parties (or a fifth of the season, if that's more): keeps one-night cameos out
    // without dropping someone who played less but was clearly one of the best.
    const minParties = pooleanMinParties(maxParties);
    qualified = Object.entries(cards).filter(([, c]) => (c.parties || 0) >= minParties).map(([slug, c]) => ({ slug, c }));
    const byPower = [...qualified].sort((a, b) => b.c.powerPct - a.c.powerPct);
    rows.push({ key: "mvp", basis: "Most real wins", leaders: [...qualified].sort((a, b) => b.c.w - a.c.w || b.c.powerPct - a.c.powerPct).slice(0, 3).map(r => ({ ids: [r.slug], value: `${r.c.w}-${r.c.l}` })) });
    rows.push({ key: "best-player", basis: "Highest power ranking %", leaders: byPower.slice(0, 3).map(r => ({ ids: [r.slug], value: pct(r.c.powerPct) })) });
    rows.push({ key: "first-team", basis: "Power ranking %, 1st to 3rd", leaders: byPower.slice(0, 3).map(r => ({ ids: [r.slug], value: pct(r.c.powerPct) })) });
    rows.push({ key: "second-team", basis: "Power ranking %, 4th to 6th", leaders: byPower.slice(3, 6).map(r => ({ ids: [r.slug], value: pct(r.c.powerPct) })) });
    // Season MIP: each player's own nights split into an earlier and a later half, compared by
    // average percentile. (Comparing only the first night to the season average let one bad
    // opening night decide it.) Needs 4+ ranked nights.
    if (typeof POOLEAN_RANKINGS !== "undefined") {
      const perPlayer = {};
      [...POOLEAN_RANKINGS].sort((a, b) => a.date.localeCompare(b.date)).forEach(n => n.players.forEach(p => (perPlayer[p.slug] = perPlayer[p.slug] || []).push(p.pct)));
      const avg = v => v.reduce((x, y) => x + y, 0) / v.length;
      const risers = qualified.filter(r => (perPlayer[r.slug] || []).length >= 4).map(r => {
        const v = perPlayer[r.slug], h = Math.floor(v.length / 2);
        return { slug: r.slug, from: avg(v.slice(0, h)), to: avg(v.slice(h)) };
      }).map(r => ({ ...r, delta: r.to - r.from })).sort((a, b) => b.delta - a.delta).slice(0, 3);
      rows.push({ key: "mip-season", basis: "Earlier half of their nights vs. later half (rank %)", leaders: risers.map(r => ({ ids: [r.slug], value: `${pct(r.from)} to ${pct(r.to)}` })) });
    }
    const list = pooleanSeasonList();
    const prevYear = list[list.indexOf(selectedPooleanSeason) - 1];
    const prevCards = prevYear && typeof POOLEAN_SEASONS !== "undefined" ? POOLEAN_SEASONS[prevYear]?.cards : null;
    rows.push(prevCards
      ? { key: "mip-yoy", basis: `Power ranking % vs. ${prevYear}`, leaders: qualified.filter(r => prevCards[r.slug]).map(r => ({ slug: r.slug, delta: r.c.powerPct - prevCards[r.slug].powerPct }))
          .sort((a, b) => b.delta - a.delta).slice(0, 3).map(r => ({ ids: [r.slug], value: `${r.delta >= 0 ? "+" : ""}${Math.round(r.delta)}` })) }
      : { key: "mip-yoy", basis: "Power ranking % vs. last season", leaders: [], empty: "Needs last season's data imported." });
  }
  const standings = computeAwardStandings();
  const local = (key, statKey, basis) => rows.push({ key, basis, local: true, empty: "No logged games for this yet.", leaders: (standings[statKey] || []).slice(0, 3).map(r => ({ ids: [r.player.id], value: r.display })) });
  local("dpoy", "defRating", "Defensive rating per game");
  local("clutch", "closeGameTs", "Shooting in close games");
  // Best Teammate from real games when there are any: how much more often a player's teammates
  // win with them than those same teammates do without them, pulled toward 0 by 30 phantom
  // teammate-games so a tiny sample can't top the list. Falls back to logged film otherwise.
  const realLift = computeRealTeammateLift(qualified.map(r => r.slug));
  if (realLift.length) {
    rows.push({ key: "teammate", basis: "Teammates' win % with them vs. without them", note: "Voters may also weigh attitude, which no stat sees.",
      leaders: realLift.slice(0, 3).map(r => ({ ids: [r.slug], value: `${r.lift >= 0 ? "+" : ""}${Math.round(r.lift)} pts (${r.mateGames} teammate games)` })) });
  } else {
    local("teammate", "teammateLift", "How much teammates improve with them");
  }
  if (typeof POOLEAN_TOGETHER !== "undefined") {
    // Record together, pulled toward .500 by 5 phantom games (same as the Matchup Predictor), so
    // 9-1 over ten games outranks 3-0 over three.
    const duos = Object.entries(POOLEAN_TOGETHER).filter(([, v]) => v.gp >= AWARD_RACE_DUO_MIN_GP)
      .map(([k, v]) => ({ ids: k.split("|"), v, rate: (v.w + 2.5) / (v.gp + 5) }));
    const fmt = d => ({ ids: d.ids, value: `${d.v.w}-${d.v.l} together` });
    const duoNote = "Duo votes can be about more than results: the 2026 Best Duo never shared a team in a real game.";
    rows.push({ key: "best-duo", basis: `Best record together (${AWARD_RACE_DUO_MIN_GP}+ games)`, note: duoNote, leaders: [...duos].sort((a, b) => b.rate - a.rate || b.v.gp - a.v.gp).slice(0, 3).map(fmt) });
    rows.push({ key: "worst-duo", basis: `Lowest record together (${AWARD_RACE_DUO_MIN_GP}+ games)`, note: duoNote, leaders: [...duos].sort((a, b) => a.rate - b.rate || b.v.gp - a.v.gp).slice(0, 3).map(fmt) });
  }
  const order = Object.keys(AWARD_TIER);
  rows.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  return rows.map(r => {
    const voted = AWARD_RESULTS.find(a => a.key === r.key) || null;
    const label = voted ? voted.label : (ALL_AWARD_RESULTS.find(a => a.key === r.key) || {}).label || r.key;
    // A hit: the projected leader(s) match who actually won. Team awards compare the whole top 3.
    // A hit: the projected leader(s) match who actually won. Team awards (three winners) get
    // partial credit: how many of the projected three were actually voted onto the team.
    let hit = null, teamMatched = null;
    if (voted && r.leaders.length) {
      const winners = voted.winners;
      if (r.key.endsWith("-team")) {
        const projected = r.leaders.flatMap(l => l.ids);
        teamMatched = winners.filter(w => projected.includes(w)).length;
        hit = teamMatched === winners.length;
      } else {
        const projected = r.leaders[0].ids;
        hit = projected.length === winners.length ? winners.every(w => projected.includes(w)) : projected.every(id => winners.includes(id));
      }
    }
    return { ...r, label, voted, hit, teamMatched };
  });
}

function renderAwardRace() {
  const wrap = document.getElementById("awardRace");
  if (!wrap) return;
  const rows = computeAwardRace();
  const withLeaders = rows.filter(r => r.leaders.length || r.empty);
  if (withLeaders.length === 0) { wrap.innerHTML = '<p class="empty-state">No real-site season data or logged games yet.</p>'; return; }
  const names = ids => ids.map(poolPlayerLink).join(" + ");
  const hits = rows.filter(r => r.hit !== null);
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `<div class="award-race-grid">${withLeaders.map(r => {
    const color = AWARD_TIER_COLOR[AWARD_TIER[r.key]];
    const leaders = r.leaders.length
      ? `<ol class="award-race-leaders">${r.leaders.map(l => `<li>${names(l.ids)} <span class="hint" style="margin:0">${escapeHtml(l.value)}</span></li>`).join("")}</ol>`
      : `<p class="hint" style="margin:6px 0 0">${escapeHtml(r.empty || "Not enough data yet.")}</p>`;
    const mark = r.teamMatched !== null && !r.hit ? `${r.teamMatched} of ${r.voted.winners.length} · ` : r.hit === true ? "✓ " : r.hit === false ? "✗ " : "";
    const voted = r.voted ? `<p class="award-race-voted">${mark}Voted: ${r.voted.winners.map(poolPlayerLink).join(" + ")}</p>` : "";
    return `<div class="award-race-card${color ? ` award-race-${color}` : ""}">
      <div class="award-race-head"><span>${awardIconSvg(r.key)}</span><strong>${escapeHtml(r.label)}</strong></div>
      <span class="award-race-basis">${escapeHtml(r.basis)}${r.local ? " · logged games" : ""}</span>
      ${r.note ? `<span class="award-race-basis">${escapeHtml(r.note)}</span>` : ""}
      ${leaders}${voted}
    </div>`;
  }).join("")}</div>
  ${hits.length ? `<p class="hint" style="margin:10px 0 0">The stats picked the actual winner for ${hits.filter(r => r.hit).length} of ${hits.length} awards this season${hits.some(r => r.teamMatched && !r.hit) ? `, and got ${hits.filter(r => r.teamMatched !== null && !r.hit).map(r => `${r.teamMatched} of ${r.voted.winners.length} on ${escapeHtml(r.label)}`).join(" and ")}` : ""}.</p>` : `<p class="hint" style="margin:10px 0 0">No votes in yet for this season, so this is the stats' best guess.</p>`}`;
}

function playerNightlyPcts(slug) {
  return [...PARTY_RANKINGS].sort((a, b) => a.date.localeCompare(b.date))
    .map(n => ({ date: n.date, p: n.players.find(x => x.slug === slug) }))
    .filter(e => e.p).map(e => ({ date: e.date, pct: e.p.pct }));
}

function renderPctChart(series, options = {}) {
  const withPoints = series.filter(s => s.points.length > 0);
  if (withPoints.length === 0) return "";
  const dates = [...new Set(PARTY_RANKINGS.map(n => n.date))].sort();
  if (dates.length < 2) return "";
  const W = 600, H = 190, L = 36, R = 12, T = 12, B = 26;
  const x = d => L + (dates.indexOf(d) / (dates.length - 1)) * (W - L - R);
  const y = v => T + (1 - v / 100) * (H - T - B);
  const grid = [0, 50, 100].map(v => `<line class="pct-grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="pct-axis" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("");
  const avg = options.average !== undefined && withPoints.length === 1
    ? `<line class="pct-avg" x1="${L}" x2="${W - R}" y1="${y(options.average)}" y2="${y(options.average)}"/>` : "";
  const lines = withPoints.map(s => `<g class="${s.cls}">
      <polyline fill="none" points="${s.points.map(p => `${x(p.date)},${y(p.pct)}`).join(" ")}"/>
      ${s.points.map(p => `<circle cx="${x(p.date)}" cy="${y(p.pct)}" r="3.5"><title>${escapeHtml(s.label)}, ${escapeHtml(formatDateDisplay(p.date))}: ${Math.round(p.pct)}%</title></circle>`).join("")}
    </g>`).join("");
  const axis = `<text class="pct-axis" x="${L}" y="${H - 6}">${escapeHtml(formatDateDisplay(dates[0]))}</text><text class="pct-axis" x="${W - R}" y="${H - 6}" text-anchor="end">${escapeHtml(formatDateDisplay(dates[dates.length - 1]))}</text>`;
  const legend = withPoints.length > 1 || avg
    ? `<div class="pct-legend">${withPoints.map(s => `<span class="${s.cls}"><i></i>${escapeHtml(s.label)}</span>`).join("")}${avg ? '<span class="pct-legend-avg"><i></i>Season average</span>' : ""}</div>` : "";
  const summary = withPoints.map(s => `${s.label}: ${s.points.length} nights`).join("; ");
  return `<div class="pct-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Nightly power ranking percentile. ${escapeHtml(summary)}">${grid}${avg}${lines}${axis}</svg>${legend}</div>`;
}

let headToHeadPair = [null, null];

function renderRealHeadToHead() {
  const wrap = document.getElementById("realHeadToHead");
  if (!wrap) return;
  if (typeof POOLEAN_TOGETHER === "undefined") { wrap.innerHTML = '<p class="empty-state">No real-site data for this season.</p>'; return; }
  const pool = realMatchupPlayerPool();
  const [a, b] = headToHeadPair;
  const options = sel => `<option value="">Pick a player</option>` + pool.map(p => `<option value="${escapeHtml(p.id)}"${p.id === sel ? " selected" : ""}>${escapeHtml(p.name)}</option>`).join("");
  let body = "";
  if (a && b && a !== b) {
    const together = POOLEAN_TOGETHER[[a, b].sort().join("|")];
    const against = POOLEAN_AGAINST[`${a}|${b}`];
    const cardOf = id => (typeof POOLEAN_SEASON_CARDS !== "undefined" && POOLEAN_SEASON_CARDS[id]) || null;
    const line = id => {
      const c = cardOf(id);
      return c ? `${Math.round(c.powerPct)}% power · ${c.w}-${c.l} · ${c.crowns} #1 night${c.crowns === 1 ? "" : "s"}` : "No season line yet";
    };
    body = `<div class="h2h-grid">
        <div class="h2h-player h2h-a">${poolPlayerLink(a)}<span>${escapeHtml(line(a))}</span></div>
        <div class="h2h-mid">
          <div><span class="h2h-num">${together ? `${together.w}-${together.l}` : "0-0"}</span><span class="h2h-label">together</span></div>
          <div><span class="h2h-num">${against ? `${against.w}-${against.l}` : "0-0"}</span><span class="h2h-label">${escapeHtml(poolNameOf(a))} vs. ${escapeHtml(poolNameOf(b))}</span></div>
        </div>
        <div class="h2h-player h2h-b">${poolPlayerLink(b)}<span>${escapeHtml(line(b))}</span></div>
      </div>
      ${renderPctChart([
        { label: poolNameOf(a), cls: "pct-line-a", points: playerNightlyPcts(a) },
        { label: poolNameOf(b), cls: "pct-line-b", points: playerNightlyPcts(b) }
      ]) || '<p class="hint" style="margin:10px 0 0">Not enough party nights this season to chart.</p>'}`;
  } else {
    body = '<p class="hint" style="margin:10px 0 0">Pick two different players.</p>';
  }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<div class="balance-controls">
      <select id="h2hPickA" aria-label="First player">${options(a)}</select>
      <select id="h2hPickB" aria-label="Second player">${options(b)}</select>
    </div>${body}`;
  document.getElementById("h2hPickA").addEventListener("change", e => { headToHeadPair[0] = e.target.value || null; renderRealHeadToHead(); });
  document.getElementById("h2hPickB").addEventListener("change", e => { headToHeadPair[1] = e.target.value || null; renderRealHeadToHead(); });
}

const MILESTONE_WINS = [10, 25, 50, 75, 100, 150, 200, 300];

const MILESTONE_GAMES = [25, 50, 100, 150, 200, 300];

const MILESTONE_STREAKS = [5, 8, 10, 15];

const MILESTONE_CROWNS = [1, 5, 10, 25];

const MILESTONE_ATTENDANCE = [5, 10, 15, 25];

let milestoneCache = null;

function computeMilestones() {
  if (milestoneCache) return milestoneCache;
  const out = [];
  const wins = {}, games = {}, streak = {};
  realSeasonsInOrder().forEach(season => {
    [...season.games].sort(byPlayOrder).forEach(g => {
      ["a", "b"].forEach(side => g[side].forEach(slug => {
        const won = g.w === side.toUpperCase();
        games[slug] = (games[slug] || 0) + 1;
        if (MILESTONE_GAMES.includes(games[slug])) out.push({ slug, date: g.date, icon: icon("target"), iconSvg: icon("target"), text: `played real game #${games[slug]}` });
        if (won) {
          wins[slug] = (wins[slug] || 0) + 1;
          streak[slug] = (streak[slug] || 0) + 1;
          if (MILESTONE_WINS.includes(wins[slug])) out.push({ slug, date: g.date, icon: "🏅", iconSvg: icon("medal"), text: `won real game #${wins[slug]}` });
          if (MILESTONE_STREAKS.includes(streak[slug])) out.push({ slug, date: g.date, icon: icon("flame"), iconSvg: icon("flame"), text: `won ${streak[slug]} in a row` });
        } else {
          streak[slug] = 0;
        }
      }));
    });
    const crowns = {}, run = {};
    const nights = [...season.rankings].sort((x, y) => x.date.localeCompare(y.date));
    nights.forEach(n => {
      const here = new Set(n.players.map(p => p.slug));
      Object.keys(run).forEach(slug => { if (!here.has(slug)) run[slug] = 0; });
      n.players.forEach(p => {
        run[p.slug] = (run[p.slug] || 0) + 1;
        if (MILESTONE_ATTENDANCE.includes(run[p.slug])) out.push({ slug: p.slug, date: n.date, icon: "📅", iconSvg: icon("calendar"), text: `made ${run[p.slug]} parties in a row` });
        if (p.rank === 1) {
          crowns[p.slug] = (crowns[p.slug] || 0) + 1;
          if (MILESTONE_CROWNS.includes(crowns[p.slug])) out.push({ slug: p.slug, date: n.date, icon: "👑", iconSvg: icon("crown"), text: crowns[p.slug] === 1 ? "finished a night #1 for the first time" : `finished #1 for the ${ordinal(crowns[p.slug])} time` });
        }
      });
    });
  });
  milestoneCache = out;
  return out;
}

function renderPlayerMilestones(playerId) {
  const wrap = document.getElementById("playerMilestones");
  if (!wrap) return;
  const list = computeMilestones().filter(m => m.slug === playerId).sort((a, b) => b.date.localeCompare(a.date));
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  wrap.innerHTML = list.length
    ? `<ul class="player-tips-list" style="display:block">${list.map(m => `<li>${m.iconSvg} ${escapeHtml(m.text.charAt(0).toUpperCase() + m.text.slice(1))} <span class="hint" style="margin:0">${escapeHtml(formatDateDisplay(m.date))}</span></li>`).join("")}</ul>`
    : '<p class="empty-state">No milestones yet.</p>';
}

function partyRecapText(date) {
  const recap = computePartyRecap(date);
  if (!recap) return "";
  const names = ids => ids.map(poolNameOf).join(" & ");
  const lines = [`Poolean party recap, ${formatDateDisplay(date)}: ${recap.games} game${recap.games === 1 ? "" : "s"}, ${recap.standings.length} players`];
  lines.push("");
  recap.standings.forEach((r, i) => lines.push(`${i === 0 ? "👑" : `${i + 1}.`} ${poolNameOf(r.slug)} ${r.w}-${r.l}`));
  const upset = recap.upsets[0];
  if (upset) lines.push("", `🎲 Biggest upset: ${names(upset.winners)} beat ${names(upset.losers)}`);
  if (recap.climber) lines.push(`📈 Biggest climber: ${poolNameOf(recap.climber.slug)}, #${recap.climber.from} to #${recap.climber.to} in the season rankings`);
  const milestones = computeMilestones().filter(m => m.date === date);
  if (milestones.length) {
    lines.push("", "Milestones:");
    milestones.forEach(m => lines.push(`${m.icon} ${poolNameOf(m.slug)} ${m.text}`));
  }
  return lines.join("\n");
}

async function copyPartyRecapText() {
  const select = document.getElementById("partyRecapSelect");
  const status = document.getElementById("partyRecapCopyStatus");
  if (!select || !select.value) return;
  try { await navigator.clipboard.writeText(partyRecapText(select.value)); if (status) status.textContent = "Copied"; }
  catch (e) { if (status) status.textContent = "Couldn't copy on this browser."; }
}

function computeTrophyCase() {
  // Every real slug that's won a tiered award, not just whoever's in this browser's local roster
  // — a real winner not added locally yet still belongs in the case, by name.
  const winnerSlugs = [...new Set(AWARD_RESULTS.flatMap(a => AWARD_TIER[a.key] ? a.winners : []))];
  return winnerSlugs
    .map(slug => ({ slug, tier: computePlayerAwardTier(slug) }))
    .filter(r => r.tier)
    .sort((a, b) => a.tier.tier - b.tier.tier);
}

function renderTrophyCase() {
  const wrap = document.getElementById("trophyCase");
  if (!wrap) return;
  const rows = computeTrophyCase();
  if (rows.length === 0) { wrap.innerHTML = '<p class="empty-state">Nobody has a real award win yet.</p>'; return; }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<div class="trophy-case-grid">${rows.map(r => {
    const local = state.players.find(p => p.id === r.slug);
    const avatarPlayer = local || { id: r.slug, name: poolNameOf(r.slug) };
    return `
    <div class="trophy-case-tile">
      ${renderPlayerAvatar(avatarPlayer, "large", playerAvatarRingClass(r.slug))}
      ${poolPlayerLink(r.slug)}
    </div>`;
  }).join("")}</div>`;
}

function renderRealRivalryMatrix() {
  const wrap = document.getElementById("realRivalryMatrix");
  if (!wrap) return;
  if (typeof POOLEAN_TOGETHER === "undefined") { wrap.innerHTML = '<p class="empty-state">No real-site pairwise data loaded yet.</p>'; return; }
  // Every real slug that appears in POOLEAN_TOGETHER, whether or not they're in this browser's
  // own local roster -- a real player not yet added locally still gets a row/column, by name.
  const activeSlugs = [...new Set(Object.keys(POOLEAN_TOGETHER).flatMap(k => k.split("|")))];
  if (activeSlugs.length < 2) { wrap.innerHTML = '<p class="empty-state">Not enough real-site pairwise data yet.</p>'; return; }
  const slugs = activeSlugs.sort((a, b) => poolNameOf(a).localeCompare(poolNameOf(b)));
  const maxGp = Math.max(1, ...Object.values(POOLEAN_TOGETHER).map(v => v.gp));
  const headerHtml = slugs.map(s => `<th>${poolPlayerLink(s)}</th>`).join("");
  const rows = slugs.map(rowSlug => {
    const cells = slugs.map(colSlug => {
      if (rowSlug === colSlug) return `<td class="matchup-grid-cell"></td>`;
      const v = POOLEAN_TOGETHER[[rowSlug, colSlug].sort().join("|")];
      if (!v) return `<td class="matchup-grid-cell matchup-grid-empty"></td>`;
      const pct = Math.round((v.w / v.gp) * 100);
      const hue = pct >= 50 ? 140 : 0;
      const opacity = 0.2 + 0.6 * (v.gp / maxGp);
      return `<td class="matchup-grid-cell" style="background: color-mix(in oklab, color-mix(in oklab, var(--neg), var(--pos) ${hue / 120 * 100}%) ${opacity * 100}%, transparent)" title="${escapeHtml(poolNameOf(rowSlug))} &amp; ${escapeHtml(poolNameOf(colSlug))}: ${v.w}-${v.l} together">${pct}%</td>`;
    }).join("");
    return `<tr><td class="sticky-col">${poolPlayerLink(rowSlug)}</td>${cells}</tr>`;
  }).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<div class="table-scroll"><table class="matchup-table">
    <thead><tr><th></th>${headerHtml}</tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

function computePlayerAttendanceStreak(playerId) {
  if (typeof POOLEAN_RANKINGS === "undefined") return null;
  const attended = POOLEAN_RANKINGS.map(party => party.players.some(x => x.slug === playerId));
  if (!attended.some(Boolean)) return null;
  let cur = 0, longest = 0;
  attended.forEach(a => { if (a) { cur++; longest = Math.max(longest, cur); } else cur = 0; });
  let trailing = 0;
  for (let i = attended.length - 1; i >= 0 && attended[i]; i--) trailing++;
  return { current: trailing, longest, of: POOLEAN_RANKINGS.length };
}

function renderPlayerAttendanceStreak(playerId) {
  const wrap = document.getElementById("playerAttendanceStreak");
  if (!wrap) return;
  const s = computePlayerAttendanceStreak(playerId);
  if (!s) { wrap.innerHTML = '<p class="empty-state">No real-site attendance data for this player yet.</p>'; return; }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<div class="league-rank-grid">
    <div class="league-rank-badge${s.current === s.of && s.of > 0 ? " league-rank-top" : ""}"><span class="league-rank-place">${s.current}</span><span class="league-rank-label">Current streak</span></div>
    <div class="league-rank-badge"><span class="league-rank-place">${s.longest}</span><span class="league-rank-label">Longest streak</span></div>
    <div class="league-rank-badge"><span class="league-rank-place">${s.of}</span><span class="league-rank-label">Real parties total</span></div>
  </div>`;
}

function computeIronMan() {
  if (typeof POOLEAN_RANKINGS === "undefined") return null;
  // Every real slug (POOLEAN_NAMES), not just this browser's local roster -- a real player who
  // hasn't been added locally yet can still hold (or share) the real attendance streak.
  const slugs = typeof POOLEAN_NAMES !== "undefined" ? Object.keys(POOLEAN_NAMES) : state.players.map(p => p.id);
  const all = slugs
    .map(slug => ({ slug, streak: computePlayerAttendanceStreak(slug) }))
    .filter(r => r.streak);
  if (all.length === 0) return null;
  const longest = Math.max(...all.map(r => r.streak.longest));
  return { holders: all.filter(r => r.streak.longest === longest), longest, of: all[0].streak.of };
}

function renderIronMan() {
  const wrap = document.getElementById("ironManPanel");
  if (!wrap) return;
  const result = computeIronMan();
  if (!result) { wrap.innerHTML = '<p class="empty-state">No real-site attendance data loaded yet.</p>'; return; }
  const names = result.holders.map(r => poolPlayerLink(r.slug)).join(", ");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<div class="real-partner-tile">
    <span class="real-partner-label">Iron Man${result.holders.length > 1 ? " (tied)" : ""}</span>
    <span>${names}</span>
    <span class="real-partner-pct">${result.longest} real part${result.longest === 1 ? "y" : "ies"} in a row, out of ${result.of} total</span>
  </div>`;
}

function computeComebacks() {
  const results = [];
  state.games.filter(isQualifyingGame).forEach(game => {
    if (!game.teamA || !game.teamB || game.teamA.length === 0 || game.teamB.length === 0) return;
    const events = game.scoringEvents
      .filter(ev => ev.made !== false && ev.videoTime !== null && ev.videoTime !== undefined && (ev.points === 1 || ev.points === 2 || ev.points === 3))
      .sort((a, b) => a.videoTime - b.videoTime);
    if (events.length === 0) return;
    const finalA = teamScore(game, game.teamA), finalB = teamScore(game, game.teamB);
    if (finalA === finalB) return; // no winner, nothing to have come back from
    const winnerIsA = finalA > finalB;
    let a = 0, b = 0, maxDeficit = 0;
    events.forEach(ev => {
      if (game.teamA.includes(ev.scorerId)) a += ev.points;
      else if (game.teamB.includes(ev.scorerId)) b += ev.points;
      const deficit = winnerIsA ? b - a : a - b;
      if (deficit > maxDeficit) maxDeficit = deficit;
    });
    if (maxDeficit > 0) {
      results.push({
        game, deficit: maxDeficit,
        winner: winnerIsA ? game.teamA : game.teamB, loser: winnerIsA ? game.teamB : game.teamA,
        finalWinner: winnerIsA ? finalA : finalB, finalLoser: winnerIsA ? finalB : finalA
      });
    }
  });
  results.sort((a, b) => b.deficit - a.deficit);
  return results;
}

function renderComebackTracker() {
  const wrap = document.getElementById("comebackTracker");
  if (!wrap) return;
  const results = computeComebacks();
  if (results.length === 0) { wrap.innerHTML = '<p class="empty-state">No reviewed games with a timestamped comeback yet.</p>'; return; }
  const teamNames = ids => ids.map(id => { const p = state.players.find(x => x.id === id); return p ? playerLink(p.id, p.name) : "?"; }).join(" & ");
  const rows = results.slice(0, 10).map(r => `
    <tr>
      <td>${escapeHtml(formatDateDisplay(r.game.date))}</td>
      <td>${teamNames(r.winner)}</td>
      <td>${teamNames(r.loser)}</td>
      <td>down ${r.deficit}</td>
      <td>${r.finalWinner}-${r.finalLoser}</td>
    </tr>`).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<div class="table-scroll"><table class="matchup-table">
    <thead><tr><th>Date</th><th>Came back</th><th>Against</th><th>Biggest deficit</th><th>Final</th></tr></thead>
    <tbody>${rows}</tbody></table></div>
    <p class="hint" style="margin:10px 0 0">${results.length} game${results.length === 1 ? "" : "s"} with a real comeback, biggest deficit first.</p>`;
}

const TRADING_CARD_TIER_COLORS = {
  gold: ["#3a2f14", "#E3A93A"], silver: ["#0d2b29", "#3FE0D4"], bronze: ["#3a2210", "#F0873A"]
};

async function generateTradingCardCanvas(playerId) {
  const player = state.players.find(p => p.id === playerId);
  if (!player) return null;
  const tier = computePlayerAwardTier(playerId);
  const real = poolRealRecord(playerId);
  const power = computePowerRankingSummary(playerId);
  const row = computeLeaderboard().find(r => r.player.id === playerId);
  const badges = computePlayerAwardBadges(playerId).filter(b => b.isWinner).slice(0, 3);
  const W = 600, H = 880;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const [bg1, bg2] = tier ? TRADING_CARD_TIER_COLORS[tier.color] : ["#12212b", "#1c2e3a"];
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, bg1); grad.addColorStop(1, bg2);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

  const cx = W / 2, cy = 230, r = 110;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
  const photoFile = PLAYER_PHOTO_FILES[player.id];
  if (photoFile) {
    const img = await new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = `${import.meta.env.BASE_URL}photos/${photoFile}`; });
    if (img) ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
    else { ctx.fillStyle = "#333"; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); }
  } else {
    const hue = avatarHueForPlayer(player.id);
    ctx.fillStyle = `hsl(${hue}, 55%, 42%)`;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = "white";
    ctx.font = "bold 120px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText((player.name.trim().charAt(0) || "?").toUpperCase(), cx, cy + 10);
  }
  ctx.restore();
  if (tier) {
    ctx.lineWidth = 10; ctx.strokeStyle = TRADING_CARD_TIER_COLORS[tier.color][1];
    ctx.beginPath(); ctx.arc(cx, cy, r + 8, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.fillStyle = "white"; ctx.font = "bold 48px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.fillText(player.name, W / 2, 395);

  let y = 450;
  ctx.font = "28px sans-serif"; ctx.fillStyle = "rgba(255,255,255,0.85)";
  if (real) { ctx.fillText(`Real Record: ${real.w}-${real.l}`, W / 2, y); y += 42; }
  if (power) { ctx.fillText(`Power Ranking: ${Math.round(power.avgPct)}%`, W / 2, y); y += 42; }
  y += 10;
  // Statline: the same per-game core numbers shown on the profile header itself, so the card
  // carries this app's own local read alongside the real site's data above it.
  if (row) {
    const tsPct = trueShootingPct(row.totals.pts, row.shooting.fga, row.shooting.fta);
    ctx.font = "22px sans-serif"; ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillText(`${row.rate.pts.toFixed(1)} PTS/G · ${row.rate.ast.toFixed(1)} AST/G${tsPct !== null ? ` · ${tsPct}% TS` : ""} · ${row.twoWayPer25.toFixed(1)} Two-Way/G`, W / 2, y);
    y += 40;
  }
  // "Plays like" (src/lib/nbaComps.ts), when the player's style is close enough to one.
  const comp = nbaComps(metricsFor(state, computeLeaderboard())).get(player.id);
  if (comp) {
    ctx.font = "italic 24px sans-serif"; ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillText(`Plays like ${comp.name}`, W / 2, y); y += 36;
  }
  y += 12;
  ctx.font = "24px sans-serif"; ctx.fillStyle = "rgba(255,255,255,0.85)";
  badges.forEach(b => { ctx.fillText(`${b.icon} ${b.label}`, W / 2, y); y += 36; });

  ctx.font = "16px sans-serif"; ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.fillText("Poolean", W / 2, H - 30);
  return canvas;
}

async function downloadTradingCard(playerId) {
  const canvas = await generateTradingCardCanvas(playerId);
  if (!canvas) return;
  const player = state.players.find(p => p.id === playerId);
  showImagePreview(canvas, `${(player.name || "player").replace(/\s+/g, "_")}_card.png`);
}

function computeSeasonTimeline() {
  if (typeof POOLEAN_RANKINGS === "undefined") return null;
  const upsetsByDate = {};
  (computeUpsets() || []).forEach(u => { (upsetsByDate[u.date] = upsetsByDate[u.date] || []).push(u); });
  return [...POOLEAN_RANKINGS].sort((a, b) => a.date.localeCompare(b.date)).map(party => {
    const crown = party.players.find(p => p.rank === 1);
    return { date: party.date, crownSlug: crown ? crown.slug : null, fieldSize: party.players.length, upsets: upsetsByDate[party.date] || [] };
  });
}

function renderSeasonTimeline() {
  const wrap = document.getElementById("seasonTimeline");
  if (!wrap) return;
  const entries = computeSeasonTimeline();
  if (!entries) { wrap.innerHTML = '<p class="empty-state">No real-site data loaded yet.</p>'; return; }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<ul class="season-timeline-list">${entries.map(e => `
    <li class="season-timeline-item">
      <span class="season-timeline-date">${escapeHtml(formatDateDisplay(e.date))}</span>
      <span class="season-timeline-body">
        ${e.crownSlug ? `${icon("crown")} ${poolPlayerLink(e.crownSlug)} took the crown (${e.fieldSize} ranked)` : `${e.fieldSize} players ranked`}
        ${e.upsets.length > 0 ? `<br><span class="hint" style="margin:0">${icon("dice")} ${e.upsets.length} upset${e.upsets.length === 1 ? "" : "s"} that night</span>` : ""}
      </span>
    </li>`).join("")}</ul>`;
}

function renderPlayerAwardBadges(playerId) {
  const wrap = document.getElementById("playerAwardBadges");
  if (!wrap) return;
  const badges = computePlayerAwardBadges(playerId);
  if (badges.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No award wins or runner-up finishes for this player yet.</p>';
    return;
  }
  // Marquee: only when they hold a tier-1 (gold) win from the latest season with awards, skipped
  // entirely otherwise, never an empty placeholder version.
  const latestAwardSeason = Math.max(...ALL_AWARD_RESULTS.map(a => a.season));
  const goldWin = badges.find(b => b.isWinner && b.tier === 1 && b.season === latestAwardSeason);
  const marquee = goldWin ? `
    <div class="award-marquee">
      <span class="award-marquee-icon">${goldWin.iconSvg}</span>
      <span class="award-marquee-text"><strong>${escapeHtml(goldWin.label)}</strong><span>${goldWin.season} · reigning</span></span>
    </div>` : "";
  const grid = badges.map(b => {
    const untiered = !b.color; // Worst Duo: deliberately never gold/silver/bronze, never a ring
    const cls = untiered ? "award-badge award-badge-untiered" : `award-badge award-badge-${b.color}`;
    let sub = escapeHtml(b.placementLabel);
    if (b.partnerName) {
      const seasonTogether = typeof POOLEAN_SEASONS !== "undefined" ? POOLEAN_SEASONS[String(b.season)]?.together : null;
      const together = seasonTogether ? seasonTogether[[playerId, b.partnerId].sort().join("|")] : null;
      const withPart = `with ${escapeHtml(b.partnerName)}${together ? ` · ${together.w}-${together.l} together` : ""}`;
      sub = `${escapeHtml(b.placementLabel)} · ${withPart}`;
    }
    return `<span class="${cls}">
      <span class="award-badge-icon">${b.iconSvg}</span>
      <span class="award-badge-label">${escapeHtml(b.label)}</span>
      <span class="award-badge-sub">${sub}</span>
    </span>`;
  }).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `${marquee}<div class="award-badge-grid">${grid}</div>`;
}

function renderPlayerPowerRanking(playerId) {
  const wrap = document.getElementById("playerPowerRanking");
  if (!wrap) return;
  const summary = computePowerRankingSummary(playerId);
  if (!summary) {
    wrap.innerHTML = '<p class="empty-state">No real-site power ranking history for this player yet.</p>';
    return;
  }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <div class="league-rank-grid">
      <div class="league-rank-badge"><span class="league-rank-place">${Math.round(summary.avgPct)}%</span><span class="league-rank-label">Season average</span></div>
      <div class="league-rank-badge${summary.firsts > 0 ? " league-rank-top" : ""}"><span class="league-rank-place">${summary.firsts}×</span><span class="league-rank-label">Times at #1</span></div>
      <div class="league-rank-badge"><span class="league-rank-place">${summary.of}</span><span class="league-rank-label">parties attended (of ${PARTY_RANKINGS.length})</span></div>
    </div>
    ${renderPctChart([{ label: poolNameOf(playerId), cls: "pct-line-a", points: playerNightlyPcts(playerId) }], { average: summary.avgPct })}`;
}

function renderPlayerRealRecord(playerId) {
  const wrap = document.getElementById("playerRealRecord");
  if (!wrap) return;
  const real = poolRealRecord(playerId);
  if (!real) {
    wrap.innerHTML = '<p class="empty-state">No real-site game record for this player yet.</p>';
    return;
  }
  const row = computeLeaderboard().find(r => r.player.id === playerId);
  const loggedGp = row ? row.gp : 0;
  const loggedRecord = row ? `${row.wins}-${row.losses}${row.ties ? `-${row.ties}` : ""}` : "0-0";
  const realWinPct = real.gp > 0 ? Math.round((real.w / real.gp) * 100) : 0;
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `
    <div class="league-rank-grid">
      <div class="league-rank-badge"><span class="league-rank-place">${real.w}-${real.l}</span><span class="league-rank-label">Real record</span></div>
      <div class="league-rank-badge"><span class="league-rank-place">${realWinPct}%</span><span class="league-rank-label">Real win rate</span></div>
      <div class="league-rank-badge"><span class="league-rank-place">${real.gp}</span><span class="league-rank-label">Real games</span></div>
    </div>
    <p class="hint" style="margin:10px 0 0">Reviewed in this app: <strong>${escapeHtml(loggedRecord)}</strong> across ${loggedGp} game${loggedGp === 1 ? "" : "s"}, ${real.gp > 0 ? `${Math.round((loggedGp / real.gp) * 100)}% of the real total` : "—"}.</p>`;
}

const REAL_PARTNER_MIN_GP = 3;

function computePlayerRealPartners(playerId) {
  if (typeof POOLEAN_TOGETHER === "undefined") return null;
  const withRows = [], againstRows = [];
  state.players.forEach(p => {
    if (p.id === playerId) return;
    const t = POOLEAN_TOGETHER[[playerId, p.id].sort().join("|")];
    if (t && t.gp >= REAL_PARTNER_MIN_GP) withRows.push({ player: p, w: t.w, l: t.l, gp: t.gp, pct: t.w / t.gp });
    const a = POOLEAN_AGAINST[`${playerId}|${p.id}`];
    if (a && a.gp >= REAL_PARTNER_MIN_GP) againstRows.push({ player: p, w: a.w, l: a.l, gp: a.gp, pct: a.w / a.gp });
  });
  if (withRows.length === 0 && againstRows.length === 0) return null;
  const best = rows => rows.length ? rows.reduce((a, b) => (b.pct > a.pct ? b : a)) : null;
  const worst = rows => rows.length ? rows.reduce((a, b) => (b.pct < a.pct ? b : a)) : null;
  return { bestWith: best(withRows), worstWith: worst(withRows), bestAgainst: best(againstRows), worstAgainst: worst(againstRows) };
}

function renderPlayerRealPartners(playerId) {
  const wrap = document.getElementById("playerRealPartners");
  if (!wrap) return;
  const p = computePlayerRealPartners(playerId);
  if (!p) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    wrap.innerHTML = `<p class="empty-state">Needs at least ${REAL_PARTNER_MIN_GP} real games together or against someone to show a split.</p>`;
    return;
  }
  const tile = (label, entry) => !entry ? "" : `
    <div class="real-partner-tile">
      <span class="real-partner-label">${label}</span>
      ${playerLink(entry.player.id, entry.player.name)}
      <span class="real-partner-record">${entry.w}-${entry.l}</span>
      <span class="real-partner-pct">${Math.round(entry.pct * 100)}%</span>
    </div>`;
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<div class="real-partner-grid">
    ${tile("Best with", p.bestWith)}${tile("Roughest with", p.worstWith)}
    ${tile("Best against", p.bestAgainst)}${tile("Roughest against", p.worstAgainst)}
  </div>
  <p class="hint" style="margin:10px 0 0">Needs at least ${REAL_PARTNER_MIN_GP} real games together (or against) to count.</p>`;
}

function computeAwardsVsStats() {
  const standings = computeAwardStandings();

  return AWARD_RESULTS.map(award => {
    const ranking = award.statKey ? standings[award.statKey] : null;
    const winners = award.winners.map(slug => {
      const player = state.players.find(p => p.id === slug);
      let detail = "No directly comparable tracked stat";
      if (ranking) {
        const idx = ranking.findIndex(r => r.player.id === slug);
        detail = idx === -1
          ? (AWARD_NOT_FOUND_TEXT[award.statKey] || "No games logged yet")
          : `${ranking[idx].display} (#${idx + 1} of ${ranking.length} on this stat)`;
      }
      return { slug, player, detail };
    });
    let duoDetail = null;
    if (award.isDuo && award.winners.length === 2) {
      const [aId, bId] = award.winners;
      const total = computeAssistConnections()
        .filter(c => (c.passer.id === aId && c.scorer.id === bId) || (c.passer.id === bId && c.scorer.id === aId))
        .reduce((sum, c) => sum + c.count, 0);
      duoDetail = total > 0 ? `${total} assist${total === 1 ? "" : "s"} between them, either direction` : "No assist connections between them logged yet";
    }
    return { ...award, winners, duoDetail, standings: ranking || [] };
  });
}

let expandedAwards = new Set();

function renderAwardsVsStats() {
  const wrap = document.getElementById("awardsVsStats");
  if (!wrap) return;
  wrap.innerHTML = "";
  computeAwardsVsStats().forEach(award => {
    const row = document.createElement("div");
    row.className = "award-row";
    const isExpanded = expandedAwards.has(award.key);
    const winnersHtml = award.winners.map(w => `
      <div class="award-winner">
        <span class="award-winner-name">${w.player ? playerLink(w.player.id, w.player.name) : `${escapeHtml(w.slug)} (not in current roster)`}</span>
        <span class="hint" style="margin:0">${escapeHtml(w.detail)}</span>
      </div>
    `).join("");
    const votedHtml = award.votedStandings && award.votedStandings.length > 0
      ? `<ol class="award-standings">${award.votedStandings.map(v => { const vp = state.players.find(pl => pl.id === v.slug); return `<li><span class="award-standings-name">${vp ? playerLink(vp.id, v.name) : escapeHtml(v.name)}</span><span class="hint" style="margin:0">${v.points} pt${v.points === 1 ? "" : "s"}</span></li>`; }).join("")}</ol>`
      : '<p class="empty-state" style="margin:0">No ballot data for this award.</p>';
    const statHtml = award.standings.length > 0
      ? `<ol class="award-standings">${award.standings.map(s => `<li><span class="award-standings-name">${playerLink(s.player.id, s.player.name)}</span><span class="hint" style="margin:0">${escapeHtml(s.display)}</span></li>`).join("")}</ol>`
      : '<p class="empty-state" style="margin:0">No standings yet for this stat.</p>';
    const standingsHtml = isExpanded
      ? `
        <div class="award-standings-col">
          <h4 class="award-standings-heading">How the vote went</h4>
          ${votedHtml}
        </div>
        <div class="award-standings-col">
          <h4 class="award-standings-heading">Stat standings</h4>
          ${statHtml}
        </div>
      `
      : "";
    // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
    row.innerHTML = `
      <button type="button" class="award-toggle" aria-expanded="${isExpanded}">
        <span class="award-label">${escapeHtml(award.label)}</span>
        <span class="award-toggle-icon">${isExpanded ? "▲ Hide standings" : "▼ See standings"}</span>
      </button>
      <div class="award-winners">${winnersHtml}</div>
      ${award.duoDetail ? `<div class="hint" style="margin:4px 0 0">${escapeHtml(award.duoDetail)}</div>` : ""}
      <div class="award-standings-wrap">${standingsHtml}</div>
    `;
    row.querySelector(".award-toggle").addEventListener("click", () => {
      if (expandedAwards.has(award.key)) expandedAwards.delete(award.key);
      else expandedAwards.add(award.key);
      renderAwardsVsStats();
    });
    wrap.appendChild(row);
  });
}

let PARTY_RANKINGS = typeof POOLEAN_RANKINGS !== "undefined" ? POOLEAN_RANKINGS : [
  { date: "2026-07-29", players: [
    { slug: "ben", rank: 1, fieldSize: 5, pct: 100 }, { slug: "adam", rank: 2, fieldSize: 5, pct: 75 },
    { slug: "zach", rank: 3, fieldSize: 5, pct: 50 }, { slug: "g-ian", rank: 4, fieldSize: 5, pct: 25 },
    { slug: "g-michael-t", rank: 5, fieldSize: 5, pct: 0 }
  ] },
  { date: "2026-08-02", players: [
    { slug: "ben", rank: 1, fieldSize: 5, pct: 100 }, { slug: "adam", rank: 2, fieldSize: 5, pct: 75 },
    { slug: "zach", rank: 3, fieldSize: 5, pct: 50 }, { slug: "g-ian", rank: 4, fieldSize: 5, pct: 25 },
    { slug: "g-lukas", rank: 5, fieldSize: 5, pct: 0 }
  ] },
  { date: "2026-08-05", players: [
    { slug: "zach", rank: 1, fieldSize: 6, pct: 100 }, { slug: "ben", rank: 2, fieldSize: 6, pct: 80 },
    { slug: "reilly", rank: 3, fieldSize: 6, pct: 60 }, { slug: "adam", rank: 4, fieldSize: 6, pct: 40 },
    { slug: "logan-watson", rank: 5, fieldSize: 6, pct: 20 }, { slug: "g-lukas", rank: 6, fieldSize: 6, pct: 0 }
  ] },
  { date: "2026-08-10", players: [
    { slug: "evan", rank: 1, fieldSize: 9, pct: 100 }, { slug: "zach", rank: 2, fieldSize: 9, pct: 87.5 },
    { slug: "reilly", rank: 3, fieldSize: 9, pct: 75 }, { slug: "adam", rank: 4, fieldSize: 9, pct: 62.5 },
    { slug: "ben", rank: 5, fieldSize: 9, pct: 50 }, { slug: "alex", rank: 6, fieldSize: 9, pct: 37.5 },
    { slug: "g-lukas", rank: 7, fieldSize: 9, pct: 25 }, { slug: "g-ian", rank: 8, fieldSize: 9, pct: 12.5 },
    { slug: "viraj", rank: 9, fieldSize: 9, pct: 0 }
  ] },
  { date: "2026-08-16", players: [
    { slug: "adam", rank: 1, fieldSize: 5, pct: 100 }, { slug: "zach", rank: 2, fieldSize: 5, pct: 75 },
    { slug: "ben", rank: 3, fieldSize: 5, pct: 50 }, { slug: "sean", rank: 4, fieldSize: 5, pct: 25 },
    { slug: "alex", rank: 5, fieldSize: 5, pct: 0 }
  ] }
];

function computePowerRankingSummary(playerId) {
  const nights = PARTY_RANKINGS.filter(party => party.players.some(p => p.slug === playerId));
  if (nights.length === 0) return null;
  // The site's own frozen season line (POOLEAN_SEASON_CARDS), when available, instead of
  // recomputing the average here — matches the site exactly rather than approximating it.
  const card = typeof POOLEAN_SEASON_CARDS !== "undefined" ? POOLEAN_SEASON_CARDS[playerId] : null;
  if (card) return { avgPct: card.powerPct, firsts: card.crowns, of: card.parties, nights };
  let pctSum = 0, firsts = 0;
  nights.forEach(party => {
    const p = party.players.find(x => x.slug === playerId);
    pctSum += p.pct;
    if (p.rank === 1) firsts++;
  });
  return { avgPct: pctSum / nights.length, firsts, of: nights.length, nights };
}

function poolRealRecord(playerId) {
  return typeof POOLEAN_RECORD !== "undefined" ? POOLEAN_RECORD[playerId] || null : null;
}

function computePowerRankingVsPerformance() {
  return PARTY_RANKINGS.map(party => {
    // Excludes stoppedEarly games: "that night's Two-Way/G" is exactly the single-game case a
    // partial game would distort undiluted (see poolean-stopped-early-spec.md).
    const gamesThatNight = state.games.filter(g => g.date === party.date && isQualifyingGame(g) && !g.stoppedEarly);
    const rows = party.players.map(pr => {
      const player = state.players.find(p => p.id === pr.slug);
      const gamesPlayed = player ? gamesThatNight.filter(g => g.teamA.includes(pr.slug) || g.teamB.includes(pr.slug)) : [];
      const perf = gamesPlayed.length > 0 ? computeRateSummaryForGames(pr.slug, gamesPlayed) : null;
      return { slug: pr.slug, player, rank: pr.rank, fieldSize: pr.fieldSize, pct: pr.pct, perf };
    });
    return { date: party.date, players: rows };
  }).filter(party => party.players.some(r => r.perf !== null));
}

function renderPowerRankingVsPerformance() {
  const wrap = document.getElementById("powerRankingVsPerformance");
  if (!wrap) return;
  const parties = computePowerRankingVsPerformance();
  if (parties.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No games reviewed yet for any night with a power ranking.</p>';
    return;
  }
  wrap.innerHTML = "";
  parties.forEach(party => {
    const section = document.createElement("div");
    section.className = "power-ranking-night";
    const rowsHtml = party.players.map(r => `
      <tr>
        <td>${r.rank} <span class="hint" style="margin:0">(of ${r.fieldSize})</span></td>
        <td>${r.player ? playerLink(r.player.id, r.player.name) : `${escapeHtml(r.slug)} (not in current roster)`}</td>
        <td>${r.pct}%</td>
        <td>${r.perf ? `${r.perf.twoWayPer25.toFixed(1)} <span class="hint" style="margin:0">(${r.perf.gp} game${r.perf.gp === 1 ? "" : "s"})</span>` : "—"}</td>
      </tr>
    `).join("");
    // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
    section.innerHTML = `
      <h4>${escapeHtml(formatDateDisplay(party.date))}</h4>
      <div class="table-scroll">
        <table class="matchup-table">
          <thead><tr><th>Power Rank</th><th>Player</th><th>Power %</th><th>Two-Way/G That Night</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
    wrap.appendChild(section);
  });
}

function svgAvatarDot(player, cx, cy, r = 9, label = null) {
  const hue = avatarHueForPlayer(player.id);
  const photoFile = label === null ? PLAYER_PHOTO_FILES[player.id] : null;
  if (photoFile) {
    const clipId = `avatarClip-${escapeHtml(player.id)}-${Math.random().toString(36).slice(2, 8)}`;
    // The border ring uses its own .quadrant-dot-ring class, not .quadrant-dot — CSS `fill`
    // beats an SVG presentation attribute in the cascade, so a plain `fill="none"` on a
    // `.quadrant-dot`-classed circle would still paint solid (that class sets `fill:
    // var(--accent)`), completely covering the photo underneath. Learned this the hard way: it
    // rendered as a plain colored dot with the image invisibly stuck behind it.
    return `
      <clipPath id="${escapeHtml(clipId)}"><circle cx="${cx}" cy="${cy}" r="${r}" /></clipPath>
      <image href="${import.meta.env.BASE_URL}photos/sm/${photoFile.replace(/\.[^.]+$/, ".webp")}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice" />
      <circle cx="${cx}" cy="${cy}" r="${r}" class="quadrant-dot-ring" />
    `;
  }
  const displayLabel = label !== null ? String(label) : (player.name.trim().charAt(0) || "?").toUpperCase();
  return `
    <circle cx="${cx}" cy="${cy}" r="${r}" style="fill:hsl(${hue}, 55%, 42%)" class="quadrant-dot" />
    <text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" class="quadrant-dot-initial">${escapeHtml(displayLabel)}</text>
  `;
}

function computeQuadrantData() {
  return computeLeaderboard()
    .filter(r => r.gp > 0)
    .map(r => ({ player: r.player, offRtg: r.offRatingPer25, defRtg: defensiveRating(r.rate, r.rateDefense) }));
}

function renderQuadrantChart() {
  const wrap = document.getElementById("quadrantChart");
  if (!wrap) return;
  const data = computeQuadrantData();
  if (data.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No games logged yet.</p>';
    return;
  }
  const W = 340, H = 340, PAD = 46;
  const plotW = W - PAD * 2, plotH = H - PAD * 2;
  const maxAbsX = Math.max(1, ...data.map(d => Math.abs(d.offRtg))) * 1.15;
  const maxAbsY = Math.max(1, ...data.map(d => Math.abs(d.defRtg))) * 1.15;
  const xScale = v => PAD + ((v + maxAbsX) / (2 * maxAbsX)) * plotW;
  const yScale = v => PAD + plotH - ((v + maxAbsY) / (2 * maxAbsY)) * plotH;
  const zeroX = xScale(0), zeroY = yScale(0);

  const dotsSvg = data.map(d => {
    const cx = xScale(d.offRtg), cy = yScale(d.defRtg);
    return `
      <g>
        <title>${escapeHtml(d.player.name)}: ${d.offRtg.toFixed(1)} Off Rating/G, ${d.defRtg.toFixed(1)} Def Rating/G</title>
        ${svgAvatarDot(d.player, cx, cy)}
      </g>
      <text x="${cx}" y="${cy - 12}" text-anchor="middle" class="quadrant-label">${escapeHtml(d.player.name)}</text>
    `;
  }).join("");

  // security-ok: SVG whose interpolations are computed coordinates, numbers and prebuilt SVG pieces that escape their labels
  wrap.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="quadrant-svg">
      <text x="${PAD + 4}" y="${PAD + 14}" class="quadrant-corner-label">Defense-first</text>
      <text x="${W - PAD - 4}" y="${PAD + 14}" text-anchor="end" class="quadrant-corner-label">Two-way standout</text>
      <text x="${PAD + 4}" y="${H - PAD - 6}" class="quadrant-corner-label">Below average both</text>
      <text x="${W - PAD - 4}" y="${H - PAD - 6}" text-anchor="end" class="quadrant-corner-label">Offense-first</text>
      <line x1="${PAD}" y1="${zeroY}" x2="${W - PAD}" y2="${zeroY}" class="quadrant-axis" />
      <line x1="${zeroX}" y1="${PAD}" x2="${zeroX}" y2="${H - PAD}" class="quadrant-axis" />
      ${dotsSvg}
      <text x="${W - PAD}" y="${H - PAD + 16}" text-anchor="end" class="quadrant-axis-label">Off Rating/G &#8594;</text>
      <text x="4" y="${PAD - 10}" text-anchor="start" class="quadrant-axis-label">&#8593; Def Rating/G</text>
    </svg>
  `;
}

function computeVolumeEfficiencyData() {
  return computeLeaderboard()
    .filter(r => r.gp > 0)
    .map(r => ({ player: r.player, volume: r.rateShooting.fga, ts: trueShootingPct(r.totals.pts, r.shooting.fga, r.shooting.fta) }))
    .filter(r => r.ts !== null);
}

function renderVolumeEfficiencyChart() {
  const wrap = document.getElementById("volumeEfficiencyChart");
  if (!wrap) return;
  const data = computeVolumeEfficiencyData();
  if (data.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No field goals logged yet.</p>';
    return;
  }
  const W = 380, H = 340, PAD_L = 40, PAD_R = 20, PAD_T = 20, PAD_B = 34;
  const plotW = W - PAD_L - PAD_R, plotH = H - PAD_T - PAD_B;
  const maxVolume = Math.max(1, ...data.map(d => d.volume)) * 1.15;
  // TS% for a small enough sample isn't capped at 100 (see computeLeagueTsByZone's comment) —
  // scale to whatever the data actually produced rather than assuming a fixed 0-100 range.
  const maxTs = Math.max(100, ...data.map(d => d.ts)) * 1.08;
  const xScale = v => PAD_L + (v / maxVolume) * plotW;
  const yScale = v => PAD_T + plotH - (v / maxTs) * plotH;

  const dotsSvg = data.map(d => {
    const cx = xScale(d.volume), cy = yScale(d.ts);
    return `
      <g>
        <title>${escapeHtml(d.player.name)}: ${d.volume.toFixed(1)} FGA/G, ${d.ts}% TS</title>
        ${svgAvatarDot(d.player, cx, cy)}
      </g>
      <text x="${cx}" y="${cy - 12}" text-anchor="middle" class="quadrant-label">${escapeHtml(d.player.name)}</text>
    `;
  }).join("");

  // security-ok: SVG whose interpolations are computed coordinates, numbers and prebuilt SVG pieces that escape their labels
  wrap.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="quadrant-svg">
      <line x1="${PAD_L}" y1="${PAD_T}" x2="${PAD_L}" y2="${H - PAD_B}" class="quadrant-axis" />
      <line x1="${PAD_L}" y1="${H - PAD_B}" x2="${W - PAD_R}" y2="${H - PAD_B}" class="quadrant-axis" />
      ${dotsSvg}
      <text x="${W - PAD_R}" y="${H - PAD_B + 16}" text-anchor="end" class="quadrant-axis-label">FGA/G &#8594;</text>
      <text x="${PAD_L - 10}" y="${PAD_T + 4}" text-anchor="end" class="quadrant-axis-label">&#8593; TS%</text>
    </svg>
  `;
}

const PLAY_STYLE_FEATURES = [
  { key: "off", label: "Off Rating/G", accessor: r => r.offRatingPer25 },
  { key: "def", label: "Def Rating/G", accessor: r => defensiveRating(r.rate, r.rateDefense) },
  { key: "ast", label: "Assists/G", accessor: r => r.rate.ast },
  { key: "reb", label: "Rebounds/G", accessor: r => r.rate.oreb + r.rate.dreb },
  { key: "stocks", label: "Stocks/G", accessor: r => r.rate.stl + r.rate.blk }
];

const PLAY_STYLE_MIN_PLAYERS = 4;

const PLAY_STYLE_MIN_GP = 2;

function computePlayerStyleFeatures() {
  return computeLeaderboard()
    .filter(r => r.gp >= PLAY_STYLE_MIN_GP)
    .map(r => ({ player: r.player, gp: r.gp, values: PLAY_STYLE_FEATURES.map(f => f.accessor(r)) }));
}

function standardizePlayStyleFeatures(rows) {
  const n = PLAY_STYLE_FEATURES.length;
  const means = new Array(n), stds = new Array(n);
  for (let i = 0; i < n; i++) {
    const vals = rows.map(r => r.values[i]);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const variance = vals.reduce((sum, v) => sum + (v - mean) ** 2, 0) / vals.length;
    means[i] = mean;
    stds[i] = Math.sqrt(variance) || 1; // guards a stat everyone happens to share equally (0 spread)
  }
  return rows.map(r => ({ ...r, z: r.values.map((v, i) => (v - means[i]) / stds[i]) }));
}

function euclideanDist(a, b) {
  return Math.sqrt(a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0));
}

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return function () {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function kMeansPlusPlusInit(points, k, rand) {
  const centers = [points[Math.floor(rand() * points.length)]];
  while (centers.length < k) {
    const distSq = points.map(p => Math.min(...centers.map(c => euclideanDist(p, c) ** 2)));
    const total = distSq.reduce((a, b) => a + b, 0);
    if (total === 0) { centers.push(points[Math.floor(rand() * points.length)]); continue; }
    let r = rand() * total, idx = 0;
    for (; idx < distSq.length - 1; idx++) { r -= distSq[idx]; if (r <= 0) break; }
    centers.push(points[idx]);
  }
  return centers;
}

function kMeans(points, k, seed) {
  const rand = seededRandom(seed);
  let centers = kMeansPlusPlusInit(points, k, rand);
  let assignments = new Array(points.length).fill(-1);
  for (let iter = 0; iter < 100; iter++) {
    const next = points.map(p => {
      let best = 0, bestDist = Infinity;
      centers.forEach((c, ci) => {
        const d = euclideanDist(p, c);
        if (d < bestDist) { bestDist = d; best = ci; }
      });
      return best;
    });
    const changed = next.some((a, i) => a !== assignments[i]);
    assignments = next;
    centers = centers.map((c, ci) => {
      const members = points.filter((_, i) => assignments[i] === ci);
      return members.length > 0 ? c.map((_, d) => members.reduce((s, m) => s + m[d], 0) / members.length) : c;
    });
    if (!changed) break;
  }
  return { centers, assignments };
}

const PLAY_STYLE_DESCRIPTORS = {
  off: { high: "Scorer", low: "Still warming up" },
  def: { high: "Lockdown Defender", low: "Defense to grow" },
  ast: { high: "Playmaker", low: "Shoot-first" },
  reb: { high: "Glass-Cleaner", low: "Perimeter-minded" },
  stocks: { high: "Disruptor", low: "Quiet on D" }
};

function describePlayStyleCluster(center) {
  const ranked = PLAY_STYLE_FEATURES
    .map((f, i) => ({ feature: f, z: center[i] }))
    .sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  const top = ranked.slice(0, 2).filter(r => Math.abs(r.z) >= 0.35);
  const words = top.map(r => (r.z >= 0 ? PLAY_STYLE_DESCRIPTORS[r.feature.key].high : PLAY_STYLE_DESCRIPTORS[r.feature.key].low)).filter(Boolean);
  const label = words.length > 0 ? [...new Set(words)].join(" / ") : "Balanced / Role Player";
  // Plain-language gloss of the same top features the label above was built from — the label
  // itself is a nickname, not self-explanatory (a "Ghost" reads as an insult until you know it
  // means "below-average Stocks"), so this spells out which real stat earned it and which
  // direction, in the same order the label lists them.
  const explain = top.length > 0
    ? top.map(r => `${r.z >= 0 ? "above" : "below"}-average ${r.feature.label}`).join(", ")
    : "no stat far enough from average to stand out";
  return { label, explain };
}

function computePlayerStyleClusters() {
  const rows = computePlayerStyleFeatures();
  if (rows.length < PLAY_STYLE_MIN_PLAYERS) return null;
  const standardized = standardizePlayStyleFeatures(rows);
  const points = standardized.map(r => r.z);
  const k = Math.min(4, Math.max(2, Math.floor(rows.length / 3)));
  // Several seeded (not random) restarts, keeping whichever converges to the lowest total squared
  // distance from each point to its own cluster's center — the standard k-means quality measure —
  // since Lloyd's algorithm above can still settle into a locally-good-but-not-best assignment
  // depending on where it started.
  let best = null;
  for (let seed = 1; seed <= 8; seed++) {
    const { centers, assignments } = kMeans(points, k, seed * 97 + rows.length);
    const inertia = points.reduce((sum, p, i) => sum + euclideanDist(p, centers[assignments[i]]) ** 2, 0);
    if (!best || inertia < best.inertia) best = { centers, assignments };
  }
  return best.centers
    .map((center, ci) => ({
      ...describePlayStyleCluster(center),
      members: standardized.filter((_, i) => best.assignments[i] === ci)
    }))
    .filter(c => c.members.length > 0)
    .sort((a, b) => b.members.length - a.members.length);
}

// Each qualifying player against the league average on each stat, in standard deviations. Honest and stable: no
// grouping step to flip with one game, and no nicknames. "Stands out" is 0.75 or more either way.
function computePlayerStrengths() {
  const rows = computePlayerStyleFeatures();
  if (rows.length < PLAY_STYLE_MIN_PLAYERS) return null;
  const z = standardizePlayStyleFeatures(rows);
  return z.map(r => ({
    player: r.player,
    gp: r.gp,
    stats: PLAY_STYLE_FEATURES.map((f, i) => ({ label: f.label, z: r.z[i], value: r.values[i] }))
  }));
}

function renderPlayStyleClusters() {
  const wrap = document.getElementById("playStyleClusters");
  if (!wrap) return;
  const clusters = computePlayerStyleClusters();
  if (!clusters) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    wrap.innerHTML = `<p class="empty-state">Needs at least ${PLAY_STYLE_MIN_PLAYERS} players with ${PLAY_STYLE_MIN_GP}+ qualifying games to cluster yet.</p>`;
    return;
  }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <div class="play-style-clusters">
      ${clusters.map(c => `
        <div class="play-style-cluster">
          <h4>${escapeHtml(c.label)} <span class="hint" style="margin:0">(${c.members.length})</span></h4>
          <p class="hint play-style-explain">${escapeHtml(c.explain)}</p>
          <ul>${c.members.map(m => `<li>${playerLink(m.player.id, m.player.name)}</li>`).join("")}</ul>
        </div>
      `).join("")}
    </div>
  `;
}

function computeTwoWayRankOverSeason() {
  const qualifyingGames = state.games.filter(isQualifyingGame);
  const dates = [...new Set(qualifyingGames.map(g => g.date).filter(Boolean))].sort();
  const series = {}; // playerId -> [{date, rank, twoWay}], chronological
  dates.forEach(date => {
    const gamesSoFar = qualifyingGames.filter(g => g.date <= date);
    const snapshot = state.players.map(p => {
      const playerGames = gamesSoFar.filter(g => g.teamA.includes(p.id) || g.teamB.includes(p.id));
      if (playerGames.length === 0) return null;
      return { player: p, twoWay: computeRateSummaryForGames(p.id, playerGames).twoWayPer25 };
    }).filter(Boolean);
    snapshot.sort((a, b) => b.twoWay - a.twoWay);
    snapshot.forEach((s, i) => {
      (series[s.player.id] = series[s.player.id] || []).push({ date, rank: i + 1, twoWay: s.twoWay });
    });
  });
  return { dates, series };
}

function pooleanMinParties(maxParties) {
  return Math.max(3, Math.ceil(maxParties * 0.2));
}

function pooleanRankAfter(count) {
  const nights = [...POOLEAN_RANKINGS].sort((x, y) => x.date.localeCompare(y.date));
  const pcts = {};
  nights.slice(0, count).forEach(n => n.players.forEach(p => (pcts[p.slug] = pcts[p.slug] || []).push(p.pct)));
  const maxParties = Math.max(0, ...Object.values(pcts).map(v => v.length));
  const min = pooleanMinParties(maxParties);
  const order = Object.entries(pcts).filter(([, v]) => v.length >= min)
    .map(([slug, v]) => ({ slug, avg: v.reduce((x, y) => x + y, 0) / v.length }))
    .sort((x, y) => y.avg - x.avg);
  return { ranks: Object.fromEntries(order.map((e, i) => [e.slug, i + 1])), fieldSize: order.length, min };
}

function computePlayerOverallRank(playerId) {
  if (typeof POOLEAN_RANKINGS === "undefined" || POOLEAN_RANKINGS.length === 0) return null;
  const now = pooleanRankAfter(POOLEAN_RANKINGS.length);
  const rank = now.ranks[playerId];
  if (!rank) return null;
  const before = POOLEAN_RANKINGS.length > 1 ? pooleanRankAfter(POOLEAN_RANKINGS.length - 1).ranks[playerId] : null;
  return { rank, fieldSize: now.fieldSize, min: now.min, delta: before ? before - rank : null }; // positive: moved up
}

function computeNightClimber(date) {
  if (typeof POOLEAN_RANKINGS === "undefined") return null;
  const dates = POOLEAN_RANKINGS.map(n => n.date).sort();
  const count = dates.indexOf(date) + 1;
  if (count < 2) return null;
  const night = POOLEAN_RANKINGS.find(n => n.date === date);
  const before = pooleanRankAfter(count - 1).ranks, after = pooleanRankAfter(count).ranks;
  let best = null;
  night.players.forEach(p => {
    if (!before[p.slug] || !after[p.slug]) return;
    const delta = before[p.slug] - after[p.slug];
    if (delta > 0 && (!best || delta > best.delta)) best = { slug: p.slug, from: before[p.slug], to: after[p.slug], delta };
  });
  return best;
}

function renderPlayerRankPill(playerId) {
  const wrap = document.getElementById("playerRankPill");
  if (!wrap) return;
  const rank = computePlayerOverallRank(playerId);
  const summary = computePowerRankingSummary(playerId);
  const parts = [];
  if (rank) {
    const arrow = rank.delta === null || rank.delta === 0 ? "" : rank.delta > 0
      ? `<span class="player-rank-pill-up">▲${rank.delta}</span>` : `<span class="player-rank-pill-down">▼${Math.abs(rank.delta)}</span>`;
    parts.push(`<span class="player-rank-pill-main" title="Real site power ranking for the ${escapeHtml(String(selectedPooleanSeason))} season, among the ${rank.fieldSize} players with ${rank.min}+ parties. The arrow is the move from the latest party night.">Old site power rank #${rank.rank} of ${rank.fieldSize} in ${escapeHtml(String(selectedPooleanSeason))}</span>${arrow}`);
  }
  if (summary) parts.push(`<span class="player-rank-pill-attendance">${icon("calendar")} ${summary.of} part${summary.of === 1 ? "y" : "ies"} in ${escapeHtml(String(selectedPooleanSeason))}</span>`);
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  wrap.innerHTML = parts.join("");
}

function renderTwoWayRankChart() {
  const wrap = document.getElementById("twoWayRankChart");
  if (!wrap) return;
  const { dates, series } = computeTwoWayRankOverSeason();
  const playerIds = Object.keys(series);
  if (dates.length === 0 || playerIds.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No games logged yet.</p>';
    return;
  }
  // H bumped up from an earlier 360 — this chart lives paired in a .panel-row (half-width) next
  // to League Shot Heatmap, and at that squeezed width the old H rendered genuinely tiny (an SVG
  // with width:100% scales its height to match its own viewBox aspect ratio, so a wide, short
  // viewBox stays short no matter how little width it actually gets). Taller viewBox, same W,
  // means more vertical room between rank rows too — a real readability win, not just a size one.
  const W = 680, H = 520, PAD_L = 32, PAD_R = 96, PAD_T = 16, PAD_B = 34;
  const plotW = W - PAD_L - PAD_R, plotH = H - PAD_T - PAD_B;
  const maxRank = Math.max(1, ...playerIds.flatMap(pid => series[pid].map(p => p.rank)));
  const xScale = i => dates.length === 1 ? PAD_L + plotW / 2 : PAD_L + (i / (dates.length - 1)) * plotW;
  // Rank 1 at the top — a "climbing" line reads as improving, matching how a real standings
  // table already reads (1st at the top), not an arbitrary choice of which way is "up."
  const yScale = rank => PAD_T + ((rank - 1) / Math.max(1, maxRank - 1)) * plotH;
  const dateIndex = {};
  dates.forEach((d, i) => dateIndex[d] = i);

  const linesSvg = playerIds.map(pid => {
    const player = state.players.find(p => p.id === pid);
    if (!player) return "";
    const points = series[pid];
    const hue = avatarHueForPlayer(pid);
    const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"}${xScale(dateIndex[p.date])},${yScale(p.rank)}`).join(" ");
    const dotsSvg = points.map(p => `
      <g>
        <title>${escapeHtml(player.name)}: #${p.rank} as of ${escapeHtml(formatDateDisplay(p.date))} (${p.twoWay.toFixed(1)} Two-Way/G)</title>
        ${svgAvatarDot(player, xScale(dateIndex[p.date]), yScale(p.rank), 8, p.rank)}
      </g>
    `).join("");
    const last = points[points.length - 1];
    // Lighter/more saturated than the 55%/42% used for avatars and the quadrant-scatter dots
    // elsewhere — those sit on colored circles with a contrasting ring, but a thin line has to
    // read against the raw dark panel background on its own, and 42% lightness is genuinely hard
    // to see for the blue/purple end of the hue wheel specifically, which sits close in tone to
    // this app's own dark navy background.
    const labelSvg = `<text x="${xScale(dateIndex[last.date]) + 12}" y="${yScale(last.rank)}" dominant-baseline="central" class="rank-line-label" style="fill:hsl(${hue}, 70%, 62%)">${escapeHtml(player.name)}</text>`;
    return `<path d="${pathD}" style="stroke:hsl(${hue}, 70%, 62%)" class="rank-line-path" />${dotsSvg}${labelSvg}`;
  }).join("");

  const labelEvery = Math.max(1, Math.ceil(dates.length / 6));
  const xLabelsSvg = dates.map((d, i) => (i % labelEvery !== 0 && i !== dates.length - 1) ? "" : `
    <text x="${xScale(i)}" y="${H - PAD_B + 16}" text-anchor="middle" class="quadrant-axis-label">${escapeHtml(formatDateDisplay(d))}</text>
  `).join("");
  const yTicksSvg = Array.from({ length: maxRank }, (_, i) => i + 1).map(r =>
    `<text x="${PAD_L - 8}" y="${yScale(r) + 3}" text-anchor="end" class="quadrant-axis-label">${r}</text>`
  ).join("");

  // security-ok: SVG whose interpolations are computed coordinates, numbers and prebuilt SVG pieces that escape their labels
  wrap.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="quadrant-svg">
      <line x1="${PAD_L}" y1="${PAD_T}" x2="${PAD_L}" y2="${H - PAD_B}" class="quadrant-axis" />
      <line x1="${PAD_L}" y1="${H - PAD_B}" x2="${W - PAD_R}" y2="${H - PAD_B}" class="quadrant-axis" />
      ${yTicksSvg}
      ${linesSvg}
      ${xLabelsSvg}
      <text x="${PAD_L - 10}" y="${PAD_T - 4}" text-anchor="end" class="quadrant-axis-label">Rank</text>
    </svg>
  `;
}

function computeMatchupGrid() {
  const cellTotals = {}; // "scorerId|defenderId" -> { fgm, fga }
  const scorerTotals = {}; // scorerId -> attempts, for sorting rows by sample size
  const defenderTotals = {}; // defenderId -> attempts, for sorting columns by sample size
  state.games.filter(isQualifyingGame).forEach(g => {
    g.scoringEvents.forEach(ev => {
      (ev.defenderIds || []).forEach(defenderId => {
        const key = `${ev.scorerId}|${defenderId}`;
        const cell = cellTotals[key] = cellTotals[key] || { fgm: 0, fga: 0 };
        cell.fga++;
        if (ev.made !== false) cell.fgm++;
        scorerTotals[ev.scorerId] = (scorerTotals[ev.scorerId] || 0) + 1;
        defenderTotals[defenderId] = (defenderTotals[defenderId] || 0) + 1;
      });
    });
  });
  const scorers = Object.keys(scorerTotals)
    .map(id => state.players.find(p => p.id === id))
    .filter(Boolean)
    .sort((a, b) => scorerTotals[b.id] - scorerTotals[a.id]);
  const defenders = Object.keys(defenderTotals)
    .map(id => state.players.find(p => p.id === id))
    .filter(Boolean)
    .sort((a, b) => defenderTotals[b.id] - defenderTotals[a.id]);
  return {
    scorers,
    defenders,
    cellFor: (scorerId, defenderId) => cellTotals[`${scorerId}|${defenderId}`] || null
  };
}

function renderMatchupGrid() {
  const wrap = document.getElementById("matchupGrid");
  if (!wrap) return;
  const { scorers, defenders, cellFor } = computeMatchupGrid();
  if (scorers.length === 0 || defenders.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No shots with a tagged defender yet.</p>';
    return;
  }
  const headerHtml = defenders.map(d => `<th>${playerLink(d.id, d.name)}</th>`).join("");
  const rowsHtml = scorers.map(scorer => {
    const cellsHtml = defenders.map(defender => {
      const cell = cellFor(scorer.id, defender.id);
      if (!cell) return `<td class="matchup-grid-cell matchup-grid-empty">&#8212;</td>`;
      const fgPct = pct(cell.fgm, cell.fga);
      const hue = (fgPct / 100) * 120;
      const opacity = Math.min(0.85, 0.32 + cell.fga * 0.08);
      return `<td class="matchup-grid-cell" style="background: color-mix(in oklab, color-mix(in oklab, var(--neg), var(--pos) ${hue / 120 * 100}%) ${opacity * 100}%, transparent)" title="${escapeHtml(scorer.name)} vs. ${escapeHtml(defender.name)}: ${cell.fgm}/${cell.fga}">${fgPct}%</td>`;
    }).join("");
    return `<tr><td class="sticky-col">${playerLink(scorer.id, scorer.name)}</td>${cellsHtml}</tr>`;
  }).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <div class="table-scroll">
      <table class="matchup-table matchup-grid-table">
        <thead><tr><th class="sticky-col">Scorer &#8595; / Defender &#8594;</th>${headerHtml}</tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function computePassingChemistryPair(passerId, scorerId, combos, zonePpa) {
  let shots = 0, actualPts = 0, xpts = 0, openCount = 0;
  const typeCounts = {};
  state.games.filter(isQualifyingGame).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      if (ev.passerId !== passerId || ev.scorerId !== scorerId) return;
      const x = xptsForShot(ev, combos, zonePpa);
      if (x === null) return;
      shots++;
      actualPts += ev.made !== false ? ev.points : 0;
      xpts += x;
      if (ev.contestLevel === "none" || ev.contestLevel === "beat" || ev.contestLevel === "light") openCount++;
      const type = effShotType(ev);
      if (type) typeCounts[type] = (typeCounts[type] || 0) + 1;
    });
  });
  if (shots === 0) return null;
  const mostCommon = Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0];
  return {
    shots, actualPts, xpts, added: actualPts - xpts,
    openRate: pct(openCount, shots),
    mostCommonType: mostCommon ? shotTypeLabel(mostCommon[0]) : "—",
  };
}

const PASSING_CHEMISTRY_ROWS = [
  { label: "Shots Created", accessor: d => d.shots },
  { label: "xPTS Created", accessor: d => d.xpts.toFixed(1) },
  { label: "Actual Points", accessor: d => d.actualPts },
  { label: "Shot-Making Added", accessor: d => `${d.added >= 0 ? "+" : ""}${d.added.toFixed(1)}` },
  { label: "Open-Shot Rate", accessor: d => formatPct(d.openRate) },
  { label: "Most Common Shot Type", accessor: d => d.mostCommonType },
];

function renderPassingChemistrySelects() {
  const sel1 = document.getElementById("chemistryPlayer1Select");
  const sel2 = document.getElementById("chemistryPlayer2Select");
  if (!sel1 || !sel2) return;
  const options = ['<option value="">Select a player…</option>']
    .concat([...state.players].sort((a, b) => a.name.localeCompare(b.name)).map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`))
    .join("");
  const prev1 = sel1.value, prev2 = sel2.value;
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  sel1.innerHTML = options;
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  sel2.innerHTML = options;
  sel1.value = prev1;
  sel2.value = prev2;
}

function renderPassingChemistryPair() {
  const wrap = document.getElementById("passingChemistryPairResult");
  if (!wrap) return;
  const id1 = document.getElementById("chemistryPlayer1Select")?.value;
  const id2 = document.getElementById("chemistryPlayer2Select")?.value;
  if (!id1 || !id2) { wrap.innerHTML = '<p class="empty-state">Pick two players above.</p>'; return; }
  if (id1 === id2) { wrap.innerHTML = '<p class="empty-state">Pick two different players.</p>'; return; }
  const p1 = state.players.find(p => p.id === id1), p2 = state.players.find(p => p.id === id2);
  if (!p1 || !p2) { wrap.innerHTML = ""; return; }
  const zonePpa = computeLeagueZonePointsPerAttempt();
  const combos = computeXptsCombos();
  const forward = computePassingChemistryPair(id1, id2, combos, zonePpa);
  const backward = computePassingChemistryPair(id2, id1, combos, zonePpa);
  const colHtml = d => d ? PASSING_CHEMISTRY_ROWS.map(r => `<tr><td>${escapeHtml(r.label)}</td><td>${r.accessor(d)}</td></tr>`).join("")
    : `<tr><td colspan="2" class="empty-state">No shots yet.</td></tr>`;
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `
    <table class="matchup-table compare-table">
      <thead><tr><th></th><th>${escapeHtml(p1.name)} &#8594; ${escapeHtml(p2.name)}</th><th>${escapeHtml(p2.name)} &#8594; ${escapeHtml(p1.name)}</th></tr></thead>
      <tbody>${PASSING_CHEMISTRY_ROWS.map((r, i) => `<tr><td class="compare-stat-label">${escapeHtml(r.label)}</td><td>${forward ? r.accessor(forward) : "—"}</td><td>${backward ? r.accessor(backward) : "—"}</td></tr>`).join("")}</tbody>
    </table>
  `;
}

function computePassingChemistryGrid(combos, zonePpa) {
  const cellTotals = {}; // "passerId|scorerId" -> { shots, xptsSum }
  const passerTotals = {}, scorerTotals = {};
  state.games.filter(isQualifyingGame).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      if (!ev.passerId || ev.passerId === "none") return;
      const x = xptsForShot(ev, combos, zonePpa);
      if (x === null) return;
      const key = `${ev.passerId}|${ev.scorerId}`;
      const cell = cellTotals[key] = cellTotals[key] || { shots: 0, xptsSum: 0 };
      cell.shots++;
      cell.xptsSum += x;
      passerTotals[ev.passerId] = (passerTotals[ev.passerId] || 0) + 1;
      scorerTotals[ev.scorerId] = (scorerTotals[ev.scorerId] || 0) + 1;
    });
  });
  const passers = Object.keys(passerTotals).map(id => state.players.find(p => p.id === id)).filter(Boolean).sort((a, b) => passerTotals[b.id] - passerTotals[a.id]);
  const scorers = Object.keys(scorerTotals).map(id => state.players.find(p => p.id === id)).filter(Boolean).sort((a, b) => scorerTotals[b.id] - scorerTotals[a.id]);
  return { passers, scorers, cellFor: (passerId, scorerId) => cellTotals[`${passerId}|${scorerId}`] || null };
}

const PASSING_CHEMISTRY_GRID_SCALE_MAX = 1.6;

function renderPassingChemistryGrid() {
  const wrap = document.getElementById("passingChemistryGrid");
  if (!wrap) return;
  const zonePpa = computeLeagueZonePointsPerAttempt();
  const combos = computeXptsCombos();
  const { passers, scorers, cellFor } = computePassingChemistryGrid(combos, zonePpa);
  if (passers.length === 0 || scorers.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No shots with a passer credited yet.</p>';
    return;
  }
  const headerHtml = scorers.map(s => `<th>${playerLink(s.id, s.name)}</th>`).join("");
  const rowsHtml = passers.map(passer => {
    const cellsHtml = scorers.map(scorer => {
      const cell = cellFor(passer.id, scorer.id);
      if (!cell) return `<td class="matchup-grid-cell matchup-grid-empty">&#8212;</td>`;
      const avgXpts = cell.xptsSum / cell.shots;
      const hue = Math.max(0, Math.min(1, avgXpts / PASSING_CHEMISTRY_GRID_SCALE_MAX)) * 120;
      const opacity = Math.min(0.85, 0.32 + cell.shots * 0.08);
      return `<td class="matchup-grid-cell" style="background: color-mix(in oklab, color-mix(in oklab, var(--neg), var(--pos) ${hue / 120 * 100}%) ${opacity * 100}%, transparent)" title="${escapeHtml(passer.name)} &#8594; ${escapeHtml(scorer.name)}: ${avgXpts.toFixed(2)} xPTS/pass over ${cell.shots} shot${cell.shots === 1 ? "" : "s"}">${avgXpts.toFixed(2)}</td>`;
    }).join("");
    return `<tr><td class="sticky-col">${playerLink(passer.id, passer.name)}</td>${cellsHtml}</tr>`;
  }).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <div class="table-scroll">
      <table class="matchup-table matchup-grid-table">
        <thead><tr><th class="sticky-col">Passer &#8595; / Scorer &#8594;</th>${headerHtml}</tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function computeWideOpenShooting() {
  const totals = {}; // playerId -> { pts, fga, totalFga, beat }
  state.games.filter(isQualifyingGame).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      const t = totals[ev.scorerId] = totals[ev.scorerId] || { pts: 0, fga: 0, totalFga: 0, beat: 0 };
      t.totalFga++;
      // Wide open means nobody is on the shot: no defender tagged, or the tagged defender got beat and is out of the play.
      const gotBeat = ev.contestLevel === "beat";
      if (!ev.defenderIds || ev.defenderIds.length === 0 || gotBeat) {
        t.fga++;
        if (gotBeat) t.beat++;
        if (ev.made !== false) t.pts += ev.points;
      }
    });
  });
  return Object.entries(totals)
    .map(([playerId, v]) => ({
      player: state.players.find(p => p.id === playerId),
      wideOpenFga: v.fga,
      beatFga: v.beat,
      totalFga: v.totalFga,
      share: pct(v.fga, v.totalFga),
      ts: v.fga > 0 ? trueShootingPct(v.pts, v.fga, 0) : null
    }))
    .filter(r => r.player && r.wideOpenFga > 0);
}

const WIDE_OPEN_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "wideOpenFga", label: "Wide-Open FGA", accessor: r => r.wideOpenFga },
  { key: "beatFga", label: "Of Those, Defender Got Beat", accessor: r => r.beatFga },
  { key: "share", label: "Share of FGA", accessor: r => r.share },
  { key: "ts", label: "TS%", accessor: r => r.ts }
];

let wideOpenSort = { key: "ts", dir: "desc" };

function renderWideOpenShootingPanel() {
  const headerRow = document.getElementById("wideOpenHeaderRow");
  if (!headerRow) return;
  renderSortableHeader(headerRow, WIDE_OPEN_COLUMNS, wideOpenSort, renderWideOpenShootingPanel);
  const body = document.getElementById("wideOpenBody");
  const rows = computeWideOpenShooting();
  const sortCol = WIDE_OPEN_COLUMNS.find(c => c.key === wideOpenSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), wideOpenSort.dir));
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.length === 0
    ? '<tr><td colspan="5" class="empty-state">No wide-open field goals yet.</td></tr>'
    : rows.map(r => `<tr><td>${playerLink(r.player.id, r.player.name)}</td><td>${r.wideOpenFga}</td><td>${r.beatFga}</td><td>${formatPct(r.share)}</td><td>${formatPct(r.ts)}</td></tr>`).join("");
}

function renderAssistSynergy() {
  const body = document.getElementById("assistSynergyBody");
  const rowLimit = Math.max(1, computeLeaderboard().filter(r => r.gp > 0).length);
  const rows = computeAssistConnections().slice(0, rowLimit);
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.length === 0
    ? '<tr><td colspan="3" class="empty-state">No assists logged yet.</td></tr>'
    : rows.map(r => `<tr><td>${playerLink(r.passer.id, r.passer.name)}</td><td>${playerLink(r.scorer.id, r.scorer.name)}</td><td>${r.count}</td></tr>`).join("");
}

function computeTeammateLiftMatrix() {
  const synergyByPlayer = {};
  state.players.forEach(p => { synergyByPlayer[p.id] = computeTeammateSynergy(p.id); });
  const cells = {}; // "rowId|colId" -> { lift, withGp, withoutGp }
  const involvedIds = new Set();
  let maxAbsLift = 0;
  state.players.forEach(colP => {
    (synergyByPlayer[colP.id] || []).forEach(s => {
      if (s.with.gp === 0 || s.without.gp === 0) return;
      const lift = s.with.twoWayPer25 - s.without.twoWayPer25;
      cells[`${s.teammate.id}|${colP.id}`] = { lift, withGp: s.with.gp, withoutGp: s.without.gp };
      involvedIds.add(s.teammate.id);
      involvedIds.add(colP.id);
      maxAbsLift = Math.max(maxAbsLift, Math.abs(lift));
    });
  });
  const players = state.players.filter(p => involvedIds.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
  return {
    players,
    maxAbsLift,
    cellFor: (rowId, colId) => cells[`${rowId}|${colId}`] || null
  };
}

function renderTeammateLiftMatrix() {
  const wrap = document.getElementById("teammateLiftMatrix");
  if (!wrap) return;
  const { players, cellFor, maxAbsLift } = computeTeammateLiftMatrix();
  if (players.length === 0) {
    wrap.innerHTML = '<p class="empty-state">Not enough With/Without games logged yet for any pairing.</p>';
    return;
  }
  const headerHtml = players.map(p => `<th>${playerLink(p.id, p.name)}</th>`).join("");
  const rowsHtml = players.map(rowP => {
    const cellsHtml = players.map(colP => {
      if (rowP.id === colP.id) return '<td class="matchup-grid-cell matchup-grid-empty">&#8212;</td>';
      const cell = cellFor(rowP.id, colP.id);
      if (!cell) return '<td class="matchup-grid-cell matchup-grid-empty">&#8212;</td>';
      const magnitude = maxAbsLift > 0 ? Math.abs(cell.lift) / maxAbsLift : 0;
      const opacity = 0.18 + magnitude * 0.62;
      const hue = cell.lift >= 0 ? 120 : 0;
      const sign = cell.lift >= 0 ? "+" : "";
      return `<td class="matchup-grid-cell" style="background: color-mix(in oklab, color-mix(in oklab, var(--neg), var(--pos) ${hue / 120 * 100}%) ${opacity * 100}%, transparent)" title="With ${escapeHtml(rowP.name)} on their team, ${escapeHtml(colP.name)}'s Two-Way/G is ${sign}${cell.lift.toFixed(1)} (${cell.withGp} with / ${cell.withoutGp} without)">${sign}${cell.lift.toFixed(1)}</td>`;
    }).join("");
    return `<tr><td class="sticky-col">${playerLink(rowP.id, rowP.name)}</td>${cellsHtml}</tr>`;
  }).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <div class="table-scroll">
      <table class="matchup-table matchup-grid-table">
        <thead><tr><th class="sticky-col">On team with &#8595; / Stat shown for &#8594;</th>${headerHtml}</tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

const TEAMMATE_CONTEXT_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "gp", label: "GP", accessor: r => r.gp },
  { key: "offRtg", label: "Off Rating/G", accessor: r => r.offRatingPer25 },
  { key: "teammateQuality", label: "Teammate Quality", accessor: r => r.teammateQuality },
  { key: "offMatchupDifficulty", label: "Off Matchup Difficulty", accessor: r => r.offMatchupDifficulty },
  { key: "defMatchupDifficulty", label: "Def Matchup Difficulty", accessor: r => r.defMatchupDifficulty },
  { key: "assistedPct", label: "Assisted%", accessor: r => r.assistedPct },
  { key: "avgAssisterQuality", label: "Avg Assister Quality", accessor: r => r.avgAssisterQuality }
];

let teammateContextSort = { key: "teammateQuality", dir: "desc" };

function computeTeammateContext() {
  return computeLeaderboard().filter(r => r.gp > 0).map(r => {
    const tq = computeTeammateQualityTrend(r.player.id);
    const omd = computeOffensiveMatchupDifficultyTrend(r.player.id);
    const dmd = computeDefensiveMatchupDifficultyTrend(r.player.id);
    const ab = computeAssistedByBreakdown(r.player.id);
    return {
      player: r.player, gp: r.gp, offRatingPer25: r.offRatingPer25,
      teammateQuality: tq.seasonAvg, offMatchupDifficulty: omd.seasonAvg, defMatchupDifficulty: dmd.seasonAvg,
      assistedPct: ab.assistedPct, avgAssisterQuality: ab.avgAssisterQuality
    };
  });
}

function renderTeammateContextPanel() {
  const headerRow = document.getElementById("teammateContextHeaderRow");
  if (!headerRow) return;
  renderSortableHeader(headerRow, TEAMMATE_CONTEXT_COLUMNS, teammateContextSort, renderTeammateContextPanel);
  const body = document.getElementById("teammateContextBody");
  const rows = computeTeammateContext();
  const sortCol = TEAMMATE_CONTEXT_COLUMNS.find(c => c.key === teammateContextSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), teammateContextSort.dir));
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.length === 0
    ? '<tr><td colspan="8" class="empty-state">No games with players yet.</td></tr>'
    : rows.map(r => `<tr>
        <td>${playerLink(r.player.id, r.player.name)}</td>
        <td>${r.gp}</td>
        <td>${r.offRatingPer25.toFixed(1)}</td>
        <td>${r.teammateQuality !== null ? r.teammateQuality.toFixed(1) : "—"}</td>
        <td>${r.offMatchupDifficulty !== null ? r.offMatchupDifficulty.toFixed(1) : "—"}</td>
        <td>${r.defMatchupDifficulty !== null ? r.defMatchupDifficulty.toFixed(1) : "—"}</td>
        <td>${r.assistedPct !== null ? formatPct(r.assistedPct) : "—"}</td>
        <td>${r.avgAssisterQuality !== null ? r.avgAssisterQuality.toFixed(1) : "—"}</td>
      </tr>`).join("");
}

const SHOT_ZONES = [
  { key: "close", label: "Close", cssClass: "shot-seg-close", makes: r => r.shooting.closeM, attempts: r => r.shooting.closeA },
  { key: "mid", label: "Midrange", cssClass: "shot-seg-mid", makes: r => r.shooting.midM, attempts: r => r.shooting.midA },
  { key: "line", label: "3PT Line", cssClass: "shot-seg-line", makes: r => r.shooting.tpArcM, attempts: r => r.shooting.tpArcA },
  { key: "deep", label: "3PT Deep", cssClass: "shot-seg-deep", makes: r => r.shooting.tpDeepM, attempts: r => r.shooting.tpDeepA }
];

const totalBandedAttempts = r => SHOT_ZONES.reduce((sum, z) => sum + z.attempts(r), 0);

const SHOT_ZONE_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  ...SHOT_ZONES.map(z => ({ key: z.key, label: z.label, accessor: r => pct(z.makes(r), z.attempts(r)) })),
  { key: "attempts", label: "Attempts", accessor: r => totalBandedAttempts(r) }
];

let shotZoneSort = { key: "attempts", dir: "desc" };

const LEAGUE_DIRECTION_MIN_FGA = 5;

function computeLeagueDirectionSplits() {
  const shooting = { left: { fgm: 0, fga: 0, fta: 0, pts: 0 }, right: { fgm: 0, fga: 0, fta: 0, pts: 0 } };
  const record = { left: { wins: 0, losses: 0, ties: 0 }, right: { wins: 0, losses: 0, ties: 0 } };
  state.games.filter(isQualifyingGame).forEach(game => {
    if (!game.teamADirection) return;
    const dirA = game.teamADirection;
    const dirB = dirA === "left" ? "right" : "left";
    [[game.teamA, dirA], [game.teamB, dirB]].forEach(([teamIds, dir]) => {
      teamIds.forEach(pid => {
        const sh = shootingStats(game, pid);
        shooting[dir].fgm += sh.fgm;
        shooting[dir].fga += sh.fga;
        shooting[dir].fta += sh.fta;
        const s = game.stats.find(st => st.playerId === pid);
        if (s) shooting[dir].pts += s.pts;
      });
    });
    const scoreA = teamScore(game, game.teamA);
    const scoreB = teamScore(game, game.teamB);
    if (scoreA > scoreB) { record[dirA].wins++; record[dirB].losses++; }
    else if (scoreB > scoreA) { record[dirB].wins++; record[dirA].losses++; }
    else { record[dirA].ties++; record[dirB].ties++; }
  });
  const build = dir => {
    const sh = shooting[dir];
    const rec = record[dir];
    const decided = rec.wins + rec.losses;
    return {
      fga: sh.fga,
      fgPct: sh.fga >= LEAGUE_DIRECTION_MIN_FGA ? pct(sh.fgm, sh.fga) : null,
      tsPct: sh.fga >= LEAGUE_DIRECTION_MIN_FGA ? trueShootingPct(sh.pts, sh.fga, sh.fta) : null,
      wins: rec.wins, losses: rec.losses, ties: rec.ties,
      winPct: decided > 0 ? pct(rec.wins, decided) : null,
    };
  };
  return { left: build("left"), right: build("right") };
}

function renderLeagueDirectionSplits() {
  const wrap = document.getElementById("leagueDirectionSplits");
  if (!wrap) return;
  const { left, right } = computeLeagueDirectionSplits();
  if (left.fga === 0 && right.fga === 0) {
    wrap.innerHTML = '<p class="empty-state">No games with a set direction yet. Set it per game in Stat Entry: "Where is Team A shooting?"</p>';
    return;
  }
  const recordText = r => `${r.wins}-${r.losses}${r.ties ? `-${r.ties}` : ""}`;
  const row = (label, r) => `<tr>
    <td>${label}</td>
    <td>${r.fga}</td>
    <td>${formatPct(r.fgPct)}</td>
    <td>${formatPct(r.tsPct)}</td>
    <td>${recordText(r)}</td>
    <td>${formatPct(r.winPct)}</td>
  </tr>`;
  let note = "";
  if (left.winPct !== null && right.winPct !== null) {
    const diff = left.winPct - right.winPct;
    if (Math.abs(diff) >= 15) {
      const better = diff > 0 ? directionLabel("left") : directionLabel("right");
      note = `<p class="hint" style="margin:8px 0 0">${Math.abs(diff)} points higher win rate shooting toward the ${escapeHtml(better.toLowerCase())} so far, worth watching if it holds up as more games get a direction set.</p>`;
    }
  }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <table class="matchup-table">
      <thead><tr><th>Direction</th><th>FGA</th><th>FG%</th><th>TS%</th><th>Record</th><th>Win%</th></tr></thead>
      <tbody>${row(directionLabel("left"), left)}${row(directionLabel("right"), right)}</tbody>
    </table>
    ${note}
  `;
}

function renderShotZonePanel() {
  const headerRow = document.getElementById("shotZoneHeaderRow");
  renderSortableHeader(headerRow, SHOT_ZONE_COLUMNS, shotZoneSort, renderShotZonePanel);
  // The Mix column is purely visual (a stacked bar has no single sortable number), so it's
  // appended after renderSortableHeader builds the real sortable headers rather than being one
  // of them.
  const mixTh = document.createElement("th");
  mixTh.textContent = "Mix";
  headerRow.appendChild(mixTh);

  const body = document.getElementById("shotZoneBody");
  const rows = computeLeaderboard().filter(r => totalBandedAttempts(r) > 0);
  const sortCol = SHOT_ZONE_COLUMNS.find(c => c.key === shotZoneSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), shotZoneSort.dir));

  if (rows.length === 0) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    body.innerHTML = `<tr><td colspan="${SHOT_ZONE_COLUMNS.length + 1}" class="empty-state">No field goals with a marked shot location yet.</td></tr>`;
    return;
  }
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.map(r => {
    const total = totalBandedAttempts(r);
    const zoneCellsHtml = SHOT_ZONES.map(z => {
      const a = z.attempts(r);
      const share = total > 0 ? Math.round((a / total) * 100) : 0;
      return `<td>${formatShootingSplit(z.makes(r), a)}${a > 0 ? `<br><span class="hint" style="margin:0">${share}% of shots</span>` : ""}</td>`;
    }).join("");
    const mixHtml = SHOT_ZONES.map(z => {
      const a = z.attempts(r);
      if (a === 0) return "";
      const share = (a / total) * 100;
      return `<div class="shot-seg ${z.cssClass}" style="width:${share}%"><title>${escapeHtml(r.player.name)}: ${a} ${escapeHtml(z.label)} attempt${a === 1 ? "" : "s"} (${Math.round(share)}%)</title></div>`;
    }).join("");
    return `<tr><td>${playerLink(r.player.id, r.player.name)}</td>${zoneCellsHtml}<td>${total}</td><td><div class="shot-selection-bar">${mixHtml}</div></td></tr>`;
  }).join("");
}

function computeDefensiveShotZoneRows() {
  const totals = {};
  state.players.forEach(p => {
    totals[p.id] = { closeM: 0, closeA: 0, midM: 0, midA: 0, tpArcM: 0, tpArcA: 0, tpDeepM: 0, tpDeepA: 0 };
  });
  state.games.filter(isQualifyingGame).forEach(game => {
    [...game.teamA, ...game.teamB].forEach(playerId => {
      const sh = defensiveShootingStats(game, playerId);
      const t = totals[playerId];
      if (!t) return;
      t.closeM += sh.closeM; t.closeA += sh.closeA;
      t.midM += sh.midM; t.midA += sh.midA;
      t.tpArcM += sh.tpArcM; t.tpArcA += sh.tpArcA;
      t.tpDeepM += sh.tpDeepM; t.tpDeepA += sh.tpDeepA;
    });
  });
  return state.players.map(p => ({ player: p, shooting: totals[p.id] }));
}

const DEFENSIVE_SHOT_ZONE_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  ...SHOT_ZONES.map(z => ({ key: z.key, label: z.label, accessor: r => pct(z.makes(r), z.attempts(r)) })),
  { key: "attempts", label: "Attempts", accessor: r => totalBandedAttempts(r) }
];

let defensiveShotZoneSort = { key: "attempts", dir: "desc" };

function renderDefensiveShotZonePanel() {
  const headerRow = document.getElementById("defensiveShotZoneHeaderRow");
  if (!headerRow) return;
  renderSortableHeader(headerRow, DEFENSIVE_SHOT_ZONE_COLUMNS, defensiveShotZoneSort, renderDefensiveShotZonePanel);
  const mixTh = document.createElement("th");
  mixTh.textContent = "Mix";
  headerRow.appendChild(mixTh);

  const body = document.getElementById("defensiveShotZoneBody");
  const rows = computeDefensiveShotZoneRows().filter(r => totalBandedAttempts(r) > 0);
  const sortCol = DEFENSIVE_SHOT_ZONE_COLUMNS.find(c => c.key === defensiveShotZoneSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), defensiveShotZoneSort.dir));

  if (rows.length === 0) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    body.innerHTML = `<tr><td colspan="${DEFENSIVE_SHOT_ZONE_COLUMNS.length + 1}" class="empty-state">No defended field goals with a marked shot location yet.</td></tr>`;
    return;
  }
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.map(r => {
    const total = totalBandedAttempts(r);
    const zoneCellsHtml = SHOT_ZONES.map(z => {
      const a = z.attempts(r);
      const share = total > 0 ? Math.round((a / total) * 100) : 0;
      return `<td>${formatShootingSplit(z.makes(r), a)}${a > 0 ? `<br><span class="hint" style="margin:0">${share}% of shots</span>` : ""}</td>`;
    }).join("");
    const mixHtml = SHOT_ZONES.map(z => {
      const a = z.attempts(r);
      if (a === 0) return "";
      const share = (a / total) * 100;
      return `<div class="shot-seg ${z.cssClass}" style="width:${share}%"><title>${escapeHtml(r.player.name)}: ${a} ${escapeHtml(z.label)} attempt${a === 1 ? "" : "s"} allowed (${Math.round(share)}%)</title></div>`;
    }).join("");
    return `<tr><td>${playerLink(r.player.id, r.player.name)}</td>${zoneCellsHtml}<td>${total}</td><td><div class="shot-selection-bar">${mixHtml}</div></td></tr>`;
  }).join("");
}

function computeLeagueTsOverTime() {
  const byDate = {};
  state.games.filter(isQualifyingGame).forEach(game => {
    let pts = 0, fga = 0, fta = 0;
    game.scoringEvents.forEach(ev => {
      const made = ev.made !== false;
      if (ev.points === 2 || ev.points === 3) {
        fga++;
        if (made) pts += ev.points;
      } else if (ev.points === 1) {
        fta++;
        if (made) pts += 1;
      }
    });
    const bucket = byDate[game.date] = byDate[game.date] || { pts: 0, fga: 0, fta: 0 };
    bucket.pts += pts;
    bucket.fga += fga;
    bucket.fta += fta;
  });
  return Object.entries(byDate)
    .map(([date, v]) => ({ date, ts: trueShootingPct(v.pts, v.fga, v.fta) }))
    .filter(d => d.ts !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
}

function renderLeagueTsChart() {
  const wrap = document.getElementById("leagueTsChart");
  if (!wrap) return;
  const points = computeLeagueTsOverTime();
  if (points.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No games logged yet.</p>';
    return;
  }
  const W = 560, H = 220, PAD_L = 34, PAD_R = 16, PAD_T = 16, PAD_B = 34;
  const plotW = W - PAD_L - PAD_R, plotH = H - PAD_T - PAD_B;
  const values = points.map(p => p.ts);
  const rawMin = Math.min(...values), rawMax = Math.max(...values);
  const span = Math.max(1, rawMax - rawMin);
  const yMin = Math.max(0, rawMin - span * 0.15);
  const yMax = Math.min(100, rawMax + span * 0.15 || rawMax + 5);
  const xScale = i => points.length === 1 ? PAD_L + plotW / 2 : PAD_L + (i / (points.length - 1)) * plotW;
  const yScale = v => PAD_T + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

  const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"}${xScale(i)},${yScale(p.ts)}`).join(" ");
  const dotsSvg = points.map((p, i) => `
    <circle cx="${xScale(i)}" cy="${yScale(p.ts)}" r="3.5" class="ts-line-dot">
      <title>${escapeHtml(formatDateDisplay(p.date))}: ${p.ts}% TS</title>
    </circle>
  `).join("");
  const labelEvery = Math.max(1, Math.ceil(points.length / 6));
  const xLabelsSvg = points.map((p, i) => (i % labelEvery !== 0 && i !== points.length - 1) ? "" : `
    <text x="${xScale(i)}" y="${H - PAD_B + 16}" text-anchor="middle" class="ts-line-axis-label">${escapeHtml(formatDateDisplay(p.date))}</text>
  `).join("");

  // security-ok: SVG whose interpolations are computed coordinates, numbers and prebuilt SVG pieces that escape their labels
  wrap.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="ts-line-svg">
      <line x1="${PAD_L}" y1="${PAD_T}" x2="${PAD_L}" y2="${H - PAD_B}" class="ts-line-axis" />
      <line x1="${PAD_L}" y1="${H - PAD_B}" x2="${W - PAD_R}" y2="${H - PAD_B}" class="ts-line-axis" />
      <text x="${PAD_L - 6}" y="${yScale(yMax) + 4}" text-anchor="end" class="ts-line-axis-label">${Math.round(yMax)}%</text>
      <text x="${PAD_L - 6}" y="${yScale(yMin) + 4}" text-anchor="end" class="ts-line-axis-label">${Math.round(yMin)}%</text>
      <path d="${pathD}" class="ts-line-path" />
      ${dotsSvg}
      ${xLabelsSvg}
    </svg>
  `;
}

const LEAGUE_TS_ZONES = [
  { key: "close", label: "Close" },
  { key: "mid", label: "Midrange" },
  { key: "arc", label: "3PT Line" },
  { key: "deep", label: "3PT Deep" }
];

function computeLeagueZonePointsPerAttempt() {
  const totals = {};
  LEAGUE_TS_ZONES.forEach(z => totals[z.key] = { pts: 0, fga: 0 });
  let allPts = 0, allFga = 0;
  state.games.filter(isQualifyingGame).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      const pts = ev.made !== false ? ev.points : 0;
      allPts += pts;
      allFga++;
      if (!ev.shotLocation) return;
      const bucket = totals[shotBand(ev.shotLocation, ev.points)];
      if (!bucket) return;
      bucket.fga++;
      bucket.pts += pts;
    });
  });
  const byZone = {};
  LEAGUE_TS_ZONES.forEach(z => { byZone[z.key] = totals[z.key].fga > 0 ? totals[z.key].pts / totals[z.key].fga : null; });
  // Overall league points-per-attempt (all zoned attempts pooled) is the fallback for a made/miss
  // shot with no marked location -- it still needs an expected value to be counted at all, and
  // "the league's overall average" is a more honest stand-in than silently dropping it, which
  // would just understate both a player's actual AND expected points by the same missing shots.
  return { byZone, overall: allFga > 0 ? allPts / allFga : null };
}

function computeExpectedPoints(playerId, zonePpa) {
  let actualPts = 0, expectedPts = 0, fga = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.scorerId !== playerId || (ev.points !== 2 && ev.points !== 3)) return;
      fga++;
      actualPts += ev.made !== false ? ev.points : 0;
      const xppa = ev.shotLocation && zonePpa.byZone[shotBand(ev.shotLocation, ev.points)] !== null
        ? zonePpa.byZone[shotBand(ev.shotLocation, ev.points)]
        : zonePpa.overall;
      if (xppa !== null && xppa !== undefined) expectedPts += xppa;
    });
  });
  if (fga === 0) return null;
  return { fga, actualPts, expectedPts, pointsOverExpected: actualPts - expectedPts };
}

const EXPECTED_POINTS_AGAINST_MIN_FGA = 10;

function computeExpectedPointsAgainst(playerId, zonePpa) {
  let actualPtsAllowed = 0, expectedPtsAllowed = 0, fga = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      if (!(ev.defenderIds || []).includes(playerId)) return;
      fga++;
      actualPtsAllowed += ev.made !== false ? ev.points : 0;
      const xppa = ev.shotLocation && zonePpa.byZone[shotBand(ev.shotLocation, ev.points)] !== null
        ? zonePpa.byZone[shotBand(ev.shotLocation, ev.points)]
        : zonePpa.overall;
      if (xppa !== null && xppa !== undefined) expectedPtsAllowed += xppa;
    });
  });
  if (fga < EXPECTED_POINTS_AGAINST_MIN_FGA) return null;
  return { fga, actualPtsAllowed, expectedPtsAllowed, pointsAllowedUnderExpected: expectedPtsAllowed - actualPtsAllowed };
}

const REAL_CONTESTED_MIN_FGA = 5;

function computeRealContestedDefense(playerId) {
  let made = 0, attempts = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      if (!(ev.defenderIds || []).includes(playerId)) return;
      if (ev.contestLevel !== "medium" && ev.contestLevel !== "heavy") return;
      attempts += defenderShare(ev);
      if (ev.made !== false) made += defenderShare(ev);
    });
  });
  if (attempts < REAL_CONTESTED_MIN_FGA) return null;
  return { made, attempts, fgPct: pct(made, attempts) };
}

function computeContestLevelFgSplit() {
  const buckets = { none: { m: 0, a: 0 }, beat: { m: 0, a: 0 }, light: { m: 0, a: 0 }, medium: { m: 0, a: 0 }, heavy: { m: 0, a: 0 } };
  state.games.filter(isQualifyingGame).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      const b = buckets[ev.contestLevel];
      if (!b) return;
      b.a++;
      if (ev.made !== false) b.m++;
    });
  });
  return Object.fromEntries(Object.entries(buckets).map(([k, b]) => [k, { ...b, fgPct: pct(b.m, b.a) }]));
}

const CONTEST_ENGAGEMENT_MIN_TAGGED = 5;

function computeContestLevelDistribution(playerId) {
  const counts = { beat: 0, light: 0, medium: 0, heavy: 0 };
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      if (!(ev.defenderIds || []).includes(playerId)) return;
      if (counts[ev.contestLevel] !== undefined) counts[ev.contestLevel]++;
    });
  });
  const tagged = counts.beat + counts.light + counts.medium + counts.heavy;
  const engaged = counts.medium + counts.heavy;
  return { counts, tagged, engagementRate: tagged >= CONTEST_ENGAGEMENT_MIN_TAGGED ? pct(engaged, tagged) : null };
}

const SHOOTER_QUALITY_GATE_FGA = 30;

function computeShooterQualityBaseline(playerId) {
  let pts = 0, fga = 0, fta = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    const sh = shootingStats(game, playerId);
    fga += sh.fga; fta += sh.fta;
    const s = game.stats.find(st => st.playerId === playerId);
    if (s) pts += s.pts;
  });
  return { fga, ts: trueShootingPct(pts, fga, fta) };
}

function computeShooterQualityGateStatus() {
  const baselines = state.players.map(p => computeShooterQualityBaseline(p.id)).filter(b => b.fga > 0);
  const ready = baselines.filter(b => b.fga >= SHOOTER_QUALITY_GATE_FGA).length;
  return { ready, total: baselines.length };
}

function computeShooterQualityAdjustedDefense(playerId, qualityMap) {
  const realContested = computeRealContestedDefense(playerId);
  if (!realContested) return null;
  let qualitySum = 0, n = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      if (!(ev.defenderIds || []).includes(playerId)) return;
      if (ev.contestLevel !== "medium" && ev.contestLevel !== "heavy") return;
      const q = qualityMap[ev.scorerId];
      if (!q || q.ts === null) return;
      qualitySum += q.ts;
      n++;
    });
  });
  if (n === 0) return null;
  const shooterQualityFaced = qualitySum / n;
  return { n, shooterQualityFaced, realContestedFgPct: realContested.fgPct, defenseAboveExpected: shooterQualityFaced - realContested.fgPct };
}

const DEFENDER_QUALITY_GATE_FGA = 8;

function computeDefenderQualityGateStatus() {
  const withVolume = state.players.map(p => computeRealContestedDefense(p.id)).filter(Boolean);
  const ready = withVolume.filter(d => d.attempts >= DEFENDER_QUALITY_GATE_FGA).length;
  return { ready, total: withVolume.length };
}

function computeScorerRealContestedFg(playerId) {
  let made = 0, attempts = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.scorerId !== playerId) return;
      if (ev.points !== 2 && ev.points !== 3) return;
      if (ev.contestLevel !== "medium" && ev.contestLevel !== "heavy") return;
      attempts++;
      if (ev.made !== false) made++;
    });
  });
  if (attempts < REAL_CONTESTED_MIN_FGA) return null;
  return { made, attempts, fgPct: pct(made, attempts) };
}

function computeDefenderQualityAdjustedOffense(playerId, defenseMap) {
  const own = computeScorerRealContestedFg(playerId);
  if (!own) return null;
  let qualitySum = 0, n = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.scorerId !== playerId) return;
      if (ev.points !== 2 && ev.points !== 3) return;
      if (ev.contestLevel !== "medium" && ev.contestLevel !== "heavy") return;
      (ev.defenderIds || []).forEach(defId => {
        const dq = defenseMap[defId];
        if (!dq) return;
        qualitySum += dq.fgPct;
        n++;
      });
    });
  });
  if (n === 0) return null;
  const defenderQualityFaced = qualitySum / n;
  return { n, defenderQualityFaced, ownFgPct: own.fgPct, offenseAboveExpected: own.fgPct - defenderQualityFaced };
}

const XPTS_MIN_COMBO_FGA = 5;

function computeXptsCombos() {
  const combos = {}; // "zone|shotType|contestLevel" -> { pts, fga }
  state.games.filter(isQualifyingGame).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      if (!ev.shotLocation) return;
      const zone = shotBand(ev.shotLocation, ev.points);
      const level = ev.contestLevel || "unreviewed";
      const key = `${zone}|${effShotType(ev) || "untyped"}|${level}`;
      // Each contest level is its own kind of look: a beaten defender gives an easy shot and a heavy contest a hard one, both far
      // from the zone average. Most zone x type x level groups are too small, so shots also pool by zone and level, then by level
      // alone, which xptsForShot falls back to before it ever uses the zone average.
      [key, `${zone}|*|${level}`, `*|*|${level}`].forEach(k => {
        const b = combos[k] = combos[k] || { pts: 0, fga: 0 };
        b.fga++;
        if (ev.made !== false) b.pts += ev.points;
      });
    });
  });
  return combos;
}

function xptsForShot(ev, combos, zonePpa) {
  if (ev.points !== 2 && ev.points !== 3) return null;
  const enough = k => combos[k] && combos[k].fga >= XPTS_MIN_COMBO_FGA ? combos[k].pts / combos[k].fga : null;
  const level = ev.contestLevel || "unreviewed";
  if (!ev.shotLocation) return enough(`*|*|${level}`) ?? zonePpa.overall;
  const zone = shotBand(ev.shotLocation, ev.points);
  const pooled = enough(`${zone}|${effShotType(ev) || "untyped"}|${level}`) ?? enough(`${zone}|*|${level}`) ?? enough(`*|*|${level}`);
  if (pooled !== null) return pooled;
  const zoneVal = zonePpa.byZone[zone];
  return zoneVal !== null && zoneVal !== undefined ? zoneVal : zonePpa.overall;
}

const SHOT_MAKING_ADDED_MIN_FGA = 5;

function computeShotMakingAdded(playerId, combos, zonePpa) {
  let attempts = 0, actualPts = 0, xpts = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.scorerId !== playerId) return;
      const x = xptsForShot(ev, combos, zonePpa);
      if (x === null) return;
      attempts++;
      actualPts += ev.made !== false ? ev.points : 0;
      xpts += x;
    });
  });
  if (attempts < SHOT_MAKING_ADDED_MIN_FGA) return null;
  return { attempts, actualPts, xpts, added: actualPts - xpts, addedPerAttempt: (actualPts - xpts) / attempts };
}

const SHOT_MAKING_ADDED_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "attempts", label: "Attempts", accessor: r => r.sma.attempts },
  { key: "actual", label: "Actual Pts", accessor: r => r.sma.actualPts },
  { key: "xpts", label: "xPTS", accessor: r => r.sma.xpts, display: r => r.sma.xpts.toFixed(1) },
  { key: "added", label: "Shot-Making Added", accessor: r => r.sma.added, display: r => `${r.sma.added >= 0 ? "+" : ""}${r.sma.added.toFixed(1)}` },
  { key: "addedper", label: "Added per Attempt", accessor: r => r.sma.addedPerAttempt, display: r => `${r.sma.addedPerAttempt >= 0 ? "+" : ""}${r.sma.addedPerAttempt.toFixed(2)}` },
];

let shotMakingAddedSort = { key: "addedper", dir: "desc" };

function computeShotMakingAddedRows() {
  const zonePpa = computeLeagueZonePointsPerAttempt();
  const combos = computeXptsCombos();
  return state.players.map(player => {
    const sma = computeShotMakingAdded(player.id, combos, zonePpa);
    return sma ? { player, sma } : null;
  }).filter(Boolean);
}

function renderShotMakingAddedPanel() {
  const headerRow = document.getElementById("shotMakingAddedHeaderRow");
  const body = document.getElementById("shotMakingAddedBody");
  if (!body) return;
  renderSortableHeader(headerRow, SHOT_MAKING_ADDED_COLUMNS, shotMakingAddedSort, renderShotMakingAddedPanel);
  const rows = computeShotMakingAddedRows();
  if (rows.length === 0) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    body.innerHTML = `<tr><td colspan="6" class="empty-state">Nobody has ${SHOT_MAKING_ADDED_MIN_FGA}+ qualifying field goal attempts yet.</td></tr>`;
    return;
  }
  const sortCol = SHOT_MAKING_ADDED_COLUMNS.find(c => c.key === shotMakingAddedSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), shotMakingAddedSort.dir));
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  body.innerHTML = rows.map(r => `<tr>
    <td>${playerLink(r.player.id, r.player.name)}</td>
    <td>${r.sma.attempts}</td>
    <td>${r.sma.actualPts}</td>
    <td>${r.sma.xpts.toFixed(1)}</td>
    <td>${r.sma.added >= 0 ? "+" : ""}${r.sma.added.toFixed(1)}</td>
    <td>${r.sma.addedPerAttempt >= 0 ? "+" : ""}${r.sma.addedPerAttempt.toFixed(2)}</td>
  </tr>`).join("");
}

function computeShotMakingAddedOverSeason(combos, zonePpa) {
  const qualifyingGames = [...state.games].filter(isQualifyingGame).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const dates = [...new Set(qualifyingGames.map(g => g.date).filter(Boolean))].sort();
  const running = {};
  const series = {};
  dates.forEach(date => {
    qualifyingGames.filter(g => g.date === date).forEach(game => {
      game.scoringEvents.forEach(ev => {
        const x = xptsForShot(ev, combos, zonePpa);
        if (x === null) return;
        const added = (ev.made !== false ? ev.points : 0) - x;
        running[ev.scorerId] = (running[ev.scorerId] || 0) + added;
      });
    });
    state.players.forEach(p => {
      if (running[p.id] === undefined) return;
      (series[p.id] = series[p.id] || []).push({ date, added: running[p.id] });
    });
  });
  return { dates, series };
}

function renderShotMakingAddedChart() {
  const wrap = document.getElementById("shotMakingAddedChart");
  if (!wrap) return;
  const zonePpa = computeLeagueZonePointsPerAttempt();
  const combos = computeXptsCombos();
  const { dates, series } = computeShotMakingAddedOverSeason(combos, zonePpa);
  const playerIds = Object.keys(series);
  if (dates.length === 0 || playerIds.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No games logged yet.</p>';
    return;
  }
  const W = 680, H = 460, PAD_L = 44, PAD_R = 96, PAD_T = 16, PAD_B = 34;
  const plotW = W - PAD_L - PAD_R, plotH = H - PAD_T - PAD_B;
  const allAdded = playerIds.flatMap(pid => series[pid].map(p => p.added));
  const minAdded = Math.min(0, ...allAdded), maxAdded = Math.max(0, ...allAdded);
  const range = Math.max(1, maxAdded - minAdded);
  const xScale = i => dates.length === 1 ? PAD_L + plotW / 2 : PAD_L + (i / (dates.length - 1)) * plotW;
  const yScale = added => PAD_T + (1 - (added - minAdded) / range) * plotH;
  const dateIndex = {};
  dates.forEach((d, i) => dateIndex[d] = i);

  const linesSvg = playerIds.map(pid => {
    const player = state.players.find(p => p.id === pid);
    if (!player) return "";
    const points = series[pid];
    const hue = avatarHueForPlayer(pid);
    const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"}${xScale(dateIndex[p.date])},${yScale(p.added)}`).join(" ");
    const dotsSvg = points.map(p => `
      <g>
        <title>${escapeHtml(player.name)}: ${p.added >= 0 ? "+" : ""}${p.added.toFixed(1)} as of ${escapeHtml(formatDateDisplay(p.date))}</title>
        ${svgAvatarDot(player, xScale(dateIndex[p.date]), yScale(p.added), 8, null)}
      </g>
    `).join("");
    const last = points[points.length - 1];
    const labelSvg = `<text x="${xScale(dateIndex[last.date]) + 12}" y="${yScale(last.added)}" dominant-baseline="central" class="rank-line-label" style="fill:hsl(${hue}, 70%, 62%)">${escapeHtml(player.name)}</text>`;
    return `<path d="${pathD}" style="stroke:hsl(${hue}, 70%, 62%)" class="rank-line-path" />${dotsSvg}${labelSvg}`;
  }).join("");

  const labelEvery = Math.max(1, Math.ceil(dates.length / 6));
  const xLabelsSvg = dates.map((d, i) => (i % labelEvery !== 0 && i !== dates.length - 1) ? "" : `
    <text x="${xScale(i)}" y="${H - PAD_B + 16}" text-anchor="middle" class="quadrant-axis-label">${escapeHtml(formatDateDisplay(d))}</text>
  `).join("");
  const zeroY = yScale(0);

  // security-ok: SVG whose interpolations are computed coordinates, numbers and prebuilt SVG pieces that escape their labels
  wrap.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="quadrant-svg">
      <line x1="${PAD_L}" y1="${PAD_T}" x2="${PAD_L}" y2="${H - PAD_B}" class="quadrant-axis" />
      <line x1="${PAD_L}" y1="${H - PAD_B}" x2="${W - PAD_R}" y2="${H - PAD_B}" class="quadrant-axis" />
      <line x1="${PAD_L}" y1="${zeroY}" x2="${W - PAD_R}" y2="${zeroY}" class="quadrant-axis" stroke-dasharray="4 4" />
      ${linesSvg}
      ${xLabelsSvg}
      <text x="${PAD_L - 10}" y="${PAD_T - 4}" text-anchor="end" class="quadrant-axis-label">Added</text>
    </svg>
  `;
}

const SHOT_CREATION_MIN_FGA = 5;

function computeTrueSelfCreationRate(playerId) {
  let selfCreated = 0, assisted = 0;
  let selfCreatedNoHeave = 0, assistedNoHeave = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.scorerId !== playerId) return;
      if (ev.points !== 2 && ev.points !== 3) return;
      const isSelf = ev.passerId === "none";
      if (isSelf) selfCreated++; else if (ev.passerId) assisted++;
      if (effShotType(ev) === "deepHeave") return;
      if (isSelf) selfCreatedNoHeave++; else if (ev.passerId) assistedNoHeave++;
    });
  });
  const total = selfCreated + assisted;
  const totalNoHeave = selfCreatedNoHeave + assistedNoHeave;
  return {
    total, selfCreated, assisted,
    selfCreatedPct: total >= SHOT_CREATION_MIN_FGA ? pct(selfCreated, total) : null,
    noHeaves: {
      total: totalNoHeave, selfCreated: selfCreatedNoHeave, assisted: assistedNoHeave,
      selfCreatedPct: totalNoHeave >= SHOT_CREATION_MIN_FGA ? pct(selfCreatedNoHeave, totalNoHeave) : null,
    },
  };
}

const REAL_PLAYMAKING_MIN = 3;

function computeRealPlaymakingVolume(playerId) {
  let shotsCreated = 0, pointsGenerated = 0, oldAssists = 0, combinedPoints = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    combinedPoints += paceOf(game);
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      if (ev.assistId === playerId && ev.made !== false) oldAssists++;
      if (ev.passerId !== playerId) return;
      shotsCreated++;
      if (ev.made !== false) pointsGenerated += ev.points;
    });
  });
  const per25 = value => combinedPoints > 0 ? (value / combinedPoints) * PER : 0;
  if (shotsCreated < REAL_PLAYMAKING_MIN) return null;
  return {
    shotsCreated, pointsGenerated, oldAssists,
    shotsCreatedPer25: per25(shotsCreated), pointsGeneratedPer25: per25(pointsGenerated), oldAssistsPer25: per25(oldAssists),
  };
}

const PASS_OPENNESS_WEIGHT = { none: 1.3, beat: 1.3, light: 1.1, medium: 0.9, heavy: 0.7 };

const PASS_QUALITY_MIN_VOLUME = 3;

function computeWeightedPassQuality(playerId, zonePpa) {
  let volume = 0, rated = 0, qualitySum = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      if (ev.passerId !== playerId) return;
      const zoneValue = ev.shotLocation && zonePpa.byZone[shotBand(ev.shotLocation, ev.points)] !== null
        ? zonePpa.byZone[shotBand(ev.shotLocation, ev.points)]
        : zonePpa.overall;
      const openness = PASS_OPENNESS_WEIGHT[ev.contestLevel];
      if (zoneValue === null || zoneValue === undefined || openness === undefined) return;
      volume++;
      // A contested shot the shooter held first is on the shooter: still a pass, but left out of its quality.
      if (ev.catchAndShoot === false && (ev.contestLevel === "medium" || ev.contestLevel === "heavy")) return;
      rated++;
      qualitySum += zoneValue * openness;
    });
  });
  if (volume < PASS_QUALITY_MIN_VOLUME || rated === 0) return null;
  return { volume, avgQuality: qualitySum / rated };
}

const TAKEAWAY_WINDOW_SECONDS = 15;

function computePointsOffTakeaways(playerId) {
  let takeaways = 0, pointsOff = 0, noTimestamp = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    const myTeam = game.teamA.includes(playerId) ? game.teamA : game.teamB;
    game.stealEvents.filter(ev => ev.playerId === playerId).forEach(ev => {
      takeaways++;
      const hasTimestamp = ev.videoTime !== null && ev.videoTime !== undefined;
      if (!hasTimestamp) { noTimestamp++; return; }
      const windowEnd = ev.videoTime + TAKEAWAY_WINDOW_SECONDS;
      game.scoringEvents.forEach(sc => {
        if (sc.made === false || !myTeam.includes(sc.scorerId)) return;
        if (sc.videoTime === null || sc.videoTime === undefined) return;
        if (sc.videoTime < ev.videoTime || sc.videoTime > windowEnd) return;
        pointsOff += sc.points;
      });
    });
  });
  if (takeaways === 0) return null;
  return { takeaways, pointsOff, noTimestamp, perTakeaway: pointsOff / takeaways };
}

const POINTS_OFF_TAKEAWAYS_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "takeaways", label: "Takeaways", accessor: r => r.pointsOffTakeaways.takeaways },
  { key: "pointsoff", label: "Points Off", accessor: r => r.pointsOffTakeaways.pointsOff },
  { key: "pertakeaway", label: "Per Takeaway", accessor: r => r.pointsOffTakeaways.perTakeaway },
];

let pointsOffTakeawaysSort = { key: "pointsoff", dir: "desc" };

function renderPointsOffTakeawaysPanel() {
  const headerRow = document.getElementById("pointsOffTakeawaysHeaderRow");
  if (!headerRow) return;
  renderSortableHeader(headerRow, POINTS_OFF_TAKEAWAYS_COLUMNS, pointsOffTakeawaysSort, renderPointsOffTakeawaysPanel);
  const rows = computeLeaderboard().filter(r => r.pointsOffTakeaways !== null);
  const sortCol = POINTS_OFF_TAKEAWAYS_COLUMNS.find(c => c.key === pointsOffTakeawaysSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), pointsOffTakeawaysSort.dir));
  const totalNoTimestamp = rows.reduce((sum, r) => sum + r.pointsOffTakeaways.noTimestamp, 0);
  const summaryEl = document.getElementById("pointsOffTakeawaysSummary");
  if (summaryEl) {
    summaryEl.textContent = totalNoTimestamp > 0
      ? `${totalNoTimestamp} steal${totalNoTimestamp === 1 ? "" : "s"} had no video timestamp and couldn't be checked for a quick score afterward (still counted toward Takeaways, never toward Points Off).`
      : "";
  }
  const body = document.getElementById("pointsOffTakeawaysBody");
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.length === 0
    ? '<tr><td colspan="4" class="empty-state">No steals logged yet.</td></tr>'
    : rows.map(r => `<tr><td>${playerLink(r.player.id, r.player.name)}</td><td>${r.pointsOffTakeaways.takeaways}</td><td>${r.pointsOffTakeaways.pointsOff}</td><td>${r.pointsOffTakeaways.perTakeaway.toFixed(2)}</td></tr>`).join("");
}

const TURNOVER_CREDIT_MIN_POOL = 5;

function computeTurnoverCreditRate(playerId) {
  let credited = 0, teamTotal = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    const oppTeam = game.teamA.includes(playerId) ? game.teamB : game.teamA;
    const forced = game.turnoverEvents.filter(ev => oppTeam.includes(ev.playerId) && !ev.missEventId);
    teamTotal += forced.length;
    credited += forced.filter(ev => ev.opponentId === playerId).length;
  });
  if (teamTotal < TURNOVER_CREDIT_MIN_POOL) return null;
  return { credited, teamTotal, rate: pct(credited, teamTotal) };
}

function computeShotAttemptDifferential(playerId) {
  const games = qualifyingGamesForPlayer(playerId).filter(g => !g.stoppedEarly);
  if (games.length === 0) return null;
  let forSum = 0, againstSum = 0;
  games.forEach(game => {
    const myTeam = game.teamA.includes(playerId) ? game.teamA : game.teamB;
    const oppTeam = game.teamA.includes(playerId) ? game.teamB : game.teamA;
    const isFga = ev => ev.points === 2 || ev.points === 3;
    forSum += game.scoringEvents.filter(ev => myTeam.includes(ev.scorerId) && isFga(ev)).length;
    againstSum += game.scoringEvents.filter(ev => oppTeam.includes(ev.scorerId) && isFga(ev)).length;
  });
  return { gp: games.length, forTotal: forSum, againstTotal: againstSum, diffPerGame: (forSum - againstSum) / games.length };
}

function computeReboundDifferential(playerId) {
  const games = qualifyingGamesForPlayer(playerId).filter(g => !g.stoppedEarly);
  if (games.length === 0) return null;
  let forSum = 0, againstSum = 0;
  games.forEach(game => {
    const myTeam = game.teamA.includes(playerId) ? game.teamA : game.teamB;
    const oppTeam = game.teamA.includes(playerId) ? game.teamB : game.teamA;
    const teamRebs = ids => ids.reduce((sum, id) => {
      const s = game.stats.find(st => st.playerId === id);
      return sum + (s ? s.oreb + s.dreb : 0);
    }, 0);
    forSum += teamRebs(myTeam);
    againstSum += teamRebs(oppTeam);
  });
  return { gp: games.length, forTotal: forSum, againstTotal: againstSum, diffPerGame: (forSum - againstSum) / games.length };
}

const REBOUND_BATTLE_MIN_CONTESTS = 5;

function computeReboundBattleRecord() {
  const totals = {}; // playerId -> { wins, losses }
  state.games.filter(isQualifyingGame).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.made !== false || !ev.rebounderId || ev.turnoverEventId) return;
      const contesters = ev.reboundContesterIds || [];
      if (contesters.length === 0) return; // no-contest or untagged -- not a real battle
      const w = totals[ev.rebounderId] = totals[ev.rebounderId] || { wins: 0, losses: 0 };
      w.wins++;
      contesters.forEach(id => {
        const l = totals[id] = totals[id] || { wins: 0, losses: 0 };
        l.losses++;
      });
    });
  });
  return Object.entries(totals)
    .map(([playerId, v]) => {
      const total = v.wins + v.losses;
      return { player: state.players.find(p => p.id === playerId), wins: v.wins, losses: v.losses, total, winPct: pct(v.wins, total) };
    })
    .filter(r => r.player && r.total >= REBOUND_BATTLE_MIN_CONTESTS);
}

function computeReboundContestRate(playerId) {
  let real = 0, noContest = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.made !== false || ev.rebounderId !== playerId || ev.turnoverEventId) return;
      if ((ev.reboundContesterIds || []).length > 0) real++;
      else if (ev.reboundNoContest) noContest++;
    });
  });
  const total = real + noContest;
  if (total === 0) return null;
  return { real, noContest, total, contestRate: pct(real, total) };
}

function computeReboundBattleGrid() {
  const winsAgainst = {}; // "winnerId|loserId" -> count of times winner beat loser
  const playerTotals = {}; // playerId -> total battles involved in (win or loss), for sort order
  state.games.filter(isQualifyingGame).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.made !== false || !ev.rebounderId || ev.turnoverEventId) return;
      const contesters = ev.reboundContesterIds || [];
      if (contesters.length === 0) return;
      contesters.forEach(loserId => {
        const key = `${ev.rebounderId}|${loserId}`;
        winsAgainst[key] = (winsAgainst[key] || 0) + 1;
        playerTotals[ev.rebounderId] = (playerTotals[ev.rebounderId] || 0) + 1;
        playerTotals[loserId] = (playerTotals[loserId] || 0) + 1;
      });
    });
  });
  // Same min-contests gate as Rebound Battle Record -- a player below the real threshold doesn't
  // get a row/column at all, not just a hidden one, since even one real matchup cell involving
  // them would be undersampled noise dressed up as a grid.
  const players = Object.keys(playerTotals)
    .filter(id => playerTotals[id] >= REBOUND_BATTLE_MIN_CONTESTS)
    .map(id => state.players.find(p => p.id === id))
    .filter(Boolean)
    .sort((a, b) => playerTotals[b.id] - playerTotals[a.id]);
  return {
    players,
    cellFor: (rowId, colId) => {
      const wins = winsAgainst[`${rowId}|${colId}`] || 0;
      const losses = winsAgainst[`${colId}|${rowId}`] || 0;
      const total = wins + losses;
      if (total === 0) return null;
      return { wins, losses, total, winPct: pct(wins, total) };
    }
  };
}

const REBOUND_BATTLE_RECORD_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "wins", label: "W", accessor: r => r.wins },
  { key: "losses", label: "L", accessor: r => r.losses },
  { key: "total", label: "Total", accessor: r => r.total },
  { key: "winpct", label: "Win%", accessor: r => r.winPct },
  { key: "contestrate", label: "Contest Rate", accessor: r => r.contestRate === null ? -1 : r.contestRate },
];

let reboundBattleRecordSort = { key: "winpct", dir: "desc" };

function renderReboundBattleRecordPanel() {
  const headerRow = document.getElementById("reboundBattleRecordHeaderRow");
  if (!headerRow) return;
  renderSortableHeader(headerRow, REBOUND_BATTLE_RECORD_COLUMNS, reboundBattleRecordSort, renderReboundBattleRecordPanel);
  const body = document.getElementById("reboundBattleRecordBody");
  const rows = computeReboundBattleRecord().map(r => {
    const rate = computeReboundContestRate(r.player.id);
    return { ...r, contestRate: rate ? rate.contestRate : null };
  });
  const sortCol = REBOUND_BATTLE_RECORD_COLUMNS.find(c => c.key === reboundBattleRecordSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), reboundBattleRecordSort.dir));
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.length === 0
    ? `<tr><td colspan="6" class="empty-state">Nobody has ${REBOUND_BATTLE_MIN_CONTESTS}+ real rebound contests yet.</td></tr>`
    : rows.map(r => `<tr>
        <td><button type="button" class="icon-btn rebound-battle-player-btn" data-player-id="${escapeHtml(r.player.id)}" style="padding:0;font-weight:700;color:var(--accent)">${escapeHtml(r.player.name)}</button></td>
        <td>${r.wins}</td>
        <td>${r.losses}</td>
        <td>${r.total}</td>
        <td>${formatPct(r.winPct)}</td>
        <td>${r.contestRate === null ? "—" : formatPct(r.contestRate)}</td>
      </tr>`).join("");
  body.querySelectorAll(".rebound-battle-player-btn").forEach(btn => {
    btn.addEventListener("click", () => openPlayerDetail(btn.dataset.playerId));
  });
}

function renderReboundBattleGridPanel() {
  const wrap = document.getElementById("reboundBattleGrid");
  if (!wrap) return;
  const { players, cellFor } = computeReboundBattleGrid();
  if (players.length === 0) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    wrap.innerHTML = `<p class="empty-state">Nobody has ${REBOUND_BATTLE_MIN_CONTESTS}+ real rebound contests yet.</p>`;
    return;
  }
  const headerHtml = players.map(p => `<th>${playerLink(p.id, p.name)}</th>`).join("");
  const rowsHtml = players.map(row => {
    const cellsHtml = players.map(col => {
      if (row.id === col.id) return `<td class="matchup-grid-cell matchup-grid-empty">&#8212;</td>`;
      const cell = cellFor(row.id, col.id);
      if (!cell) return `<td class="matchup-grid-cell matchup-grid-empty">&#8212;</td>`;
      const hue = (cell.winPct / 100) * 120;
      const opacity = Math.min(0.85, 0.32 + cell.total * 0.08);
      return `<td class="matchup-grid-cell" style="background: color-mix(in oklab, color-mix(in oklab, var(--neg), var(--pos) ${hue / 120 * 100}%) ${opacity * 100}%, transparent)" title="${escapeHtml(row.name)} vs. ${escapeHtml(col.name)}: ${cell.wins}-${cell.losses}">${cell.winPct}%</td>`;
    }).join("");
    return `<tr><td class="sticky-col">${playerLink(row.id, row.name)}</td>${cellsHtml}</tr>`;
  }).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <div class="table-scroll">
      <table class="matchup-table matchup-grid-table">
        <thead><tr><th class="sticky-col">Wins &#8595; / Against &#8594;</th>${headerHtml}</tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function computePaceAndPpp(playerId) {
  const games = qualifyingGamesForPlayer(playerId).filter(g => !g.stoppedEarly);
  if (games.length === 0) return null;
  let totalPlays = 0, totalPts = 0;
  games.forEach(game => {
    const myTeam = game.teamA.includes(playerId) ? game.teamA : game.teamB;
    const plays = game.scoringEvents.filter(ev => myTeam.includes(ev.scorerId)).length
      + game.turnoverEvents.filter(ev => myTeam.includes(ev.playerId) && !ev.missEventId).length
      + game.stealEvents.filter(ev => myTeam.includes(ev.playerId)).length;
    const pts = myTeam.reduce((sum, pid) => {
      const s = game.stats.find(st => st.playerId === pid);
      return sum + (s ? s.pts : 0);
    }, 0);
    totalPlays += plays;
    totalPts += pts;
  });
  if (totalPlays === 0) return null;
  return { gp: games.length, pace: totalPlays / games.length, ppp: totalPts / totalPlays };
}

const WIN_SHARES_FEATURES = [
  { key: "pts", label: "Points", sign: 1, extract: (s, sh, def) => s.pts },
  { key: "fga", label: "Shot Attempts", sign: -1, extract: (s, sh, def) => sh.fga },
  { key: "oreb", label: "Off Rebounds", sign: 1, extract: (s, sh, def) => s.oreb },
  { key: "dreb", label: "Def Rebounds", sign: 1, extract: (s, sh, def) => s.dreb },
  { key: "ast", label: "Assists", sign: 1, prior: 0.5, extract: (s, sh, def) => s.ast },
  { key: "tov", label: "Turnovers", sign: -1, extract: (s, sh, def) => s.liveBallTov },
  { key: "stops", label: "Stops", sign: 1, extract: (s, sh, def) => def.stops - (def.beatMisses || 0) },
  { key: "ptsAllowed", label: "Pts Allowed", sign: -1, extract: (s, sh, def) => def.ptsAllowed },
];

function winSharesRegressionRows() {
  const rows = [];
  state.games.filter(isQualifyingGame).forEach(game => {
    // A stopped-early game's margin isn't a real outcome to fit against (see
    // poolean-stopped-early-spec.md), so it doesn't belong in the regression's own training data
    // any more than it belongs in the per-player win-shares calculation below.
    if (game.scoringEvents.length === 0 || game.stoppedEarly) return;
    const scoreA = teamScore(game, game.teamA);
    const scoreB = teamScore(game, game.teamB);
    [...game.teamA.map(id => ({ id, own: scoreA, opp: scoreB })),
     ...game.teamB.map(id => ({ id, own: scoreB, opp: scoreA }))].forEach(({ id, own, opp }) => {
      const s = getOrCreatePlayerStats(game, id);
      const sh = shootingStats(game, id);
      const def = gameDefenseStats(game, id);
      rows.push({ features: WIN_SHARES_FEATURES.map(f => f.extract(s, sh, def)), margin: own - opp });
    });
  });
  return rows;
}

// Plain loops, same order of additions as the map/reduce they replaced, so the results are identical. The win-shares fit below
// calls these about a million times, and that fit was most of the wait the first time the Leaderboard opened.
function matVec(M, v) {
  const out = new Array(M.length);
  for (let i = 0; i < M.length; i++) {
    const row = M[i];
    let sum = 0;
    for (let j = 0; j < row.length; j++) sum += row[j] * v[j];
    out[i] = sum;
  }
  return out;
}

function dotProduct(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

function largestEigenvalue(M, iterations = 200) {
  let v = M.map(() => 1);
  for (let it = 0; it < iterations; it++) {
    const Mv = matVec(M, v);
    const norm = Math.sqrt(dotProduct(Mv, Mv)) || 1;
    v = Mv.map(x => x / norm);
  }
  return dotProduct(v, matVec(M, v));
}

function standardizeColumns(X) {
  const n = X.length, k = X[0].length;
  const means = new Array(k).fill(0), stds = new Array(k).fill(0);
  for (let j = 0; j < k; j++) means[j] = X.reduce((sum, row) => sum + row[j], 0) / n;
  for (let j = 0; j < k; j++) {
    const variance = X.reduce((sum, row) => sum + (row[j] - means[j]) ** 2, 0) / n;
    stds[j] = Math.sqrt(variance) || 1; // guards a column with zero variance (e.g. all-zero stat)
  }
  return { Z: X.map(row => row.map((x, j) => (x - means[j]) / stds[j])), means, stds };
}

function projectedRidge(Z, yc, bounds, priorsStd, alphaVec, iterations = 1500) {
  const n = Z.length, k = bounds.length;
  const ZtZ = Array.from({ length: k }, (_, a) =>
    Array.from({ length: k }, (_, b) => {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += Z[i][a] * Z[i][b];
      return sum;
    })
  );
  const Zty = new Array(k).fill(0);
  for (let i = 0; i < n; i++) for (let a = 0; a < k; a++) Zty[a] += Z[i][a] * yc[i];

  const step = 1 / (2 * (largestEigenvalue(ZtZ) + Math.max(...alphaVec))); // Lipschitz-safe step size
  let w = priorsStd.slice(); // start from the prior rather than 0 -- purely an initialization,
                              // doesn't change what the optimizer converges to
  for (let it = 0; it < iterations; it++) {
    const ZtZw = matVec(ZtZ, w);
    const next = new Array(k);
    let moved = false;
    for (let j = 0; j < k; j++) {
      const wj = w[j];
      const grad = 2 * (ZtZw[j] - Zty[j]) + 2 * alphaVec[j] * (wj - priorsStd[j]);
      next[j] = Math.min(bounds[j][1], Math.max(bounds[j][0], wj - step * grad));
      if (next[j] !== wj) moved = true;
    }
    w = next;
    // Once a step changes nothing, every later step would repeat it exactly, so stopping here gives the same answer.
    if (!moved) break;
  }
  return w;
}

function fitSignConstrainedRidge(rows, alphaVec) {
  const n = rows.length;
  const k = WIN_SHARES_FEATURES.length;
  if (n < k + 1) return null;
  const X = rows.map(r => r.features);
  const y = rows.map(r => r.margin);
  const { Z, means, stds } = standardizeColumns(X);
  const yMean = y.reduce((a, b) => a + b, 0) / n;
  const yc = y.map(v => v - yMean);
  const bounds = WIN_SHARES_FEATURES.map(f => f.sign > 0 ? [0, Infinity] : [-Infinity, 0]);
  // A raw-scale prior (e.g. 0.4 points per assist) needs converting into the same standardized
  // space the optimizer actually runs in: since w_raw = w_std/std, the equivalent w_std is
  // prior_raw * std.
  const priorsStd = WIN_SHARES_FEATURES.map((f, j) => (f.prior || 0) * stds[j]);
  const wStd = projectedRidge(Z, yc, bounds, priorsStd, alphaVec);
  // Un-standardize: z_j = (x_j - mean_j)/std_j, so a fit of y ~ b0std + sum(wStd_j * z_j) is
  // equivalent to y ~ (b0std - sum(wStd_j * mean_j/std_j)) + sum((wStd_j/std_j) * x_j).
  const weights = {};
  WIN_SHARES_FEATURES.forEach((f, j) => { weights[f.key] = wStd[j] / stds[j]; });
  const intercept = yMean - WIN_SHARES_FEATURES.reduce((sum, f, j) => sum + weights[f.key] * means[j], 0);
  return { intercept, weights };
}

function predictMargin(features, fit) {
  return WIN_SHARES_FEATURES.reduce((sum, f, j) => sum + fit.weights[f.key] * features[j], fit.intercept);
}

function computeR2(actual, predicted) {
  const n = actual.length;
  const mean = actual.reduce((a, b) => a + b, 0) / n;
  const ssTot = actual.reduce((sum, v) => sum + (v - mean) ** 2, 0);
  const ssRes = actual.reduce((sum, v, i) => sum + (v - predicted[i]) ** 2, 0);
  return ssTot > 0 ? 1 - ssRes / ssTot : 0;
}

function pearsonCorrelation(a, b) {
  const n = a.length;
  const meanA = a.reduce((x, y) => x + y, 0) / n;
  const meanB = b.reduce((x, y) => x + y, 0) / n;
  let num = 0, denA = 0, denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA, db = b[i] - meanB;
    num += da * db; denA += da * da; denB += db * db;
  }
  const den = Math.sqrt(denA * denB);
  return den > 0 ? num / den : 0;
}

function leaveOneOutDiagnostics(rows, alphaVec) {
  const n = rows.length;
  const predicted = [];
  for (let i = 0; i < n; i++) {
    const trainRows = rows.slice(0, i).concat(rows.slice(i + 1));
    const fit = fitSignConstrainedRidge(trainRows, alphaVec);
    if (!fit) return null;
    predicted.push(predictMargin(rows[i].features, fit));
  }
  const actual = rows.map(r => r.margin);
  return { r2: computeR2(actual, predicted), correlation: pearsonCorrelation(actual, predicted) };
}

const WIN_SHARES_ALPHA_GRID = [0.1, 1, 3, 10, 30, 100];

const WIN_SHARES_AST_ALPHA_GRID = [0.1, 1, 3, 10, 30, 100, 300, 1000, 3000];

function alphaVectorFor(globalAlpha, astAlpha) {
  return WIN_SHARES_FEATURES.map(f => f.key === "ast" ? astAlpha : globalAlpha);
}

let winSharesWeightsCache = null;

// The fit takes about 0.1 s (more on a phone) and only changes when the games behind it do, so the phone keeps the last fit with a
// fingerprint of the exact rows it came from and reuses it while they match: the numbers are the same as fitting again (2026-11-28).
const WIN_SHARES_FIT_KEY = "pooleanWinSharesFit";
function winSharesRowsKey(rows) {
  let h = 0x811c9dc5;
  const text = JSON.stringify(rows.map(r => [r.features, r.margin]));
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${rows.length}:${text.length}:${h.toString(36)}`;
}
// The build works out the fit for the published league data and ships it (`virtual:win-shares-fit`, vite.config.ts), so a first
// visit does not have to: used only while it was made from the same rows (2026-12-13).
let winSharesFitSeed = null;
export function setWinSharesFitSeed(seed) { winSharesFitSeed = seed && seed.key && seed.fit ? seed : null; }
export function winSharesFitRecord() {
  const rows = winSharesRegressionRows();
  return { key: winSharesRowsKey(rows), fit: computeWinSharesWeightsUncached(rows) };
}
function keptWinSharesFit(key) {
  try {
    const kept = JSON.parse(localStorage.getItem(WIN_SHARES_FIT_KEY) || "null");
    if (kept && kept.key === key && kept.fit) return kept.fit;
  } catch { /* no storage: fit as usual */ }
  return winSharesFitSeed && winSharesFitSeed.key === key ? winSharesFitSeed.fit : null;
}
// Whether the fit is at hand without fitting (kept on the phone or shipped for these rows).
export function winSharesFitKept() {
  return winSharesWeightsCache !== null || keptWinSharesFit(winSharesRowsKey(winSharesRegressionRows())) !== null;
}
function computeWinSharesWeights() {
  if (winSharesWeightsCache !== null) return winSharesWeightsCache;
  const rows = winSharesRegressionRows();
  const key = winSharesRowsKey(rows);
  const kept = keptWinSharesFit(key);
  if (kept) return (winSharesWeightsCache = kept);
  winSharesWeightsCache = computeWinSharesWeightsUncached(rows);
  try {
    const fit = winSharesWeightsCache;
    const finite = fit && Number.isFinite(fit.intercept) && Object.values(fit.weights).every(Number.isFinite);
    if (finite) localStorage.setItem(WIN_SHARES_FIT_KEY, JSON.stringify({ key, fit }));
  } catch { /* storage full or blocked: nothing to keep */ }
  return winSharesWeightsCache;
}

function computeWinSharesWeightsUncached(rows = winSharesRegressionRows()) {
  if (rows.length < WIN_SHARES_FEATURES.length + 1) return null;

  // Stage 1: one shared alpha for every feature (assists included, at this stage) -- same search
  // as before the feature-specific refinement below.
  let bestGlobal = null;
  WIN_SHARES_ALPHA_GRID.forEach(alpha => {
    const diag = leaveOneOutDiagnostics(rows, alphaVectorFor(alpha, alpha));
    if (diag && (!bestGlobal || diag.r2 > bestGlobal.diag.r2)) bestGlobal = { alpha, diag };
  });
  if (!bestGlobal) return null;

  // Stage 2: assists gets its OWN regularization strength (feature-specific shrinkage, a standard
  // technique -- not the same move as hand-picking a weight), holding every other feature's alpha
  // fixed at the stage-1 global value. Chosen the same honest way: whichever value gives the best
  // leave-one-out R², so a stronger pull toward the assist prior only wins if cross-validation
  // actually supports it -- if the data genuinely doesn't support shrinking assists harder, this
  // stage will land back near the global value on its own, which is itself an honest result, not
  // a failure of the mechanism.
  let bestAst = null;
  WIN_SHARES_AST_ALPHA_GRID.forEach(astAlpha => {
    const diag = leaveOneOutDiagnostics(rows, alphaVectorFor(bestGlobal.alpha, astAlpha));
    if (diag && (!bestAst || diag.r2 > bestAst.diag.r2)) bestAst = { astAlpha, diag };
  });
  if (!bestAst) return null;

  const fit = fitSignConstrainedRidge(rows, alphaVectorFor(bestGlobal.alpha, bestAst.astAlpha));
  if (!fit) return null;
  return {
    ...fit,
    alpha: bestGlobal.alpha,
    astAlpha: bestAst.astAlpha,
    looR2: bestAst.diag.r2,
    looCorrelation: bestAst.diag.correlation,
    n: rows.length,
  };
}

function playerMarginContribution(s, sh, def, fit) {
  return WIN_SHARES_FEATURES.reduce((sum, f) => sum + fit.weights[f.key] * f.extract(s, sh, def), fit.intercept);
}

function computeWinShares(playerId, weights) {
  if (!weights) return null;
  const games = qualifyingGamesForPlayer(playerId).filter(g => g.scoringEvents.length > 0 && !g.stoppedEarly);
  if (games.length === 0) return null;
  let total = 0;
  games.forEach(game => {
    const onA = game.teamA.includes(playerId);
    const myTeam = onA ? game.teamA : game.teamB;
    const scoreA = teamScore(game, game.teamA);
    const scoreB = teamScore(game, game.teamB);
    const won = onA ? scoreA > scoreB : scoreB > scoreA;
    if (!won) return;
    const contribs = myTeam.map(pid => ({
      pid, c: Math.max(0, playerMarginContribution(
        getOrCreatePlayerStats(game, pid), shootingStats(game, pid), gameDefenseStats(game, pid), weights,
      )),
    }));
    const sum = contribs.reduce((acc, c) => acc + c.c, 0);
    const mine = contribs.find(c => c.pid === playerId).c;
    total += sum > 0 ? mine / sum : 1 / myTeam.length;
  });
  return { gp: games.length, winShares: total };
}

function renderWinSharesModelPanel() {
  const wrap = document.getElementById("winSharesModelPanel");
  if (!wrap) return;
  const weights = computeWinSharesWeights();
  if (!weights) {
    wrap.innerHTML = '<p class="empty-state">Not enough reviewed, non-stopped-early games yet to fit this model.</p>';
    return;
  }
  const rows = WIN_SHARES_FEATURES.map(f => {
    const w = weights.weights[f.key];
    const atFloor = Math.abs(w) < 1e-6;
    return `<tr><td>${escapeHtml(f.label)}</td><td>${w >= 0 ? "+" : ""}${w.toFixed(3)}${atFloor ? ' <span class="hint" style="margin:0">(0: no independent signal yet)</span>' : ""}</td></tr>`;
  }).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <p class="hint" style="margin-top:0">Fit from <strong>${weights.n}</strong> player-games. Alpha (regularization strength): <strong>${weights.alpha}</strong>, except Assists, which gets its own separately-tuned strength (<strong>${weights.astAlpha}</strong>) so its prior can have real pull rather than being technically present but functionally inert. Leave-one-out R&sup2;: <strong>${weights.looR2.toFixed(2)}</strong>. Leave-one-out correlation (predicted vs. actual margin): <strong>${weights.looCorrelation.toFixed(2)}</strong>.</p>
    <div class="table-scroll">
      <table class="matchup-table">
        <thead><tr><th>Stat</th><th>Fitted Weight</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

function computeLeagueTsByZone() {
  const totals = {};
  LEAGUE_TS_ZONES.forEach(z => totals[z.key] = { pts: 0, fga: 0 });
  state.games.filter(isQualifyingGame).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (!ev.shotLocation || (ev.points !== 2 && ev.points !== 3)) return;
      const bucket = totals[shotBand(ev.shotLocation, ev.points)];
      if (!bucket) return;
      bucket.fga++;
      if (ev.made !== false) bucket.pts += ev.points;
    });
  });
  return LEAGUE_TS_ZONES.map(z => ({
    key: z.key,
    label: z.label,
    fga: totals[z.key].fga,
    ts: totals[z.key].fga > 0 ? trueShootingPct(totals[z.key].pts, totals[z.key].fga, 0) : null
  }));
}

function renderLeagueTsByZoneChart() {
  const wrap = document.getElementById("leagueTsByZoneChart");
  if (!wrap) return;
  const zones = computeLeagueTsByZone();
  if (zones.every(z => z.fga === 0)) {
    wrap.innerHTML = '<p class="empty-state">No field goals with a marked shot location yet.</p>';
    return;
  }
  const W = 420, H = 220, PAD_L = 16, PAD_R = 16, PAD_T = 26, PAD_B = 32;
  const plotW = W - PAD_L - PAD_R, plotH = H - PAD_T - PAD_B;
  const gap = 18;
  const barW = (plotW - gap * (zones.length - 1)) / zones.length;
  // TS% is mathematically uncapped at 100 — a small, hot-from-three sample can clear it (e.g. 1
  // make on 1 three-point attempt is pts/(2*fga) = 3/2 = 150%). The ceiling scales up to fit
  // whatever the data actually produced instead of assuming 100 is always the max.
  const ceiling = Math.max(100, ...zones.map(z => z.ts ?? 0)) * 1.08;
  const yScale = v => PAD_T + plotH - (v / ceiling) * plotH;

  const barsSvg = zones.map((z, i) => {
    const x = PAD_L + i * (barW + gap);
    const val = z.ts ?? 0;
    const y = yScale(val);
    const h = (PAD_T + plotH) - y;
    const fill = z.ts === null ? "var(--surface-muted)" : `hsl(${Math.min(120, (val / 100) * 120)}, 85%, 42%)`;
    return `
      <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="3" fill="${fill}">
        <title>${escapeHtml(z.label)}: ${z.ts === null ? "no data" : `${z.ts}% TS`} (${z.fga} attempt${z.fga === 1 ? "" : "s"})</title>
      </rect>
      <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" class="ts-zone-value-label">${z.ts === null ? "&#8212;" : `${z.ts}%`}</text>
      <text x="${x + barW / 2}" y="${PAD_T + plotH + 16}" text-anchor="middle" class="ts-zone-axis-label">${escapeHtml(z.label)}</text>
    `;
  }).join("");

  // security-ok: SVG whose interpolations are computed coordinates, numbers and prebuilt SVG pieces that escape their labels
  wrap.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="ts-zone-svg">
      <line x1="${PAD_L}" y1="${PAD_T + plotH}" x2="${W - PAD_R}" y2="${PAD_T + plotH}" class="ts-line-axis" />
      ${barsSvg}
    </svg>
  `;
}

function computeSecondChanceConversions() {
  const totals = {}; // playerId -> { oreb, converted, noTimestamp }
  state.games.filter(isQualifyingGame).forEach(game => {
    const events = game.scoringEvents;
    events.forEach(ev => {
      if (ev.made === false && ev.rebounderId && sameTeam(game, ev.scorerId, ev.rebounderId)) {
        const t = totals[ev.rebounderId] = totals[ev.rebounderId] || { oreb: 0, converted: 0, noTimestamp: 0 };
        t.oreb++;
        const hasTimestamp = ev.videoTime !== null && ev.videoTime !== undefined;
        if (!hasTimestamp) { t.noTimestamp++; return; }
        const windowStart = ev.videoTime;
        const windowEnd = ev.videoTime + secondChanceWindowSeconds();
        const converted = events.some(cand => {
          if (cand === ev || cand.made === false) return false;
          if (cand.videoTime === null || cand.videoTime === undefined) return false;
          if (cand.videoTime < windowStart || cand.videoTime > windowEnd) return false;
          return cand.scorerId === ev.rebounderId || cand.assistId === ev.rebounderId;
        });
        if (converted) t.converted++;
      }
    });
  });
  return Object.entries(totals)
    .map(([playerId, v]) => ({ player: state.players.find(p => p.id === playerId), ...v }))
    .filter(r => r.player)
    .sort((a, b) => b.oreb - a.oreb);
}

const SECOND_CHANCE_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "oreb", label: "OREB", accessor: r => r.oreb },
  { key: "converted", label: "Converted", accessor: r => r.converted },
  { key: "rate", label: "Rate", accessor: r => pct(r.converted, r.oreb) }
];

let secondChanceSort = { key: "oreb", dir: "desc" };

function renderSecondChancePanel() {
  renderSortableHeader(document.getElementById("secondChanceHeaderRow"), SECOND_CHANCE_COLUMNS, secondChanceSort, renderSecondChancePanel);
  const rows = computeSecondChanceConversions();
  const sortCol = SECOND_CHANCE_COLUMNS.find(c => c.key === secondChanceSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), secondChanceSort.dir));
  const totalNoTimestamp = rows.reduce((sum, r) => sum + r.noTimestamp, 0);
  const summaryEl = document.getElementById("secondChanceSummary");
  summaryEl.textContent = totalNoTimestamp > 0
    ? `${totalNoTimestamp} offensive rebound${totalNoTimestamp === 1 ? "" : "s"} had no video timestamp on the missed shot and couldn't be checked for conversion (still counted toward OREB, never toward Converted or Rate).`
    : "";
  const body = document.getElementById("secondChanceBody");
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.length === 0
    ? '<tr><td colspan="4" class="empty-state">No offensive rebounds logged yet.</td></tr>'
    : rows.map(r => `<tr><td>${playerLink(r.player.id, r.player.name)}</td><td>${r.oreb}</td><td>${r.converted}</td><td>${formatPct(pct(r.converted, r.oreb))}</td></tr>`).join("");
}

function computeSecondChancePointsAllowed() {
  const totals = {}; // defenderId -> { situations, allowed, noTimestamp }
  state.games.filter(isQualifyingGame).forEach(game => {
    const events = game.scoringEvents;
    events.forEach(ev => {
      if (ev.made !== false || !ev.rebounderId || ev.turnoverEventId) return;
      if (!sameTeam(game, ev.scorerId, ev.rebounderId)) return; // must be an offensive rebound
      const contesters = ev.reboundContesterIds || [];
      if (contesters.length === 0) return; // real contest required -- no-contest/untagged excluded
      const scorerTeam = game.teamA.includes(ev.scorerId) ? game.teamA : game.teamB;
      const defensiveLosers = contesters.filter(id => !scorerTeam.includes(id));
      if (defensiveLosers.length === 0) return; // every tagged loser was actually on offense
      const hasTimestamp = ev.videoTime !== null && ev.videoTime !== undefined;
      let allowed = false;
      if (hasTimestamp) {
        const windowStart = ev.videoTime;
        const windowEnd = ev.videoTime + secondChanceWindowSeconds();
        allowed = events.some(cand => {
          if (cand === ev || cand.made === false) return false;
          if (cand.videoTime === null || cand.videoTime === undefined) return false;
          if (cand.videoTime < windowStart || cand.videoTime > windowEnd) return false;
          return cand.scorerId === ev.rebounderId || cand.assistId === ev.rebounderId;
        });
      }
      defensiveLosers.forEach(defId => {
        const t = totals[defId] = totals[defId] || { situations: 0, allowed: 0, noTimestamp: 0 };
        t.situations++;
        if (!hasTimestamp) { t.noTimestamp++; return; }
        if (allowed) t.allowed++;
      });
    });
  });
  return Object.entries(totals)
    .map(([playerId, v]) => ({ player: state.players.find(p => p.id === playerId), ...v }))
    .filter(r => r.player)
    .sort((a, b) => b.situations - a.situations);
}

const SECOND_CHANCE_ALLOWED_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "situations", label: "Situations", accessor: r => r.situations },
  { key: "allowed", label: "Allowed", accessor: r => r.allowed },
  { key: "rate", label: "Rate", accessor: r => pct(r.allowed, r.situations) }
];

let secondChanceAllowedSort = { key: "rate", dir: "asc" };

function renderSecondChanceAllowedPanel() {
  const headerRow = document.getElementById("secondChanceAllowedHeaderRow");
  if (!headerRow) return;
  renderSortableHeader(headerRow, SECOND_CHANCE_ALLOWED_COLUMNS, secondChanceAllowedSort, renderSecondChanceAllowedPanel);
  const rows = computeSecondChancePointsAllowed();
  const sortCol = SECOND_CHANCE_ALLOWED_COLUMNS.find(c => c.key === secondChanceAllowedSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), secondChanceAllowedSort.dir));
  const totalNoTimestamp = rows.reduce((sum, r) => sum + r.noTimestamp, 0);
  const summaryEl = document.getElementById("secondChanceAllowedSummary");
  if (summaryEl) {
    summaryEl.textContent = totalNoTimestamp > 0
      ? `${totalNoTimestamp} situation${totalNoTimestamp === 1 ? "" : "s"} had no video timestamp on the original missed shot and couldn't be checked for conversion (still counted toward Situations, never toward Allowed or Rate).`
      : "";
  }
  const body = document.getElementById("secondChanceAllowedBody");
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.length === 0
    ? '<tr><td colspan="4" class="empty-state">No real rebound-battle-losing defenders on an offensive board yet.</td></tr>'
    : rows.map(r => {
        // Not a hard gate (see this panel's own doc comment above) -- a visible flag instead, so
        // a thin sample doesn't read as equally settled next to a real one.
        const thin = r.situations < REBOUND_BATTLE_MIN_CONTESTS;
        const thinFlag = thin ? ` <span class="hint" style="margin:0" title="Fewer than ${REBOUND_BATTLE_MIN_CONTESTS} situations: too little data to treat as a settled number yet">(small sample)</span>` : "";
        return `<tr><td>${playerLink(r.player.id, r.player.name)}</td><td>${r.situations}${thinFlag}</td><td>${r.allowed}</td><td>${formatPct(pct(r.allowed, r.situations))}</td></tr>`;
      }).join("");
}

function computeOutOfBoundsStats() {
  const totals = {}; // playerId -> { misses, oob }
  state.games.filter(isQualifyingGame).forEach(g => {
    g.scoringEvents.filter(ev => ev.made === false).forEach(ev => {
      const t = totals[ev.scorerId] = totals[ev.scorerId] || { misses: 0, oob: 0 };
      t.misses++;
      if (ev.turnoverEventId) t.oob++;
    });
  });
  return Object.entries(totals)
    .map(([playerId, v]) => ({ player: state.players.find(p => p.id === playerId), ...v }))
    .filter(r => r.player)
    .sort((a, b) => b.misses - a.misses);
}

const OUT_OF_BOUNDS_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "misses", label: "Misses", accessor: r => r.misses },
  { key: "oob", label: "Out of Bounds", accessor: r => r.oob },
  { key: "oobPct", label: "OOB%", accessor: r => pct(r.oob, r.misses) }
];

let outOfBoundsSort = { key: "misses", dir: "desc" };

function renderOutOfBoundsPanel() {
  renderSortableHeader(document.getElementById("outOfBoundsHeaderRow"), OUT_OF_BOUNDS_COLUMNS, outOfBoundsSort, renderOutOfBoundsPanel);
  const rows = computeOutOfBoundsStats();
  const summaryEl = document.getElementById("outOfBoundsSummary");
  const totalMisses = rows.reduce((sum, r) => sum + r.misses, 0);
  const totalOob = rows.reduce((sum, r) => sum + r.oob, 0);
  summaryEl.textContent = totalMisses > 0
    ? `League-wide: ${totalOob} of ${totalMisses} missed shots this season went out of bounds (${formatPct(pct(totalOob, totalMisses))}).`
    : "No missed shots logged yet.";
  const sortCol = OUT_OF_BOUNDS_COLUMNS.find(c => c.key === outOfBoundsSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), outOfBoundsSort.dir));
  const body = document.getElementById("outOfBoundsBody");
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.length === 0
    ? '<tr><td colspan="4" class="empty-state">No missed shots logged yet.</td></tr>'
    : rows.map(r => `<tr><td>${playerLink(r.player.id, r.player.name)}</td><td>${r.misses}</td><td>${r.oob}</td><td>${formatPct(pct(r.oob, r.misses))}</td></tr>`).join("");
}

function computeRateSummaryForGames(playerId, games) {
  const totals = { pts: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 };
  const shooting = { fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0 };
  const defense = { ptsAllowed: 0, timesBeaten: 0, stops: 0, beatMisses: 0, blocksNotAlreadyStopped: 0 };
  let combinedPoints = 0;
  games.forEach(g => {
    const s = g.stats.find(st => st.playerId === playerId);
    if (s) STAT_FIELDS.forEach(f => totals[f] += s[f]);
    const sh = shootingStats(g, playerId);
    Object.keys(shooting).forEach(k => shooting[k] += sh[k]);
    const def = gameDefenseStats(g, playerId);
    defense.ptsAllowed += def.ptsAllowed;
    defense.timesBeaten += def.timesBeaten;
    defense.stops += def.stops;
    defense.beatMisses += def.beatMisses;
    defense.blocksNotAlreadyStopped += def.blocksNotAlreadyStopped;
    combinedPoints += paceOf(g);
  });
  const totalOffRating = offensiveRating(totals, shooting);
  const totalTwoWay = totalOffRating + defensiveRating(totals, defense);
  const per25 = value => combinedPoints > 0 ? (value / combinedPoints) * PER : 0;
  return { gp: games.length, offRatingPer25: per25(totalOffRating), twoWayPer25: per25(totalTwoWay) };
}

function computeSeasonHistoryForPlayer(playerId) {
  return state.seasonHistory.map(season => {
    const seasonGames = state.games.filter(g =>
      g.scoringEvents.length > 0
      && (g.teamA.includes(playerId) || g.teamB.includes(playerId))
      && (includeImbalancedGames || isBalancedGame(g))
      && (season.startedAt ? (g.date || "") >= season.startedAt : true)
      && (g.date || "") <= season.endedAt
    );
    if (seasonGames.length === 0) return null;
    let wins = 0, losses = 0, ties = 0;
    seasonGames.forEach(g => {
      const result = playerGameResult(g, playerId);
      if (result === "W") wins++;
      else if (result === "L") losses++;
      else if (result === "T") ties++;
    });
    const summary = computeRateSummaryForGames(playerId, seasonGames);
    return {
      label: season.label, endedAt: season.endedAt, gp: seasonGames.length, wins, losses, ties,
      offRatingPer25: summary.offRatingPer25,
      defRatingPer25: summary.twoWayPer25 - summary.offRatingPer25,
      twoWayPer25: summary.twoWayPer25
    };
  }).filter(Boolean);
}

function renderSeasonHistoryPanel(playerId) {
  const wrap = document.getElementById("playerSeasonHistory");
  if (!wrap) return;
  const rows = computeSeasonHistoryForPlayer(playerId);
  if (rows.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No past seasons recorded for this player yet.</p>';
    return;
  }
  const rowsHtml = rows.map(r => `<tr>
    <td>${escapeHtml(r.label)}</td>
    <td>${r.gp}</td>
    <td>${r.wins}-${r.losses}${r.ties ? `-${r.ties}` : ""}</td>
    <td>${r.offRatingPer25.toFixed(1)}</td>
    <td>${r.defRatingPer25.toFixed(1)}</td>
    <td>${r.twoWayPer25.toFixed(1)}</td>
  </tr>`).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <div class="table-scroll">
      <table class="matchup-table">
        <thead><tr><th>Season</th><th>GP</th><th>Record</th><th>Off Rating/G</th><th>Def Rating/G</th><th>Two-Way/G</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function computeLeagueSeasonStandings(season) {
  return state.players.map(p => {
    const seasonGames = state.games.filter(g =>
      g.scoringEvents.length > 0
      && (g.teamA.includes(p.id) || g.teamB.includes(p.id))
      && (includeImbalancedGames || isBalancedGame(g))
      && (season.startedAt ? (g.date || "") >= season.startedAt : true)
      && (g.date || "") <= season.endedAt
    );
    if (seasonGames.length === 0) return null;
    let wins = 0, losses = 0, ties = 0;
    seasonGames.forEach(g => {
      const result = playerGameResult(g, p.id);
      if (result === "W") wins++;
      else if (result === "L") losses++;
      else if (result === "T") ties++;
    });
    const summary = computeRateSummaryForGames(p.id, seasonGames);
    return {
      player: p, gp: seasonGames.length, wins, losses, ties,
      offRatingPer25: summary.offRatingPer25,
      defRatingPer25: summary.twoWayPer25 - summary.offRatingPer25,
      twoWayPer25: summary.twoWayPer25
    };
  }).filter(Boolean).sort((a, b) => b.twoWayPer25 - a.twoWayPer25);
}

function renderLeagueSeasonSelect() {
  const sel = document.getElementById("leagueSeasonSelect");
  if (!sel) return;
  const sorted = [...state.seasonHistory].sort((a, b) => (b.endedAt || "").localeCompare(a.endedAt || ""));
  if (sorted.length === 0) {
    sel.innerHTML = '<option value="">No seasons closed yet</option>';
    sel.disabled = true;
    return;
  }
  sel.disabled = false;
  const prevLabel = sel.selectedOptions[0]?.textContent;
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  sel.innerHTML = sorted.map((s, i) => `<option value="${i}">${escapeHtml(s.label)}</option>`).join("");
  const matchIndex = sorted.findIndex(s => s.label === prevLabel);
  if (matchIndex !== -1) sel.value = String(matchIndex);
}

function renderLeagueSeasonStandings() {
  renderLeagueSeasonSelect();
  const sel = document.getElementById("leagueSeasonSelect");
  const wrap = document.getElementById("leagueSeasonStandings");
  if (!sel || !wrap) return;
  if (state.seasonHistory.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No seasons closed yet (Export → Data Management → Start New Season). Nothing archived to show.</p>';
    return;
  }
  const sorted = [...state.seasonHistory].sort((a, b) => (b.endedAt || "").localeCompare(a.endedAt || ""));
  const season = sorted[Number(sel.value)] || sorted[0];
  const rows = computeLeagueSeasonStandings(season);
  if (rows.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No games with real shots logged in this season.</p>';
    return;
  }
  const rowsHtml = rows.map((r, i) => `<tr>
    <td>${i + 1}</td>
    <td><button type="button" class="icon-btn league-season-player-btn" style="color:var(--accent);font-weight:700" data-player-id="${escapeHtml(r.player.id)}">${escapeHtml(r.player.name)}</button></td>
    <td>${r.gp}</td>
    <td>${r.wins}-${r.losses}${r.ties ? `-${r.ties}` : ""}</td>
    <td>${r.offRatingPer25.toFixed(1)}</td>
    <td>${r.defRatingPer25.toFixed(1)}</td>
    <td>${r.twoWayPer25.toFixed(1)}</td>
  </tr>`).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <div class="table-scroll">
      <table class="matchup-table">
        <thead><tr><th>#</th><th>Player</th><th>GP</th><th>Record</th><th>Off Rating/G</th><th>Def Rating/G</th><th>Two-Way/G</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
  wrap.querySelectorAll(".league-season-player-btn").forEach(btn => {
    btn.addEventListener("click", () => openPlayerDetail(btn.dataset.playerId));
  });
}

function playerAttendedDate(playerId, date) {
  return state.games.some(g => g.date === date && (g.teamA.includes(playerId) || g.teamB.includes(playerId)));
}

function computeFlakeStats(playerId) {
  const rsvpDates = state.rsvps.filter(r => r.playerIds.includes(playerId));
  let resolved = 0, flaked = 0;
  rsvpDates.forEach(r => {
    if (!state.games.some(g => g.date === r.date)) return;
    resolved++;
    if (!playerAttendedDate(playerId, r.date)) flaked++;
  });
  return { resolved, flaked, pct: resolved > 0 ? pct(flaked, resolved) : null };
}

const PLAYER_TIPS_MIN_GP = 3;

function gamesForZoneShots(playerId, zoneKey, made) {
  // shotBand() (the per-event classifier) returns "arc" for the 3PT-line zone; SHOT_ZONES itself
  // spells that same zone "line" — the two vocabularies never got reconciled since SHOT_ZONES
  // predates this lookup, so translate at the one call site that needs both instead of renaming
  // either existing constant and risking a mismatch somewhere that already depends on the old name.
  const bandKey = zoneKey === "line" ? "arc" : zoneKey;
  const matches = ev =>
    ev.scorerId === playerId && (ev.made !== false) === made && (ev.points === 2 || ev.points === 3) &&
    ev.shotLocation && shotBand(ev.shotLocation, ev.points) === bandKey;
  const games = state.games.filter(isQualifyingGame).map(g => {
    const hits = g.scoringEvents.filter(matches);
    if (hits.length === 0) return null;
    // Last matching event in this game's own log order, i.e. the most recent instance within it.
    return { id: g.id, date: g.date, videoTime: hits[hits.length - 1].videoTime };
  }).filter(Boolean);
  return games.sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 3);
}

function gamesForMatchup(scorerId, defenderId) {
  const matches = ev => ev.scorerId === scorerId && (ev.defenderIds || []).includes(defenderId);
  const games = state.games.filter(isQualifyingGame).map(g => {
    const hits = g.scoringEvents.filter(matches);
    if (hits.length === 0) return null;
    return { id: g.id, date: g.date, videoTime: hits[hits.length - 1].videoTime };
  }).filter(Boolean);
  return games.sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 3);
}

function computePlayerTips(playerId) {
  const board = computeLeaderboard().filter(r => r.gp > 0);
  const row = board.find(r => r.player.id === playerId);
  if (!row || row.gp < PLAYER_TIPS_MIN_GP) return null;

  const leagueAvg = accessor => {
    const vals = board.map(accessor).filter(v => v !== null && v !== undefined && !Number.isNaN(v));
    return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };

  const candidates = [];

  // Turnovers: how often they turn it over relative to their own scoring opportunities.
  const avgTov = leagueAvg(r => r.tovPct);
  if (avgTov !== null && row.tovPct - avgTov >= 4) {
    candidates.push({ diff: row.tovPct - avgTov, icon: icon("target"), text: `Ball security: your turnover rate (${formatPct(row.tovPct)}) is ${(row.tovPct - avgTov).toFixed(0)} points above the league average (${formatPct(avgTov)}). Holding onto the ball a little more is probably the quickest way to add value.` });
  }

  // Defense: opponent shooting % against them, only once they've actually been tagged enough to
  // mean something (fewer than 5 tagged attempts is too small a sample to say anything real).
  // avgOppFg is also reused below by the defender-side matchup tip.
  const defAttempts = row.defense.timesBeaten + row.defense.stops;
  const avgOppFg = leagueAvg(r => {
    const a = r.defense.timesBeaten + r.defense.stops;
    return a >= 5 ? pct(r.defense.timesBeaten, a) : null;
  });
  if (defAttempts >= 5) {
    const oppFg = pct(row.defense.timesBeaten, defAttempts);
    if (avgOppFg !== null && oppFg - avgOppFg >= 8) {
      candidates.push({ diff: oppFg - avgOppFg, icon: icon("shield"), text: `Defense: opponents are shooting ${formatPct(oppFg)} against you, well above the ${formatPct(avgOppFg)} league average allowed. Tighter closeouts or picking your defensive matchups more carefully could close that gap.` });
    } else if (avgOppFg !== null && avgOppFg - oppFg >= 8) {
      candidates.push({ diff: avgOppFg - oppFg, icon: icon("shield"), text: `Defense: opponents are shooting just ${formatPct(oppFg)} against you, well below the ${formatPct(avgOppFg)} league average. Whatever you're doing on that end is working: real strength, not a fluke at ${row.gp} games.` });
    }
  }

  // Matchup-specific, as scorer: a real weak or strong shooting split against one specific
  // defender they've actually faced enough to mean something (5+ attempts), not a single bad
  // possession. Compared against their own overall FG%, not the league's — this is about how
  // this defender changes *their* shot, not a league-wide ranking.
  const ownFgPct = pct(row.shooting.fgm, row.shooting.fga);
  const scorerMatchups = headToHeadAsScorer(playerId).filter(m => m.defenderId && m.fga >= 5);
  if (scorerMatchups.length > 0 && ownFgPct !== null) {
    const worst = scorerMatchups.reduce((a, b) => pct(b.fgm, b.fga) < pct(a.fgm, a.fga) ? b : a);
    const worstPct = pct(worst.fgm, worst.fga);
    if (ownFgPct - worstPct >= 15) {
      const name = state.players.find(p => p.id === worst.defenderId)?.name || "?";
      candidates.push({ diff: ownFgPct - worstPct, icon: icon("target"), text: `Matchup to know: ${name} has held you to ${formatPct(worstPct)} shooting (${worst.fga} attempts), well under your own ${formatPct(ownFgPct)} overall. A fresh look (a different spot on the floor, a screen, anything) could be fun when they're the one on you.`, games: gamesForMatchup(playerId, worst.defenderId) });
    }
    const best = scorerMatchups.reduce((a, b) => pct(b.fgm, b.fga) > pct(a.fgm, a.fga) ? b : a);
    const bestPct = pct(best.fgm, best.fga);
    if (bestPct - ownFgPct >= 15 && best.defenderId !== worst.defenderId) {
      const name = state.players.find(p => p.id === best.defenderId)?.name || "?";
      candidates.push({ diff: bestPct - ownFgPct, icon: icon("check"), text: `Favorable matchup: you're shooting ${formatPct(bestPct)} against ${name} (${best.fga} attempts), well above your own ${formatPct(ownFgPct)} overall. Worth hunting that matchup, or at least not shying away from it, when you get the chance.`, games: gamesForMatchup(playerId, best.defenderId) });
    }
  }

  // Matchup-specific, as defender: one scorer who's genuinely torched them specifically, beyond
  // what this player allows overall — not just "a good shooter had a good night."
  const defenderMatchups = headToHeadAsDefender(playerId).filter(m => m.fga >= 5);
  if (defenderMatchups.length > 0 && avgOppFg !== null) {
    const worst = defenderMatchups.reduce((a, b) => pct(b.fgm, b.fga) > pct(a.fgm, a.fga) ? b : a);
    const worstAllowed = pct(worst.fgm, worst.fga);
    if (worstAllowed - avgOppFg >= 15) {
      const name = state.players.find(p => p.id === worst.scorerId)?.name || "?";
      candidates.push({ diff: worstAllowed - avgOppFg, icon: icon("target"), text: `Defensive matchup to know: ${name} is shooting ${formatPct(worstAllowed)} against you specifically (${worst.fga} attempts), well above what you allow overall. A bit of extra help on that matchup, or a different defender, could be a fun change.`, games: gamesForMatchup(worst.scorerId, playerId) });
    }
  }

  // Shot selection: volume vs. efficiency, mirroring the Volume vs. Efficiency chart's own
  // "mirror opposites" framing but scoped to this one player instead of a scatter plot.
  const avgTs = leagueAvg(r => trueShootingPct(r.totals.pts, r.shooting.fga, r.shooting.fta));
  const avgFga = leagueAvg(r => r.rateShooting.fga);
  const ownTs = trueShootingPct(row.totals.pts, row.shooting.fga, row.shooting.fta);
  if (avgTs !== null && avgFga !== null && ownTs !== null) {
    if (row.rateShooting.fga - avgFga >= 2.5 && avgTs - ownTs >= 8) {
      candidates.push({ diff: (avgTs - ownTs) + (row.rateShooting.fga - avgFga), icon: icon("target"), text: `Shot selection: you're taking more shots per game than most (${row.rateShooting.fga.toFixed(1)} vs. ${avgFga.toFixed(1)} average) at a below-average TS% (${formatPct(ownTs)} vs. ${formatPct(avgTs)}). A more selective diet could raise the efficiency without giving up much volume.` });
    } else if (avgFga - row.rateShooting.fga >= 2.5 && ownTs - avgTs >= 8) {
      candidates.push({ diff: (ownTs - avgTs) + (avgFga - row.rateShooting.fga), icon: icon("target"), text: `Shot selection: you're shooting ${formatPct(ownTs)} TS%, well above the ${formatPct(avgTs)} average, on fewer attempts than most (${row.rateShooting.fga.toFixed(1)} vs. ${avgFga.toFixed(1)} per game). There's real room to take (and make) more without your efficiency needing to hold up on its own; it already has.` });
    }
  }

  // Shot profile: their real preferred zone (share of their own attempts) and a real strength or
  // weakness zone (FG% in a zone they've taken enough shots in to mean something), each checked
  // against the league's own average FG% from that same zone — not just "they shoot well from
  // deep" but "X%, vs. a Y% league average from that same distance." Reuses SHOT_ZONES (the same
  // four buckets the league-wide Shot Distance table sorts by), so this can never disagree with
  // that table's own numbers.
  const totalZoneAttempts = SHOT_ZONES.reduce((sum, z) => sum + z.attempts(row), 0);
  if (totalZoneAttempts >= 8) {
    const zoneStats = SHOT_ZONES.map(z => {
      const attempts = z.attempts(row), makes = z.makes(row);
      const leagueZoneFg = leagueAvg(r => {
        const a = z.attempts(r);
        return a >= 5 ? pct(z.makes(r), a) : null;
      });
      return { zone: z, attempts, fgPct: pct(makes, attempts), share: pct(attempts, totalZoneAttempts), leagueZoneFg };
    });
    const favorite = zoneStats.reduce((a, b) => b.attempts > a.attempts ? b : a);
    if (favorite.share >= 35) {
      candidates.push({ diff: favorite.share / 10, icon: icon("pin"), text: `Shot profile: ${formatPct(favorite.share)} of ${forPlayer(playerId, "their")} field goal attempts come from ${favorite.zone.label} (${favorite.attempts} attempts). That's their go-to spot, worth knowing whether you're setting up to feed them there or trying to take it away.` });
    }
    const meaningfulZones = zoneStats.filter(z => z.attempts >= 5 && z.leagueZoneFg !== null);
    if (meaningfulZones.length > 0) {
      const best = meaningfulZones.reduce((a, b) => (b.fgPct - b.leagueZoneFg) > (a.fgPct - a.leagueZoneFg) ? b : a);
      if (best.fgPct - best.leagueZoneFg >= 12) {
        candidates.push({ diff: best.fgPct - best.leagueZoneFg, icon: icon("flame"), text: `Strength: ${formatPct(best.fgPct)} from ${best.zone.label} (${best.attempts} attempts), well above the ${formatPct(best.leagueZoneFg)} league average from there. A real weapon from that range, worth respecting, not sagging off.`, games: gamesForZoneShots(playerId, best.zone.key, true) });
      }
      const worst = meaningfulZones.reduce((a, b) => (a.fgPct - a.leagueZoneFg) > (b.fgPct - b.leagueZoneFg) ? b : a);
      if (worst.leagueZoneFg - worst.fgPct >= 12) {
        candidates.push({ diff: worst.leagueZoneFg - worst.fgPct, icon: icon("target"), text: `Room to grow: ${formatPct(worst.fgPct)} from ${worst.zone.label} (${worst.attempts} attempts), under the ${formatPct(worst.leagueZoneFg)} league average from there. The easiest place to find a better shot.`, games: gamesForZoneShots(playerId, worst.zone.key, false) });
      }
    }
  }

  // Shot type: the player's own tagged shot types against the league's on the same type.
  candidates.push(...shotTypeTipCandidates(playerId));

  // Rebounding share, both boards combined.
  const avgTreb = leagueAvg(r => r.trebPct);
  if (avgTreb !== null && avgTreb - row.trebPct >= 8) {
    candidates.push({ diff: avgTreb - row.trebPct, icon: icon("basketball"), text: `Rebounding: your share of available boards (${formatPct(row.trebPct)}) sits well under the ${formatPct(avgTreb)} league average. Boxing out on both ends is free extra possessions nobody has to pass you the ball for.` });
  }

  // Playmaking: assist share of their own team's assists.
  const avgAst = leagueAvg(r => r.astPct);
  if (avgAst !== null && avgAst - row.astPct >= 10 && (avgTov === null || row.tovPct - avgTov < 4)) {
    candidates.push({ diff: avgAst - row.astPct, icon: icon("link"), text: `Playmaking: your share of your team's assists (${formatPct(row.astPct)}) is below the ${formatPct(avgAst)} average. Looking to set up a teammate one extra pass earlier could open up easier looks for everyone, yours included.` });
  }

  candidates.sort((a, b) => b.diff - a.diff);
  return candidates.slice(0, 4);
}

function renderPlayerTips(playerId) {
  const wrap = document.getElementById("playerTips");
  if (!wrap) return;
  const tips = computePlayerTips(playerId);
  if (tips === null) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    wrap.innerHTML = `<p class="empty-state">Needs at least ${PLAYER_TIPS_MIN_GP} qualifying games before there's a real pattern to compare against the league average.</p>`;
    return;
  }
  if (tips.length === 0) {
    wrap.innerHTML = `<p class="empty-state">Nothing stands out from the league average in either direction: a genuinely well-rounded game right now.</p>`;
    return;
  }
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `<ul class="player-tips-list">${tips.map(t => {
    const watchLinks = watchFilmLinksHtml(t.games);
    return `<li><span class="player-tip-icon">${t.icon}</span><span>${escapeHtml(t.text)}${watchLinks}</span></li>`;
  }).join("")}</ul>`;
  wireWatchFilmButtons(wrap);
}

const AREAS_TO_WORK_ON_MIN_GP = 3;

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function seasonVsRecentRate(playerId, statFn) {
  const games = [...qualifyingGamesForPlayer(playerId)].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const sumOver = list => list.reduce((acc, g) => {
    const s = statFn(g, playerId);
    acc.num += s.num; acc.denom += s.denom;
    return acc;
  }, { num: 0, denom: 0 });
  const season = sumOver(games);
  const recent = sumOver(games.slice(-3));
  return {
    seasonRate: season.denom > 0 ? (season.num / season.denom) * 100 : null,
    recentRate: recent.denom > 0 ? (recent.num / recent.denom) * 100 : null
  };
}

function trendNote(seasonRate, recentRate, higherIsBetter) {
  if (seasonRate === null || recentRate === null) return "";
  const improved = higherIsBetter ? recentRate - seasonRate : seasonRate - recentRate;
  if (improved < 3) return "";
  return ` Already trending the right way: ${seasonRate.toFixed(0)}% for the season, ${recentRate.toFixed(0)}% over your last 3.`;
}

function computeAreaCategory(playerId, def) {
  const games = qualifyingGamesForPlayer(playerId);
  let num = 0, denom = 0, sample = 0;
  games.forEach(g => {
    const s = def.statFn(g, playerId);
    num += s.num; denom += s.denom;
    sample += def.sampleFn ? def.sampleFn(g, playerId) : s.denom;
  });
  if (sample < def.minSample || denom === 0) return null;
  const ownRate = (num / denom) * 100;

  const leagueRates = state.players.map(p => {
    if (p.id === playerId) return null;
    let n2 = 0, d2 = 0, s2 = 0;
    qualifyingGamesForPlayer(p.id).forEach(g => {
      const s = def.statFn(g, p.id);
      n2 += s.num; d2 += s.denom;
      s2 += def.sampleFn ? def.sampleFn(g, p.id) : s.denom;
    });
    if (s2 < def.minSample || d2 === 0) return null;
    return (n2 / d2) * 100;
  }).filter(v => v !== null);
  const leagueMedian = median(leagueRates);
  if (leagueMedian === null) return null;

  const { seasonRate, recentRate } = seasonVsRecentRate(playerId, def.statFn);
  return { ownRate, leagueMedian, trend: trendNote(seasonRate, recentRate, def.higherIsBetter), denom };
}

const AREA_CLIP_CATEGORY_LABELS = Object.fromEntries([
  ...SHOT_ZONES.map(z => [`zone_${z.key}`, `${z.label} shooting`]),
  ["wideopen", "Wide-open shooting"],
  ["tov", "Turnovers"],
  ["defense", "Defense"],
  ["contest_heavy", "Heavy-contest defensive reps"],
  ["selfcreated_drive", "Self-created drives"],
  ["tov_losthandle", "Lost-handle turnovers"],
  ["pass_openlook", "Passes that generated a wide-open look"],
]);

const CLIP_CURATION_PAD_SECONDS = 5;

function computeCategoryClipGroups(playerId, categoryKey) {
  const bandKey = categoryKey.startsWith("zone_") ? categoryKey.slice(5) : null;
  const matchScoringEvent = ev => {
    if (bandKey) {
      // Both makes and misses in the flagged zone, on purpose — the spec's own point is seeing
      // what a make looks like right next to what a miss looks like, not just a reel of failures.
      if (ev.scorerId !== playerId || (ev.points !== 2 && ev.points !== 3) || !ev.shotLocation) return false;
      const wantBand = bandKey === "line" ? "arc" : bandKey; // shotBand()'s own "arc" vs. SHOT_ZONES' "line", see gamesForZoneShots()'s identical note
      return shotBand(ev.shotLocation, ev.points) === wantBand;
    }
    if (categoryKey === "wideopen") {
      return ev.scorerId === playerId && (ev.points === 2 || ev.points === 3) && (!ev.defenderIds || ev.defenderIds.length === 0);
    }
    if (categoryKey === "defense") {
      // Beaten and Stops combined into one reel rather than the spec's own two sub-groups — a
      // simplification for this first version; still real value seeing every tagged possession in
      // one place, and splitting later is just a second, narrower filter on the same mechanism.
      return (ev.defenderIds || []).includes(playerId);
    }
    if (categoryKey === "contest_heavy") {
      return (ev.defenderIds || []).includes(playerId) && (ev.points === 2 || ev.points === 3) && ev.contestLevel === "heavy";
    }
    if (categoryKey === "selfcreated_drive") {
      return ev.scorerId === playerId && (ev.points === 2 || ev.points === 3) && ev.passerId === "none" && effShotType(ev) === "drive";
    }
    if (categoryKey === "pass_openlook") {
      return ev.passerId === playerId && (ev.points === 2 || ev.points === 3) && (ev.contestLevel === "none" || ev.contestLevel === "beat" || ev.contestLevel === "light");
    }
    return false;
  };
  const matchTurnoverEvent = ev => {
    if (ev.playerId !== playerId || ev.missEventId) return false;
    if (categoryKey === "tov") return true;
    if (categoryKey === "tov_losthandle") return ev.turnoverType === "lostHandle";
    return false;
  };

  const grouped = [];
  state.games.filter(isQualifyingGame).forEach(game => {
    const events = categoryKey.startsWith("tov")
      ? game.turnoverEvents.filter(matchTurnoverEvent)
      : game.scoringEvents.filter(matchScoringEvent);
    const clips = events
      .filter(ev => ev.videoTime !== null && ev.videoTime !== undefined)
      .map(ev => ({ start: Math.max(0, ev.videoTime - CLIP_CURATION_PAD_SECONDS), end: ev.videoTime + CLIP_CURATION_PAD_SECONDS }))
      .sort((a, b) => a.start - b.start);
    if (clips.length > 0) grouped.push({ game, clips });
  });
  return grouped.sort((a, b) => (a.game.date || "").localeCompare(b.game.date || ""));
}

function startAreaClipExport(playerId, categoryKey, categoryLabel) {
  const grouped = computeCategoryClipGroups(playerId, categoryKey);
  if (grouped.length === 0) return;
  const btn = document.querySelector(`[data-player-id="${playerId}"][data-category-key="${categoryKey}"]`);
  playClipSequence((btn && btn.parentElement) || document.body, grouped, categoryLabel);
}

function watchClipsButtonHtml(playerId, categoryKey) {
  const label = AREA_CLIP_CATEGORY_LABELS[categoryKey] || categoryKey;
  return `<button type="button" class="icon-btn watch-clips-btn" data-player-id="${escapeHtml(playerId)}" data-category-key="${categoryKey}" data-category-label="${escapeHtml(label)}">${icon("film")} Watch these clips</button>`;
}

function wireWatchClipsButtons(root) {
  root.querySelectorAll(".watch-clips-btn").forEach(btn => {
    btn.addEventListener("click", () => startAreaClipExport(btn.dataset.playerId, btn.dataset.categoryKey, btn.dataset.categoryLabel));
  });
}

function computePlayerContestQualityEngagement(playerId) {
  const realContested = computeRealContestedDefense(playerId);
  const dist = computeContestLevelDistribution(playerId);
  if (!realContested && dist.tagged === 0) return null;
  const split = computeContestLevelFgSplit();
  const leagueMediumHeavyFg = pct(split.medium.m + split.heavy.m, split.medium.a + split.heavy.a);
  let read;
  if (realContested && dist.engagementRate !== null) {
    const highQuality = leagueMediumHeavyFg !== null && realContested.fgPct < leagueMediumHeavyFg;
    const highEngagement = dist.engagementRate >= 50;
    if (highQuality && highEngagement) read = "Engages hard on most of your defensive assignments, and shoots down real contests well: a complete, reliable defensive profile.";
    else if (highQuality && !highEngagement) read = "Rarely engages hard when tagged, but very effective the few times you do: the quality is real, it just doesn't show up often enough to carry a full workload.";
    else if (!highQuality && highEngagement) read = "Engages hard on most of your assignments, but the shots you allow on those real contests are going in more than the league average: real effort, and the results have room to catch up.";
    else read = "Rarely engages hard when tagged, and the results on the contests you do bring aren't ahead of the league average yet: defense is the easiest place to find extra value.";
  } else if (realContested) {
    read = "Not enough tagged assignments yet to read engagement alongside contest quality.";
  } else {
    read = "Not enough real-contested volume yet to read quality alongside engagement.";
  }
  return { realContested, dist, leagueMediumHeavyFg, read };
}

function renderPlayerContestQualityEngagement(playerId) {
  const wrap = document.getElementById("playerContestQualityEngagement");
  if (!wrap) return;
  const d = computePlayerContestQualityEngagement(playerId);
  if (!d) { wrap.innerHTML = '<p class="empty-state">Not enough tagged defensive volume yet.</p>'; return; }
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `
    <div class="profile-stat-pair">
      <div class="profile-stat-tile"><div class="profile-stat-label">Real Contested Opp FG%</div><div class="profile-stat-value">${d.realContested ? formatPct(d.realContested.fgPct) : "—"}</div></div>
      <div class="profile-stat-tile"><div class="profile-stat-label">Engagement Rate</div><div class="profile-stat-value">${d.dist.engagementRate === null ? "—" : formatPct(d.dist.engagementRate)}</div></div>
    </div>
    <p class="hint">${escapeHtml(d.read)}</p>
    ${watchClipsButtonHtml(playerId, "contest_heavy")}
  `;
  wireWatchClipsButtons(wrap);
}

function computePlayerResistanceShotMaking(playerId) {
  const shotTypeRow = computeShotTypeStats().rows.find(r => r.player.id === playerId);
  const avgResistance = shotTypeRow ? shotTypeRow.avgResistance : null;
  const zonePpa = computeLeagueZonePointsPerAttempt();
  const combos = computeXptsCombos();
  const sma = computeShotMakingAdded(playerId, combos, zonePpa);
  if (avgResistance === null && !sma) return null;
  let read;
  if (avgResistance !== null && sma) {
    const highResistance = avgResistance >= 1.5;
    const positiveAdded = sma.added > 0;
    if (highResistance && positiveAdded) read = "Faces real defensive resistance and still beats the difficulty of those shots: efficient against real defense, not just in the abstract.";
    else if (highResistance && !positiveAdded) read = "Faces real defensive resistance, and the shot difficulty isn't being beaten yet: a tougher diet than most, worth tracking whether Shot-Making Added trends up.";
    else if (!highResistance && positiveAdded) read = "Beats the difficulty of the shots taken, but those shots tend to come against lighter resistance than average: worth checking how that holds up against tougher looks.";
    else read = "Faces relatively light resistance and isn't beating the difficulty of those shots either: the easiest version of this diet isn't outperforming its own difficulty yet.";
  } else {
    read = "Not enough volume yet to read resistance faced alongside Shot-Making Added.";
  }
  return { avgResistance, sma, read };
}

function renderPlayerResistanceShotMaking(playerId) {
  const wrap = document.getElementById("playerResistanceShotMaking");
  if (!wrap) return;
  const d = computePlayerResistanceShotMaking(playerId);
  if (!d) { wrap.innerHTML = '<p class="empty-state">Not enough shot volume yet.</p>'; return; }
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `
    <div class="profile-stat-pair">
      <div class="profile-stat-tile"><div class="profile-stat-label">Average Resistance Faced</div><div class="profile-stat-value">${d.avgResistance === null ? "—" : d.avgResistance.toFixed(2)}</div></div>
      <div class="profile-stat-tile"><div class="profile-stat-label">Shot-Making Added</div><div class="profile-stat-value">${d.sma ? `${d.sma.added >= 0 ? "+" : ""}${d.sma.added.toFixed(1)}` : "—"}</div></div>
    </div>
    <p class="hint">${escapeHtml(d.read)}</p>
  `;
}

function computePlayerSelfCreationPanel(playerId) {
  const rate = computeTrueSelfCreationRate(playerId);
  if (!rate || rate.selfCreatedPct === null) return null;
  let gapNote;
  if (rate.noHeaves.selfCreatedPct !== null) {
    const gap = rate.selfCreatedPct - rate.noHeaves.selfCreatedPct;
    if (gap >= 10) {
      const heaveShare = rate.selfCreated > 0 ? pct(rate.selfCreated - rate.noHeaves.selfCreated, rate.selfCreated) : 0;
      gapNote = `${formatPct(heaveShare)} of your self-created shots are deep heaves: a real gap between the raw number and what's actually created offense.`;
    } else {
      gapNote = "Little difference once deep heaves are excluded: the raw number already reflects real self-creation.";
    }
  } else {
    gapNote = "Not enough non-heave attempts yet to check the gap.";
  }
  return { rate, gapNote };
}

function renderPlayerSelfCreationPanel(playerId) {
  const wrap = document.getElementById("playerSelfCreationPanel");
  if (!wrap) return;
  const d = computePlayerSelfCreationPanel(playerId);
  if (!d) { wrap.innerHTML = '<p class="empty-state">Not enough attempts yet.</p>'; return; }
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `
    <div class="profile-stat-pair">
      <div class="profile-stat-tile"><div class="profile-stat-label">Self-Created % (raw)</div><div class="profile-stat-value">${formatPct(d.rate.selfCreatedPct)}</div></div>
      <div class="profile-stat-tile"><div class="profile-stat-label">Self-Created % (no heaves)</div><div class="profile-stat-value">${d.rate.noHeaves.selfCreatedPct === null ? "—" : formatPct(d.rate.noHeaves.selfCreatedPct)}</div></div>
    </div>
    <p class="hint">${escapeHtml(d.gapNote)}</p>
    ${watchClipsButtonHtml(playerId, "selfcreated_drive")}
  `;
  wireWatchClipsButtons(wrap);
}

function computePlayerPassingPanel(playerId) {
  const zonePpa = computeLeagueZonePointsPerAttempt();
  const volume = computeRealPlaymakingVolume(playerId);
  const quality = computeWeightedPassQuality(playerId, zonePpa);
  if (!volume && !quality) return null;
  let read;
  if (volume && quality) {
    const leagueQualities = state.players.map(p => computeWeightedPassQuality(p.id, zonePpa)).filter(Boolean).map(q => q.avgQuality);
    const medQuality = median(leagueQualities);
    const leagueVolumes = state.players.map(p => computeRealPlaymakingVolume(p.id)).filter(Boolean).map(v => v.shotsCreatedPer25);
    const medVolume = median(leagueVolumes);
    const highVolume = medVolume !== null && volume.shotsCreatedPer25 >= medVolume;
    const highQuality = medQuality !== null && quality.avgQuality >= medQuality;
    if (highVolume && highQuality) read = "Passes often, and the shots those passes create are genuinely good: real, high-value playmaking volume.";
    else if (highVolume && !highQuality) read = "Passes often, but the shots created tend to be lower-value or more contested than average: volume is there, the shot quality created isn't yet.";
    else if (!highVolume && highQuality) read = "Doesn't create a lot of shots, but the ones created tend to be genuinely good looks: quality over quantity so far.";
    else read = "Below the league median on both playmaking volume and the quality of shots created: passing isn't yet a real part of this player's offensive contribution.";
  } else {
    read = "Not enough passing volume yet to read quality alongside volume.";
  }
  return { volume, quality, read };
}

function renderPlayerPassingPanel(playerId) {
  const wrap = document.getElementById("playerPassingPanel");
  if (!wrap) return;
  const d = computePlayerPassingPanel(playerId);
  if (!d) { wrap.innerHTML = '<p class="empty-state">Not enough passing volume yet.</p>'; return; }
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `
    <div class="profile-stat-pair">
      <div class="profile-stat-tile"><div class="profile-stat-label">Real Playmaking Volume/G</div><div class="profile-stat-value">${d.volume ? d.volume.shotsCreatedPer25.toFixed(1) : "—"}</div></div>
      <div class="profile-stat-tile"><div class="profile-stat-label">Weighted Pass Quality</div><div class="profile-stat-value">${d.quality ? d.quality.avgQuality.toFixed(2) : "—"}</div></div>
    </div>
    <p class="hint">${escapeHtml(d.read)}</p>
    ${watchClipsButtonHtml(playerId, "pass_openlook")}
  `;
  wireWatchClipsButtons(wrap);
}

function computePlayerTurnoverMixPanel(playerId) {
  const breakdown = computeTurnoverTypeBreakdown(playerId);
  if (breakdown.tagged < TURNOVER_TYPE_MIN_TAGGED) return null;
  const leagueRates = state.players
    .filter(p => p.id !== playerId)
    .map(p => computeTurnoverTypeBreakdown(p.id))
    .filter(b => b.tagged >= TURNOVER_TYPE_MIN_TAGGED)
    .map(b => b.selfInflictedPct);
  const leagueMedian = median(leagueRates);
  const topEntry = ["badPass", "lostHandle", "stripped", "decisionError"]
    .map(key => [key, breakdown.counts[key]])
    .sort((a, b) => b[1] - a[1])[0];
  let read = "No clear pattern yet.";
  if (topEntry && topEntry[1] > 0) {
    const label = turnoverTypeLabel(topEntry[0]).toLowerCase();
    read = topEntry[0] === "stripped"
      ? "Most of your tagged turnovers are genuine strips by good defense, not self-inflicted mistakes."
      : `Most of your turnovers are ${label}, not the other categories.`;
  }
  return { breakdown, leagueMedian, read };
}

function renderPlayerTurnoverMixPanel(playerId) {
  const wrap = document.getElementById("playerTurnoverMixPanel");
  if (!wrap) return;
  const d = computePlayerTurnoverMixPanel(playerId);
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  if (!d) { wrap.innerHTML = `<p class="empty-state">Needs ${TURNOVER_TYPE_MIN_TAGGED}+ tagged live-ball turnovers.</p>`; return; }
  const b = d.breakdown;
  const mix = TURNOVER_TYPES.map(t => {
    const n = b.counts[t.key];
    return n === 0 ? "" : `<div class="shot-seg ${TURNOVER_TYPE_CSS_CLASS[t.key] || ""}" style="width:${(n / b.tagged) * 100}%" title="${n} ${escapeHtml(t.label)}"></div>`;
  }).join("");
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `
    <div class="shot-selection-bar" style="margin-bottom:8px">${mix}</div>
    <p class="hint">${escapeHtml(d.read)}</p>
    <p class="hint">Self-Inflicted %: <strong>${formatPct(b.selfInflictedPct)}</strong>${d.leagueMedian === null ? "" : ` vs. league median ${formatPct(d.leagueMedian)}`}</p>
    ${watchClipsButtonHtml(playerId, "tov_losthandle")}
  `;
  wireWatchClipsButtons(wrap);
}

function computeAreasToWorkOn(playerId) {
  const board = computeLeaderboard().filter(r => r.gp > 0);
  const row = board.find(r => r.player.id === playerId);
  if (!row || row.gp < AREAS_TO_WORK_ON_MIN_GP) return null;

  const results = [];

  // Shooting efficiency by zone, min 5 attempts in that zone this season. Always paired with
  // that zone's share of this player's own shot diet, per the spec's own requirement — a weak
  // zone that's 40% of someone's shots matters more than one that's 5%.
  SHOT_ZONES.forEach(z => {
    const statFn = (g, pid) => { const sh = shootingStats(g, pid); return { num: z.makes({ shooting: sh }), denom: z.attempts({ shooting: sh }) }; };
    const cat = computeAreaCategory(playerId, { statFn, minSample: 5, higherIsBetter: true });
    if (!cat) return;
    const diff = cat.ownRate - cat.leagueMedian;
    if (Math.abs(diff) < 8) return;
    const isWeak = diff < 0;
    const totalFga = row.shooting.fga;
    const zoneFga = z.attempts(row);
    const share = totalFga > 0 ? pct(zoneFga, totalFga) : null;
    const shareNote = share !== null
      ? ` This is ${zoneFga} of your ${totalFga} shot attempts this season (${formatPct(share)} of your diet)${share >= 25 ? (isWeak ? ", worth genuinely working on given how often it comes up" : ", a real weapon given how often you get there") : share < 10 ? ", low-volume enough that it's a minor factor either way" : ""}.`
      : "";
    results.push({
      key: `zone_${z.key}`, isWeak,
      text: `Your ${z.label} shooting is ${formatPct(cat.ownRate)}, ${isWeak ? "below" : "above"} the league median of ${formatPct(cat.leagueMedian)}.${shareNote}${cat.trend}`,
      games: gamesForZoneShots(playerId, z.key, !isWeak)
    });
  });

  // TOV%: min 10 combined FGA+FTA+TOV (a plain count, deliberately not the FTA-weighted
  // denominator turnoverPct() itself uses for the rate).
  {
    const statFn = (g, pid) => { const s = getOrCreatePlayerStats(g, pid); const sh = shootingStats(g, pid); return { num: s.liveBallTov, denom: sh.fga + 0.44 * sh.fta + s.liveBallTov }; };
    const sampleFn = (g, pid) => { const s = getOrCreatePlayerStats(g, pid); const sh = shootingStats(g, pid); return sh.fga + sh.fta + s.liveBallTov; };
    const cat = computeAreaCategory(playerId, { statFn, sampleFn, minSample: 10, higherIsBetter: false });
    if (cat) {
      const diff = cat.ownRate - cat.leagueMedian;
      if (Math.abs(diff) >= 4) {
        const isWeak = diff > 0;
        results.push({ key: "tov", isWeak, text: `Your turnover rate is ${formatPct(cat.ownRate)}, ${isWeak ? "above" : "below"} the league median of ${formatPct(cat.leagueMedian)}.${cat.trend}` });
      }
    }
  }

  // A/TO: min 5 assists or turnovers combined. A ratio, not a percentage, so it's handled
  // separately from computeAreaCategory's percent-shaped engine — including the zero-turnover
  // edge case (an infinite ratio reads as an automatic, real strength, not a division to skip).
  {
    const totals = row.totals;
    const ownTov = row.tovSplit.liveBall;
    const sample = totals.ast + ownTov;
    if (sample >= 5) {
      const leagueRatios = board.filter(r => r.player.id !== playerId && (r.totals.ast + r.tovSplit.liveBall) >= 5 && r.tovSplit.liveBall > 0).map(r => r.totals.ast / r.tovSplit.liveBall);
      const leagueMedian = median(leagueRatios);
      if (leagueMedian !== null) {
        if (ownTov === 0 && totals.ast > 0) {
          results.push({ key: "atoto", isWeak: false, text: `Your assist-to-turnover ratio has no turnovers at all charged against ${totals.ast} assist${totals.ast === 1 ? "" : "s"} this season, an automatic strength beyond what the league median of ${leagueMedian.toFixed(1)} even measures.` });
        } else if (ownTov > 0) {
          const ownRatio = totals.ast / ownTov;
          const diff = ownRatio - leagueMedian;
          if (Math.abs(diff) >= 0.5) {
            const isWeak = diff < 0;
            results.push({ key: "atoto", isWeak, text: `Your assist-to-turnover ratio is ${ownRatio.toFixed(1)}, ${isWeak ? "below" : "above"} the league median of ${leagueMedian.toFixed(1)}.` });
          }
        }
      }
    }
  }

  // Wide-Open Shooting %: min 5 wide-open attempts. TS%-style (points per 2 shot-equivalents),
  // matching the league-wide Wide-Open Shooting panel's own formula exactly, so this can never
  // disagree with that table.
  {
    const statFn = (g, pid) => {
      let pts = 0, fga = 0;
      g.scoringEvents.forEach(ev => {
        if (ev.scorerId !== pid || (ev.points !== 2 && ev.points !== 3)) return;
        if (ev.defenderIds && ev.defenderIds.length > 0 && ev.contestLevel !== "beat") return;
        fga++;
        if (ev.made !== false) pts += ev.points;
      });
      return { num: pts, denom: fga * 2 };
    };
    // The sample here counts 2 per shot, so 10 means at least 5 wide-open attempts.
    const cat = computeAreaCategory(playerId, { statFn, minSample: 10, higherIsBetter: true });
    if (cat) {
      const diff = cat.ownRate - cat.leagueMedian;
      if (Math.abs(diff) >= 8) {
        const isWeak = diff < 0;
        results.push({ key: "wideopen", isWeak, text: `Your wide-open shooting (no defender at all tagged, ${cat.denom / 2} attempts) is ${formatPct(cat.ownRate)} TS%, ${isWeak ? "below" : "above"} the league median of ${formatPct(cat.leagueMedian)}. ${isWeak ? "Worth attention since a scouting report can't take these shots away" : "A real strength on the shots nobody can defend"}.${cat.trend}` });
      }
    }
  }

  // Def Rating/G and Opp FG% together, min 10 shots defended for either to count — two views of
  // the same defensive-difficulty question, shown together either way, flagged on whichever one
  // actually clears its own threshold.
  {
    const defAttempts = row.defense.timesBeaten + row.defense.stops;
    if (defAttempts >= 10) {
      const ownDefRtg = defensiveRating(row.rate, row.rateDefense);
      const ownOppFg = pct(row.defense.timesBeaten, defAttempts);
      const others = board.filter(r => r.player.id !== playerId && (r.defense.timesBeaten + r.defense.stops) >= 10);
      const medDefRtg = median(others.map(r => defensiveRating(r.rate, r.rateDefense)));
      const medOppFg = median(others.map(r => pct(r.defense.timesBeaten, r.defense.timesBeaten + r.defense.stops)));
      // Contested-only Opp FG% (medium or heavy contest) is the headline when there are enough of those shots; the
      // all-tagged number is the fallback and is labeled as such.
      const ownReal = computeRealContestedDefense(playerId);
      const medReal = median(others.map(r => computeRealContestedDefense(r.player.id)).filter(Boolean).map(x => x.fgPct));
      const useReal = ownReal !== null && medReal !== null;
      const ownFg = useReal ? ownReal.fgPct : ownOppFg;
      const medFg = useReal ? medReal : medOppFg;
      const engagement = computeContestLevelDistribution(playerId).engagementRate;
      if (medDefRtg !== null && medFg !== null && ownFg !== null) {
        const rtgDiff = ownDefRtg - medDefRtg;
        const fgDiff = ownFg - medFg;
        if (Math.abs(fgDiff) >= 8 || Math.abs(rtgDiff) >= 1.5) {
          const isWeak = Math.abs(fgDiff) >= 8 ? fgDiff > 0 : rtgDiff < 0;
          const statFn = (g, pid) => { const def = gameDefenseStats(g, pid); return { num: def.timesBeaten, denom: def.timesBeaten + def.stops }; };
          const { seasonRate, recentRate } = seasonVsRecentRate(playerId, statFn);
          const trend = trendNote(seasonRate, recentRate, false);
          results.push({
            key: "defense", isWeak,
            text: `Your defense: opponents shoot ${formatPct(ownFg)} ${useReal ? `on shots you contested medium or heavy (${ownReal.made}/${ownReal.attempts}, league median ${formatPct(medFg)})` : `against you on any tagged shot (league median ${formatPct(medFg)}, not contested-only)`}${engagement !== null ? `, with an engagement rate of ${formatPct(engagement)}` : ""}, and your Def Rating/G is ${ownDefRtg.toFixed(1)} (league median ${medDefRtg.toFixed(1)}).${isWeak ? " Tighter closeouts or a different defensive matchup could close that gap." : " Real defensive strength, not a fluke at this sample size."}${trend}`
          });
        }
      }
    }
  }

  // Out-of-bounds miss rate: min 10 misses.
  {
    const oobRows = computeOutOfBoundsStats();
    const own = oobRows.find(r => r.player.id === playerId);
    if (own && own.misses >= 10) {
      const ownRate = pct(own.oob, own.misses);
      const leagueMedian = median(oobRows.filter(r => r.player.id !== playerId && r.misses >= 10).map(r => pct(r.oob, r.misses)));
      if (leagueMedian !== null && ownRate !== null) {
        const diff = ownRate - leagueMedian;
        if (Math.abs(diff) >= 8) {
          const isWeak = diff > 0;
          const statFn = (g, pid) => {
            let misses = 0, oob = 0;
            g.scoringEvents.filter(ev => ev.scorerId === pid && ev.made === false).forEach(ev => { misses++; if (ev.turnoverEventId) oob++; });
            return { num: oob, denom: misses };
          };
          const { seasonRate, recentRate } = seasonVsRecentRate(playerId, statFn);
          const trend = trendNote(seasonRate, recentRate, false);
          results.push({ key: "oob", isWeak, text: `Your missed shots go out of bounds ${formatPct(ownRate)} of the time, ${isWeak ? "above" : "below"} the league median of ${formatPct(leagueMedian)}.${isWeak ? " Worth a beat more care about where a miss ends up, not just whether it goes in." : ""}${trend}` });
        }
      }
    }
  }

  // Second-Chance Conversion rate: min 5 offensive rebounds. Only rebounds with a real video
  // timestamp on the missed shot can be checked for conversion at all (same limitation the
  // league-wide Second-Chance Conversion panel already has and explains) — an OREB without one
  // still counts toward the sample, just never toward the numerator.
  {
    const scRows = computeSecondChanceConversions();
    const own = scRows.find(r => r.player.id === playerId);
    if (own && own.oreb >= 5) {
      const ownRate = pct(own.converted, own.oreb);
      const leagueMedian = median(scRows.filter(r => r.player.id !== playerId && r.oreb >= 5).map(r => pct(r.converted, r.oreb)));
      if (leagueMedian !== null && ownRate !== null) {
        const diff = ownRate - leagueMedian;
        if (Math.abs(diff) >= 12) {
          const isWeak = diff < 0;
          results.push({ key: "secondchance", isWeak, text: `Your second-chance conversion (points off your own offensive rebounds) is ${formatPct(ownRate)}, ${isWeak ? "below" : "above"} the league median of ${formatPct(leagueMedian)}.${isWeak ? " Worth a beat more urgency going back up with it instead of resetting." : ""}` });
        }
      }
    }
  }

  return results;
}

function renderAreasToWorkOn(playerId) {
  const wrap = document.getElementById("areasToWorkOn");
  if (!wrap) return;
  const results = computeAreasToWorkOn(playerId);
  if (results === null) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    wrap.innerHTML = `<p class="empty-state">Needs at least ${AREAS_TO_WORK_ON_MIN_GP} qualifying games before there's enough of a season to compare against the league median.</p>`;
    return;
  }
  if (results.length === 0) {
    wrap.innerHTML = `<p class="empty-state">Nothing clears its own minimum sample yet, or nothing that does is meaningfully off the league median: check back as more games get logged.</p>`;
    return;
  }
  const weaknesses = results.filter(r => r.isWeak);
  const strengths = results.filter(r => !r.isWeak);
  const section = (title, rows) => rows.length === 0 ? "" : `
    <h4 style="margin:14px 0 6px">${title}</h4>
    <ul class="player-tips-list">${rows.map(r => {
      const watchLinks = watchFilmLinksHtml(r.games);
      const clipLabel = AREA_CLIP_CATEGORY_LABELS[r.key];
      const clipBtn = clipLabel
        ? `<div class="player-tip-watch"><button type="button" class="icon-btn area-clip-export-btn" data-player-id="${escapeHtml(playerId)}" data-category-key="${r.key}" data-category-label="${escapeHtml(clipLabel)}">${icon("film")} Watch these clips</button></div>`
        : "";
      return `<li><span class="player-tip-icon">${r.isWeak ? icon("snowflake") : icon("flame")}</span><span>${escapeHtml(r.text)}${watchLinks}${clipBtn}</span></li>`;
    }).join("")}</ul>
  `;
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  wrap.innerHTML = section("Areas to work on", weaknesses) + section("Real strengths", strengths);
  wireWatchFilmButtons(wrap);
  wrap.querySelectorAll(".area-clip-export-btn").forEach(btn => {
    btn.addEventListener("click", () => startAreaClipExport(btn.dataset.playerId, btn.dataset.categoryKey, btn.dataset.categoryLabel));
  });
}

function renderFlakeStatsPanel(playerId) {
  const wrap = document.getElementById("playerFlakeStats");
  if (!wrap) return;
  const stats = computeFlakeStats(playerId);
  if (stats.pct === null) {
    wrap.innerHTML = '<p class="empty-state">No resolved RSVPs for this player yet. Flake % needs at least one RSVP\'d date with a logged game.</p>';
    return;
  }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<p class="score-display">${stats.pct}% <span class="hint" style="margin:0">(${stats.flaked} of ${stats.resolved} RSVP'd sessions missed)</span></p>`;
}

function computeTeammateSynergy(playerId) {
  const qualifyingGames = qualifyingGamesForPlayer(playerId);
  const teammateIds = new Set();
  qualifyingGames.forEach(g => {
    const myTeam = g.teamA.includes(playerId) ? g.teamA : g.teamB;
    myTeam.forEach(id => { if (id !== playerId) teammateIds.add(id); });
  });
  return [...teammateIds].map(teammateId => {
    const withGames = [];
    const withoutGames = [];
    qualifyingGames.forEach(g => {
      const myTeam = g.teamA.includes(playerId) ? g.teamA : g.teamB;
      (myTeam.includes(teammateId) ? withGames : withoutGames).push(g);
    });
    return {
      teammate: state.players.find(p => p.id === teammateId),
      with: computeRateSummaryForGames(playerId, withGames),
      without: computeRateSummaryForGames(playerId, withoutGames)
    };
  }).filter(r => r.teammate).sort((a, b) => b.with.gp - a.with.gp);
}

const TEAMMATE_SYNERGY_COLUMNS = [
  { key: "teammate", label: "Teammate", accessor: r => r.teammate.name },
  { key: "gpWith", label: "GP With", accessor: r => r.with.gp },
  { key: "gpWithout", label: "GP W/o", accessor: r => r.without.gp },
  { key: "offRtgWith", label: "Off Rating/G With", accessor: r => r.with.gp > 0 ? r.with.offRatingPer25 : null },
  { key: "offRtgWithout", label: "Off Rating/G W/o", accessor: r => r.without.gp > 0 ? r.without.offRatingPer25 : null },
  { key: "twoWayWith", label: "Two-Way/G With", accessor: r => r.with.gp > 0 ? r.with.twoWayPer25 : null },
  { key: "twoWayWithout", label: "Two-Way/G W/o", accessor: r => r.without.gp > 0 ? r.without.twoWayPer25 : null }
];

let teammateSynergySort = { key: "gpWith", dir: "desc" };

function renderTeammateSynergy(playerId) {
  const headerRow = document.getElementById("teammateSynergyHeaderRow");
  const body = document.getElementById("teammateSynergyBody");
  if (!headerRow || !body) return; // the panel is left off the Player page (PLAYER_DROP in panelGroups.ts)
  renderSortableHeader(headerRow, TEAMMATE_SYNERGY_COLUMNS, teammateSynergySort, () => renderTeammateSynergy(playerId));
  const rows = computeTeammateSynergy(playerId);
  const sortCol = TEAMMATE_SYNERGY_COLUMNS.find(c => c.key === teammateSynergySort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), teammateSynergySort.dir));
  const fmt = (v, gp) => gp > 0 ? v.toFixed(1) : "—";
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.length === 0
    ? '<tr><td colspan="7" class="empty-state">No games with teammates and real shots logged yet.</td></tr>'
    : rows.map(r => `<tr><td>${playerLink(r.teammate.id, r.teammate.name)}</td><td>${r.with.gp}</td><td>${r.without.gp}</td><td>${fmt(r.with.offRatingPer25, r.with.gp)}</td><td>${fmt(r.without.offRatingPer25, r.without.gp)}</td><td>${fmt(r.with.twoWayPer25, r.with.gp)}</td><td>${fmt(r.without.twoWayPer25, r.without.gp)}</td></tr>`).join("");
}

function computeTwoWayTrend(playerId) {
  const qualifyingGames = qualifyingGamesForPlayer(playerId);
  const sorted = [...qualifyingGames].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const points = sorted.map(g => ({ date: g.date, value: computeRateSummaryForGames(playerId, [g]).twoWayPer25 }));
  const seasonAvg = computeRateSummaryForGames(playerId, qualifyingGames).twoWayPer25;
  return { points, seasonAvg };
}

function renderTwoWayTrendChart(playerId) {
  const { points, seasonAvg } = computeTwoWayTrend(playerId);
  const leagueAvg = leagueAvgOfPlayerTrend(computeTwoWayTrend);
  renderTrendLineChart("playerTwoWayTrend", points, seasonAvg, "Two-Way/G", leagueAvg);
}

const TREND_MIN_POINTS = 5;

const pctOrNull = (num, den) => den > 0 ? (num / den) * 100 : null;

const shotPoints = sh => 2 * sh.fgm + sh.tpm + sh.ftm;

const PLAYER_TREND_STATS = [
  { key: "tovPct", label: "TOV%", unit: "%", decimals: 0, minN: 4, lowerIsBetter: true,
    about: "How often this player turns the ball over relative to their shot attempts: live-ball TOV ÷ (FGA + 0.44×FTA + live-ball TOV). A missed shot ruled out of bounds isn't counted here. Lower is better.",
    compute: (pid, games) => {
      let tov = 0, fga = 0, fta = 0;
      games.forEach(g => {
        const s = g.stats.find(st => st.playerId === pid); if (s) tov += s.liveBallTov;
        const sh = shootingStats(g, pid); fga += sh.fga; fta += sh.fta;
      });
      const den = fga + 0.44 * fta + tov;
      return { value: pctOrNull(tov, den), n: den };
    } },
  { key: "wideOpen", label: "Wide-Open Shooting TS%", unit: "%", decimals: 0, minN: 2,
    about: "True Shooting % on shots with no defender/open. Needs at least 2 wide-open shots in a game to count that game.",
    compute: (pid, games) => {
      let pts = 0, fga = 0;
      games.forEach(g => g.scoringEvents.forEach(ev => {
        if (ev.scorerId !== pid || (ev.points !== 2 && ev.points !== 3)) return;
        if (ev.defenderIds && ev.defenderIds.length > 0) return;
        fga++; if (ev.made !== false) pts += ev.points;
      }));
      return { value: fga > 0 ? (pts / (2 * fga)) * 100 : null, n: fga };
    } },
  { key: "expAgainst", label: "Points Saved vs. Expected (per shot defended)", unit: "pts/shot", decimals: 2, minN: 3,
    about: "How many fewer points than expected this player allowed per shot they defended, given how hard those shots were. Higher is better. Needs at least 3 defended shots in a game.",
    compute: (pid, games, ctx) => {
      let actual = 0, expected = 0, fga = 0;
      games.forEach(g => g.scoringEvents.forEach(ev => {
        if ((ev.points !== 2 && ev.points !== 3) || !(ev.defenderIds || []).includes(pid)) return;
        fga++;
        actual += ev.made !== false ? ev.points : 0;
        const zone = ev.shotLocation ? ctx.zonePpa.byZone[shotBand(ev.shotLocation, ev.points)] : null;
        const x = zone !== null && zone !== undefined ? zone : ctx.zonePpa.overall;
        if (x !== null && x !== undefined) expected += x;
      }));
      return { value: fga > 0 ? (expected - actual) / fga : null, n: fga };
    } },
  { key: "oppFg", label: "Opp FG% (shots defended)", unit: "%", decimals: 0, minN: 3, lowerIsBetter: true,
    about: "How often shots this player was tagged defending went in. Lower is better. Needs at least 3 defended shots in a game.",
    compute: (pid, games) => {
      let beaten = 0, stops = 0;
      games.forEach(g => { const d = gameDefenseStats(g, pid); beaten += d.timesBeaten; stops += d.stops; });
      return { value: pctOrNull(beaten, beaten + stops), n: beaten + stops };
    } },
  { key: "reboundWin", label: "Rebound Battle Win%", unit: "%", decimals: 0, minN: 2,
    about: "Share of contested rebounds this player came away with. Needs at least 2 contested rebounds in a game.",
    compute: (pid, games) => {
      let wins = 0, losses = 0;
      games.forEach(g => g.scoringEvents.forEach(ev => {
        if (ev.made !== false || !ev.rebounderId || ev.turnoverEventId) return;
        const contesters = ev.reboundContesterIds || [];
        if (contesters.length === 0) return;
        if (ev.rebounderId === pid) wins++;
        if (contesters.includes(pid)) losses++;
      }));
      return { value: pctOrNull(wins, wins + losses), n: wins + losses };
    } },
  { key: "fgPct", label: "FG%", unit: "%", decimals: 0, minN: 4,
    about: "Field goal percentage. Needs at least 4 attempts in a game.",
    compute: (pid, games) => {
      let m = 0, a = 0;
      games.forEach(g => { const sh = shootingStats(g, pid); m += sh.fgm; a += sh.fga; });
      return { value: pctOrNull(m, a), n: a };
    } },
  { key: "threePct", label: "3PT%", unit: "%", decimals: 0, minN: 3,
    about: "Three-point percentage. Needs at least 3 attempts in a game.",
    compute: (pid, games) => {
      let m = 0, a = 0;
      games.forEach(g => { const sh = shootingStats(g, pid); m += sh.tpm; a += sh.tpa; });
      return { value: pctOrNull(m, a), n: a };
    } },
  { key: "tsPct", label: "TS%", unit: "%", decimals: 0, minN: 4,
    about: "True Shooting %: points per shot attempt, counting threes and free throws properly. Needs at least 4 attempts in a game.",
    compute: (pid, games) => {
      let pts = 0, fga = 0, fta = 0;
      games.forEach(g => { const sh = shootingStats(g, pid); pts += shotPoints(sh); fga += sh.fga; fta += sh.fta; });
      const den = 2 * (fga + 0.44 * fta);
      return { value: den > 0 ? (pts / den) * 100 : null, n: fga };
    } },
  { key: "twoWay", label: "Two-Way/G", unit: "/G", decimals: 1, minN: 0,
    about: "Offense plus defense rating per game, the same number as the Two-Way Trend above.",
    compute: (pid, games) => ({ value: games.length ? computeRateSummaryForGames(pid, games).twoWayPer25 : null, n: games.length }) },
  { key: "offRating", label: "Off Rating/G", unit: "/G", decimals: 1, minN: 0,
    about: "Offense-only rating per game.",
    compute: (pid, games) => ({ value: games.length ? computeRateSummaryForGames(pid, games).offRatingPer25 : null, n: games.length }) },
  { key: "defRating", label: "Def Rating/G", unit: "/G", decimals: 1, minN: 0,
    about: "Defense-only rating per game.",
    compute: (pid, games) => {
      if (!games.length) return { value: null, n: 0 };
      const r = computeRateSummaryForGames(pid, games);
      return { value: r.twoWayPer25 - r.offRatingPer25, n: games.length };
    } },
  { key: "realContestedOppFg", label: "Real Contested Opp FG%", unit: "%", decimals: 0, minN: 2, lowerIsBetter: true,
    about: "Opp FG% restricted to shots with a medium or heavy contest level: a nominally-tagged defender and one who actually challenged the shot aren't the same thing. Needs at least 2 real-contested shots defended in a game.",
    compute: (pid, games) => {
      let made = 0, attempts = 0;
      games.forEach(g => g.scoringEvents.forEach(ev => {
        if (ev.points !== 2 && ev.points !== 3) return;
        if (!(ev.defenderIds || []).includes(pid)) return;
        if (ev.contestLevel !== "medium" && ev.contestLevel !== "heavy") return;
        attempts++; if (ev.made !== false) made++;
      }));
      return { value: pctOrNull(made, attempts), n: attempts };
    } },
  { key: "engagementRate", label: "Engagement Rate", unit: "%", decimals: 0, minN: 2,
    about: "Share of this player's own tagged defensive assignments that are genuinely competitive (medium/heavy) rather than just going through the motions (light). Needs at least 2 tagged assignments in a game.",
    compute: (pid, games) => {
      let engaged = 0, tagged = 0;
      games.forEach(g => g.scoringEvents.forEach(ev => {
        if (ev.points !== 2 && ev.points !== 3) return;
        if (!(ev.defenderIds || []).includes(pid)) return;
        if (ev.contestLevel === "medium" || ev.contestLevel === "heavy") { engaged++; tagged++; }
        else if (ev.contestLevel === "light" || ev.contestLevel === "beat") tagged++;
      }));
      return { value: pctOrNull(engaged, tagged), n: tagged };
    } },
  { key: "avgResistance", label: "Average Resistance Faced", unit: "", decimals: 2, minN: 2,
    about: "How much real defensive resistance this player faces when they score: none=0/light=1/medium=2/heavy=3, averaged across their own attempts with a contest level reviewed. Needs at least 2 such attempts in a game.",
    compute: (pid, games) => {
      let sum = 0, n = 0;
      games.forEach(g => g.scoringEvents.forEach(ev => {
        if (ev.scorerId !== pid) return;
        if (ev.points !== 2 && ev.points !== 3) return;
        const score = RESISTANCE_LEVEL_SCORE[ev.contestLevel];
        if (score === undefined) return;
        sum += score; n++;
      }));
      return { value: n > 0 ? sum / n : null, n };
    } },
  { key: "shotMakingAdded", label: "Shot-Making Added per Attempt", unit: "pts", decimals: 2, minN: 3,
    about: "Actual points minus xPTS (league average points-per-attempt for that shot's exact zone x shot type x contest level combo), averaged per attempt: separates scoring a lot because the shots are easy from scoring efficiently on hard shots. Needs at least 3 attempts in a game.",
    compute: (pid, games, ctx) => {
      let attempts = 0, added = 0;
      games.forEach(g => g.scoringEvents.forEach(ev => {
        if (ev.scorerId !== pid) return;
        const x = xptsForShot(ev, ctx.combos, ctx.zonePpa);
        if (x === null) return;
        attempts++;
        added += (ev.made !== false ? ev.points : 0) - x;
      }));
      return { value: attempts > 0 ? added / attempts : null, n: attempts };
    } },
  { key: "selfInflictedTovPct", label: "Self-Inflicted Turnover %", unit: "%", decimals: 0, minN: 2, lowerIsBetter: true,
    about: "Share of this player's own tagged live-ball turnovers that were self-inflicted (Bad Pass, Lost Handle, Possession/Decision Error, Drive/Finish Error) rather than a genuine Stripped forced by the defense. Needs at least 2 tagged turnovers in a game.",
    compute: (pid, games) => {
      let selfInflicted = 0, tagged = 0;
      games.forEach(g => g.turnoverEvents.forEach(ev => {
        if (ev.playerId !== pid) return;
        if (ev.missEventId) return;
        if (!ev.turnoverType) return;
        tagged++;
        if (SELF_INFLICTED_TURNOVER_TYPES.has(ev.turnoverType)) selfInflicted++;
      }));
      return { value: pctOrNull(selfInflicted, tagged), n: tagged };
    } }
];

let playerStatTrendKey = "tovPct";

function computePlayerStatTrend(playerId, stat, ctx) {
  const games = [...qualifyingGamesForPlayer(playerId)].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const points = [];
  let excluded = 0;
  games.forEach(g => {
    const r = stat.compute(playerId, [g], ctx);
    if (r.value === null || r.value === undefined || (stat.minN && r.n < stat.minN)) { excluded++; return; }
    points.push({ date: g.date, value: r.value, n: r.n });
  });
  const season = stat.compute(playerId, games, ctx);
  return { points, seasonAvg: season.value === undefined ? null : season.value, excluded };
}

function renderPlayerStatTrend(playerId) {
  const select = document.getElementById("playerStatTrendSelect");
  const chart = document.getElementById("playerStatTrend");
  const note = document.getElementById("playerStatTrendNote");
  if (!select || !chart) return;
  if (select.options.length === 0) {
    PLAYER_TREND_STATS.forEach(s => {
      const opt = document.createElement("option");
      opt.value = s.key;
      opt.textContent = s.label;
      select.appendChild(opt);
    });
    select.addEventListener("change", () => {
      playerStatTrendKey = select.value;
      if (currentPlayerId) renderPlayerStatTrend(currentPlayerId);
    });
  }
  select.value = playerStatTrendKey;
  const stat = PLAYER_TREND_STATS.find(s => s.key === playerStatTrendKey) || PLAYER_TREND_STATS[0];
  const ctx = { zonePpa: computeLeagueZonePointsPerAttempt(), combos: computeXptsCombos() };
  const { points, seasonAvg, excluded } = computePlayerStatTrend(playerId, stat, ctx);
  const leagueAvg = leagueAvgOfPlayerTrend(pid => ({ seasonAvg: computePlayerStatTrend(pid, stat, ctx).seasonAvg }));
  const faded = points.length < TREND_MIN_POINTS;
  renderTrendLineChart("playerStatTrend", points, seasonAvg, stat.unit, leagueAvg, { decimals: stat.decimals, faded });
  const parts = [stat.about];
  if (faded && points.length > 0) parts.push(`Only ${points.length} game${points.length === 1 ? "" : "s"} so far, too few to call a trend (the line is faded until there are ${TREND_MIN_POINTS}).`);
  if (excluded > 0) parts.push(`${excluded} game${excluded === 1 ? " was" : "s were"} left out for too few attempts.`);
  note.textContent = parts.join(" ");
}

function leagueAvgOfPlayerTrend(trendFn) {
  const vals = state.players.map(p => trendFn(p.id).seasonAvg).filter(v => v !== null && v !== undefined);
  return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

function computeTeammateQualityTrend(playerId) {
  const board = computeLeaderboard();
  const offRtgById = {};
  board.forEach(r => { offRtgById[r.player.id] = r.gp > 0 ? r.offRatingPer25 : null; });
  const qualifyingGames = qualifyingGamesForPlayer(playerId);
  const sorted = [...qualifyingGames].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const points = [];
  let sumQuality = 0, countAppearances = 0;
  sorted.forEach(g => {
    const myTeam = g.teamA.includes(playerId) ? g.teamA : g.teamB;
    const qualities = myTeam.filter(id => id !== playerId).map(id => offRtgById[id]).filter(v => v !== null && v !== undefined);
    if (qualities.length === 0) return;
    points.push({ date: g.date, value: qualities.reduce((a, b) => a + b, 0) / qualities.length });
    sumQuality += qualities.reduce((a, b) => a + b, 0);
    countAppearances += qualities.length;
  });
  return { points, seasonAvg: countAppearances > 0 ? sumQuality / countAppearances : null };
}

function renderTeammateQualityChart(playerId) {
  const { points, seasonAvg } = computeTeammateQualityTrend(playerId);
  const leagueAvg = leagueAvgOfPlayerTrend(computeTeammateQualityTrend);
  renderTrendLineChart("playerTeammateQuality", points, seasonAvg, "Off Rating/G", leagueAvg);
}

function computeDefensiveMatchupDifficultyTrend(playerId) {
  const board = computeLeaderboard();
  const offRtgById = {};
  board.forEach(r => { offRtgById[r.player.id] = r.gp > 0 ? r.offRatingPer25 : null; });
  const qualifyingGames = qualifyingGamesForPlayer(playerId);
  const sorted = [...qualifyingGames].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const points = [];
  let sumQuality = 0, countShots = 0;
  sorted.forEach(g => {
    const qualities = g.scoringEvents
      .filter(ev => (ev.defenderIds || []).includes(playerId))
      .map(ev => offRtgById[ev.scorerId])
      .filter(v => v !== null && v !== undefined);
    if (qualities.length === 0) return;
    points.push({ date: g.date, value: qualities.reduce((a, b) => a + b, 0) / qualities.length });
    sumQuality += qualities.reduce((a, b) => a + b, 0);
    countShots += qualities.length;
  });
  return { points, seasonAvg: countShots > 0 ? sumQuality / countShots : null };
}

function renderDefensiveMatchupDifficultyChart(playerId) {
  const { points, seasonAvg } = computeDefensiveMatchupDifficultyTrend(playerId);
  const leagueAvg = leagueAvgOfPlayerTrend(computeDefensiveMatchupDifficultyTrend);
  renderTrendLineChart("playerDefensiveMatchupDifficulty", points, seasonAvg, "Opp Off Rating/G", leagueAvg);
}

function renderPlayerDefensiveLoadPanel(playerId) {
  const wrap = document.getElementById("defensiveLoad");
  if (!wrap) return;
  const board = computeLeaderboard();
  const row = board.find(r => r.player.id === playerId);
  const load = row ? row.defensiveLoad : null;
  if (!row || load === null) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    wrap.innerHTML = `<p class="empty-state">Not enough tagged defensive volume yet across enough games to show this (needs ${DEFENSIVE_LOAD_MIN_SHARE}+ expected tagged possessions season-to-date).</p>`;
    return;
  }
  const oppFgPct = pct(row.defense.timesBeaten, row.defense.timesBeaten + row.defense.stops);
  const defRtg = defensiveRating(row.rate, row.rateDefense);
  const leagueAvgOppFg = computeLeagueAvgOppFg(board);
  const xpa = row.expectedPointsAgainst;
  const xpaText = xpa
    ? `, Pts Allowed Under Exp: ${xpa.pointsAllowedUnderExpected >= 0 ? "+" : ""}${xpa.pointsAllowedUnderExpected.toFixed(1)}`
    : "";
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `
    <p class="score-display">${load.toFixed(2)}x <span class="hint" style="margin:0">(Opp FG%: ${formatPct(oppFgPct)}, Def Rating/G: ${defRtg.toFixed(1)}${xpaText})</span></p>
    <p class="hint" style="margin:8px 0 0">${escapeHtml(describeDefensiveLoad(load, oppFgPct, leagueAvgOppFg))}</p>
  `;
}

function computeOffensiveMatchupDifficultyTrend(playerId) {
  const board = computeLeaderboard();
  const defRtgById = {};
  board.forEach(r => { defRtgById[r.player.id] = r.gp > 0 ? defensiveRating(r.rate, r.rateDefense) : null; });
  const qualifyingGames = qualifyingGamesForPlayer(playerId);
  const sorted = [...qualifyingGames].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const points = [];
  let sumQuality = 0, countTags = 0;
  sorted.forEach(g => {
    const qualities = [];
    g.scoringEvents
      .filter(ev => ev.scorerId === playerId && (ev.points === 2 || ev.points === 3))
      .forEach(ev => {
        (ev.defenderIds || []).forEach(id => {
          const q = defRtgById[id];
          if (q !== null && q !== undefined) qualities.push(q);
        });
      });
    if (qualities.length === 0) return;
    points.push({ date: g.date, value: qualities.reduce((a, b) => a + b, 0) / qualities.length });
    sumQuality += qualities.reduce((a, b) => a + b, 0);
    countTags += qualities.length;
  });
  return { points, seasonAvg: countTags > 0 ? sumQuality / countTags : null };
}

function renderOffensiveMatchupDifficultyChart(playerId) {
  const { points, seasonAvg } = computeOffensiveMatchupDifficultyTrend(playerId);
  const leagueAvg = leagueAvgOfPlayerTrend(computeOffensiveMatchupDifficultyTrend);
  renderTrendLineChart("playerOffensiveMatchupDifficulty", points, seasonAvg, "Opp Def Rating/G", leagueAvg);
}

function computeAssistedByBreakdown(playerId) {
  const board = computeLeaderboard();
  const offRtgById = {};
  board.forEach(r => { offRtgById[r.player.id] = r.gp > 0 ? r.offRatingPer25 : null; });
  let fgm = 0, assistedFgm = 0;
  const byAssister = {};
  state.games.filter(isQualifyingGame).forEach(g => {
    g.scoringEvents.forEach(ev => {
      if (ev.scorerId !== playerId || ev.made === false) return;
      if (ev.points !== 2 && ev.points !== 3) return;
      fgm++;
      if (ev.assistId) {
        assistedFgm++;
        byAssister[ev.assistId] = (byAssister[ev.assistId] || 0) + 1;
      }
    });
  });
  const assisters = Object.entries(byAssister).map(([id, assists]) => {
    const player = state.players.find(p => p.id === id);
    return { player, assists, offRatingPer25: offRtgById[id] ?? null };
  }).filter(a => a.player).sort((a, b) => b.assists - a.assists);
  const weightedSum = assisters.reduce((sum, a) => sum + (a.offRatingPer25 !== null ? a.offRatingPer25 * a.assists : 0), 0);
  const weightedCount = assisters.reduce((sum, a) => sum + (a.offRatingPer25 !== null ? a.assists : 0), 0);
  return {
    fgm, assistedFgm, assistedPct: pct(assistedFgm, fgm), assisters,
    avgAssisterQuality: weightedCount > 0 ? weightedSum / weightedCount : null
  };
}

function renderAssistedByPanel(playerId) {
  const wrap = document.getElementById("playerAssistedBy");
  if (!wrap) return;
  const { fgm, assistedFgm, assistedPct, assisters, avgAssisterQuality } = computeAssistedByBreakdown(playerId);
  if (fgm === 0) {
    wrap.innerHTML = '<p class="empty-state">No field goals logged yet.</p>';
    return;
  }
  // League baselines for both headline numbers, same "is this actually high or low" context the
  // trend charts' own league-average reference line gives — computed from every other player's
  // own breakdown rather than a single leaguewide pool, so a player who barely shoots doesn't
  // quietly dominate the average the way pooling every make league-wide would let them.
  const otherBreakdowns = state.players.filter(p => p.id !== playerId).map(p => computeAssistedByBreakdown(p.id)).filter(b => b.fgm > 0);
  const leagueAvgAssistedPct = otherBreakdowns.length > 0
    ? otherBreakdowns.reduce((sum, b) => sum + b.assistedPct, 0) / otherBreakdowns.length
    : null;
  const leagueAvgAssisterQuality = (() => {
    const vals = otherBreakdowns.map(b => b.avgAssisterQuality).filter(v => v !== null);
    return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  })();
  const assistedPctNote = leagueAvgAssistedPct !== null ? ` (league average: ${formatPct(leagueAvgAssistedPct)})` : "";
  const qualityNote = avgAssisterQuality !== null
    ? `, average assister quality: ${avgAssisterQuality.toFixed(1)} Off Rating/G${leagueAvgAssisterQuality !== null ? ` (league average: ${leagueAvgAssisterQuality.toFixed(1)})` : ""}`
    : "";
  const rows = assisters.length === 0
    ? '<tr><td colspan="3" class="empty-state">No assisted makes yet.</td></tr>'
    : assisters.map(a => `<tr><td>${playerLink(a.player.id, a.player.name)}</td><td>${a.assists}</td><td>${a.offRatingPer25 !== null ? a.offRatingPer25.toFixed(1) : "—"}</td></tr>`).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <p class="hint" style="margin:0 0 10px">${assistedFgm} of ${fgm} makes were assisted (${formatPct(assistedPct)}${assistedPctNote})${qualityNote}.</p>
    <div class="table-scroll">
      <table class="matchup-table">
        <thead><tr><th>Teammate</th><th>Assists</th><th>Their Off Rating/G</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

const LEADERBOARD_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name, tooltip: "Click a name to open that player's detail page." },
  { key: "gp", label: "GP", accessor: r => r.gp, tooltip: "Games with real shots logged. A game that's just been rostered but not reviewed yet doesn't count." },
  { key: "w", label: "W", accessor: r => r.wins, tooltip: "Wins, counted only for games with real shots logged." },
  { key: "l", label: "L", accessor: r => r.losses, tooltip: "Losses, counted only for games with real shots logged." },
  { key: "pct", label: "PCT", accessor: r => r.winPct, display: r => formatPct(r.winPct), tooltip: "Win percentage: wins / (wins + losses)." },
  { key: "pts", label: "PTS/G", accessor: r => r.rate.pts, display: r => r.rate.pts.toFixed(1), tooltip: "Points, per game in the game (not per game; see the note above the table)." },
  { key: "shotpct", label: "Shot%", advanced: true, accessor: r => r.shotPct, display: r => formatPct(r.shotPct), tooltip: "Share of their own team's field goal attempts that were theirs, across games they played: not the league's shots, their team's. A season-long share (their FGA / their team's FGA in those same games), not a per-game rate." },
  { key: "astpct", label: "AST%", advanced: true, accessor: r => r.astPct, display: r => formatPct(r.astPct), tooltip: "Share of their own team's assists that were theirs, across games they played: not the league's assists, their team's. A season-long share (their AST / their team's AST in those same games), not a per-game rate." },
  { key: "orebpct", label: "OREB%", advanced: true, accessor: r => r.orebPct, display: r => formatPct(r.orebPct), tooltip: "Real Total Rebound %-style share: this player's OREB divided by every offensive rebound available on their team's misses that game (their team's OREB plus the opponent's DREB on those same misses), not just their own team's OREB total like Shot%/AST% above, since a rebound is contested between both teams. Poolean has no substitutions, so a rostered player is on the floor for the whole game; the minutes-played term real rebound rate stats normally need just doesn't apply here. A season-long share, not a per-game rate." },
  { key: "drebpct", label: "DREB%", advanced: true, accessor: r => r.drebPct, display: r => formatPct(r.drebPct), tooltip: "Same idea as OREB% for the other side of the ball: this player's DREB divided by every defensive rebound available on the opponent's misses that game (their team's DREB plus the opponent's OREB on those same misses). A season-long share, not a per-game rate." },
  { key: "trebpct", label: "TRB%", advanced: true, accessor: r => r.trebPct, display: r => formatPct(r.trebPct), tooltip: "OREB and DREB combined: this player's total rebounds divided by every rebound actually available across the games they played (OREB% and DREB%'s two pools added together). Same no-substitutions reasoning as OREB%/DREB% above; a season-long share, not a per-game rate." },
  { key: "rebpermiss", label: "REB/Miss", advanced: true, accessor: r => r.rebPerMiss, display: r => formatPct(r.rebPerMiss), tooltip: "Rebounds per missed shot by either team in games they played: how often they came away with the ball when one was available. Unlike TRB%, it does not depend on how many rebounds the teams grabbed." },
  { key: "stlperplay", label: "STL/Opp Play", advanced: true, accessor: r => r.stlPerOppPlay, display: r => formatPct(r.stlPerOppPlay), tooltip: "Steals per opponent play, counting the other team's shots and turnovers in games they played. Per game steals rise when a game has more turnovers; this holds the number of chances steady." },
  { key: "astpermate", label: "AST/Mate FG", advanced: true, accessor: r => r.astPerMateFg, display: r => formatPct(r.astPerMateFg), tooltip: "Assists per teammate made field goal in games they played: how often a teammate's basket came off their pass. Unlike AST%, it does not depend on how many assists the team had in all." },
  { key: "tovpct", label: "TOV%", advanced: true, accessor: r => r.tovPct, display: r => formatPct(r.tovPct), tooltip: "How often this player turned it over relative to their own scoring opportunities: TOV ÷ (FGA + 0.44×FTA + TOV), the same FTA-equivalent scaling True Shooting % uses. Not a share of the team's turnovers like Shot%/AST% above; a turnover isn't a shared resource the way a shot or an assist is, so this measures usage instead: of the times this player had the ball in a position to score or give it away, how often it was the latter." },
  { key: "livetov25", label: "Live TOV/G", accessor: r => r.liveTovPer25, display: r => r.liveTovPer25.toFixed(1), tooltip: "Live-ball turnovers are the ones where the other team gets the ball with the defense still moving, so they lead to transition scoring. Stolen or blocked shots are already counted as shots, so they are left out." },
  { key: "livetovshare", label: "Live-Ball Share", advanced: true, accessor: r => r.liveTovShare, display: r => formatPct(r.liveTovShare), tooltip: "The share of this player's turnovers that were live-ball. The rest were stolen or blocked shots, which are counted as shots." },
  { key: "fg", label: "FG", accessor: r => pct(r.shooting.fgm, r.shooting.fga), display: r => formatShootingSplit(r.rateShooting.fgm, r.rateShooting.fga, true), tooltip: "Field goals made/attempted (2s and 3s combined), per game, with FG%." },
  { key: "tpt", label: "3PT", accessor: r => pct(r.shooting.tpm, r.shooting.tpa), display: r => formatShootingSplit(r.rateShooting.tpm, r.rateShooting.tpa, true), tooltip: "3-pointers made/attempted, per game, with 3PT%. See the 3PT Shot Distance panel below for the Arc/Deep breakdown." },
  { key: "ft", label: "FT", accessor: r => pct(r.shooting.ftm, r.shooting.fta), display: r => formatShootingSplit(r.rateShooting.ftm, r.rateShooting.fta, true), tooltip: "Free throws made/attempted, per game, with FT%." },
  { key: "efg", label: "eFG%", accessor: r => effectiveFgPct(r.shooting.fgm, r.shooting.tpm, r.shooting.fga), display: r => formatPct(effectiveFgPct(r.shooting.fgm, r.shooting.tpm, r.shooting.fga)), tooltip: "Effective FG%: field goal percentage weighted so a made 3 counts as 1.5 made 2s." },
  { key: "ts", label: "TS%", accessor: r => trueShootingPct(r.totals.pts, r.shooting.fga, r.shooting.fta), display: r => formatPct(trueShootingPct(r.totals.pts, r.shooting.fga, r.shooting.fta)), tooltip: "True Shooting %: overall scoring efficiency across field goals and free throws combined." },
  { key: "ptsoverxp", label: "Pts +/- Exp", advanced: true,
    accessor: r => r.expectedPoints ? r.expectedPoints.pointsOverExpected : null,
    display: r => {
      if (!r.expectedPoints) return "—";
      const v = r.expectedPoints.pointsOverExpected;
      return `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;
    },
    tooltip: "Points Over Expected: every field goal attempt gets an expected value from its own zone's real, empirical league-average points-per-attempt (this season's own League TS% by Shot Distance, expressed as points instead of a percentage): an unmarked shot location falls back to the league's overall average rather than being dropped. This player's actual points scored on those same attempts, minus that sum, across the whole season (a total, not a per-game rate). Positive means outscoring what an average shooter would on the exact same shot selection: real shooting skill on those specific shots, not just an easier shot diet. Free throws excluded entirely (no shot location, no zone, uncontested by rule)." },
  { key: "shotdiff", label: "Shot Diff/G", advanced: true,
    accessor: r => r.shotAttemptDiff ? r.shotAttemptDiff.diffPerGame : null,
    display: r => {
      if (!r.shotAttemptDiff) return "—";
      const v = r.shotAttemptDiff.diffPerGame;
      return `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;
    },
    tooltip: "Shot Attempt Differential, per game: this player's own team's total field goal attempts (made or missed, regardless of outcome) minus the opponent's, averaged across the games they played. A real, separate signal from shooting efficiency (TS%/eFG% already cover that): closer to shot creation and tempo control, whether this player's side tends to generate (or allow) more total looks. Deliberately a plain per-game differential, not a normalized /G rate, matching the real stat's own simplicity: count every attempt equally, don't weight by quality. Excludes any game flagged Stopped Early (Export, Review Stopped-Early Games): a partial game's shot count isn't comparable to a complete one." },
  { key: "rebdiff", label: "Reb Diff/G", advanced: true,
    accessor: r => r.reboundDiff ? r.reboundDiff.diffPerGame : null,
    display: r => {
      if (!r.reboundDiff) return "—";
      const v = r.reboundDiff.diffPerGame;
      return `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;
    },
    tooltip: "Rebound Differential, per game: this player's own team's total rebounds (OREB+DREB combined) minus the opponent's, averaged across the games they played. Team-level, not individual rebound-battle attribution: a missed shot only ever tracks one rebounderId, with no data on who else contested it, so 'who wins a specific ball' isn't something this tool can answer without new tracking. This is the real signal available now: does this player's side tend to control the boards overall. Same Stopped Early exclusion as Shot Diff/G." },
  { key: "pace", label: "Pace", advanced: true,
    accessor: r => r.paceAndPpp ? r.paceAndPpp.pace : null,
    display: r => r.paceAndPpp ? r.paceAndPpp.pace.toFixed(1) : "—",
    tooltip: "Total logged plays per game (every scoring attempt, turnover, and steal combined, across their own team, in games they played): a real count of how much game actually happened, closer to a true possession count than the combined-points normalization every other rate stat here uses. Excludes any game flagged Stopped Early (Export, Review Stopped-Early Games): a partial game's play count isn't comparable to a complete one." },
  { key: "ppp", label: "PPP", advanced: true,
    accessor: r => r.paceAndPpp ? r.paceAndPpp.ppp : null,
    display: r => r.paceAndPpp ? r.paceAndPpp.ppp.toFixed(2) : "—",
    tooltip: "Points per total play (their own team's points divided by Pace's play count): scoring efficiency measured against actual plays rather than combined score. Same Stopped Early exclusion as Pace." },
  { key: "winshares", label: "Win Shares (beta)", advanced: true,
    accessor: r => r.winShares ? r.winShares.winShares : null,
    display: r => r.winShares ? r.winShares.winShares.toFixed(2) : "—",
    tooltip: "Experimental, provisional: this season's share of actual team wins credited to this player, from a regression fit fresh against real game margins (not an assumed points scale like GmSc/Two-Way), sign-constrained so each stat can only push in its basketball-plausible direction. See the Win Shares Model panel below for this fit's current sample size, alpha, and leave-one-out validation numbers. Not enough data yet to trust for anything with real stakes. Excludes any game flagged Stopped Early: a margin from an incomplete game isn't a real outcome to fit against." },
  { key: "dunks", label: "Dunks", advanced: true, accessor: r => r.dunks, tooltip: "Made dunks, season total (not per-game: a counting stat, not a rate). Only counts shots tagged as a dunk in Stat Entry; games logged before that field existed need a manual pass (Export, Review Possible Dunks) before they count here." },
  { key: "dunkpct", label: "Dunk%", advanced: true, accessor: r => r.dunkPct, display: r => formatPct(r.dunkPct), tooltip: "Share of this player's own field goal attempts (2s and 3s combined) that were tagged as a dunk, make or miss: how much of their offense is above the rim. Same Review Possible Dunks caveat as Dunks: undercounts until older games are backfilled." },
  { key: "selfcreated", label: "Self-Created %", advanced: true,
    accessor: r => r.shotCreation ? r.shotCreation.noHeaves.selfCreatedPct : null,
    display: r => {
      if (!r.shotCreation || r.shotCreation.noHeaves.selfCreatedPct === null) return "—";
      const raw = r.shotCreation.selfCreatedPct;
      return `${formatPct(r.shotCreation.noHeaves.selfCreatedPct)}${raw !== null ? ` (${formatPct(raw)} incl. heaves)` : ""}`;
    },
    tooltip: `Share of this player's own ATTEMPTS (makes and misses, 2s and 3s) with no passer credited, deep heaves excluded from both sides of the rate entirely (a grabbed rebound immediately heaved up reflects no real shot-creation skill, so it's dropped rather than counted as a failure to self-create). The raw rate including heaves is shown underneath for reference. Needs ${SHOT_CREATION_MIN_FGA}+ qualifying attempts before showing.` },
  { key: "realplaymaking", label: "Real Playmaking Volume/G", advanced: true,
    accessor: r => r.realPlaymaking ? r.realPlaymaking.shotsCreatedPer25 : null,
    display: r => r.realPlaymaking ? `${r.realPlaymaking.shotsCreatedPer25.toFixed(1)} (${r.realPlaymaking.shotsCreated} shots, ${r.realPlaymaking.pointsGenerated} pts, ${r.realPlaymaking.oldAssists} old assists)` : "—",
    tooltip: `Every pass that led to ANY attempt, make or miss (passerId), per game: same rate convention as every other /G column here, so this compares fairly across different games-played totals instead of just rewarding volume. Replaces raw assist count as the primary passing-volume stat, since assists alone silently hide every good pass that led to a miss. Season totals and the old assist count are shown underneath for reference. Needs ${REAL_PLAYMAKING_MIN}+ shots created before showing.` },
  { key: "passquality", label: "Weighted Pass Quality", advanced: true,
    accessor: r => r.passQuality ? r.passQuality.avgQuality : null,
    display: r => r.passQuality ? `${r.passQuality.avgQuality.toFixed(2)} (${r.passQuality.volume} passes)` : "—",
    tooltip: `Average zone value x openness weight across every shot this player passed into: separates "passes often" from "creates good shots when they do." Openness rewards a looser contest (the passer created more real separation): weights are a reasonable starting guess, not a validated formula yet. A contested shot the shooter held first is on the shooter, so it is left out of the average. Needs ${PASS_QUALITY_MIN_VOLUME}+ passes before showing.` },
  { key: "moneyzone", label: "Money Zone %", advanced: true,
    accessor: r => {
      const money = r.shooting.closeA + r.shooting.tpArcA;
      const total = money + r.shooting.midA + r.shooting.tpDeepA;
      return total > 0 ? pct(money, total) : null;
    },
    display: r => {
      const money = r.shooting.closeA + r.shooting.tpArcA;
      const total = money + r.shooting.midA + r.shooting.tpDeepA;
      return total > 0 ? formatPct(pct(money, total)) : "—";
    },
    tooltip: "Share of this player's own zone-marked field goal attempts from the two real-positive-value zones (Close, 3PT Line) rather than the two weak ones (Midrange, 3PT Deep): see the Shot Distance panel below for the four-way split this collapses into one number. How much of this diet is good shots, at a glance, not a read on whether they're making them." },
  { key: "oreb", label: "OREB/G", accessor: r => r.rate.oreb, display: r => r.rate.oreb.toFixed(1), tooltip: "Offensive rebounds (grabbed by a teammate of the shooter), per game." },
  { key: "dreb", label: "DREB/G", accessor: r => r.rate.dreb, display: r => r.rate.dreb.toFixed(1), tooltip: "Defensive rebounds (grabbed by an opponent of the shooter), per game." },
  { key: "foughtreb", label: "Fought REB/G", accessor: r => foughtReboundsPer25(r), display: r => foughtReboundsPer25(r).toFixed(1), tooltip: "Rebounds per game, with a rebound nobody contested counted as half: separates winning boards from standing where the ball falls. Rebounds with no contest tag count in full." },
  { key: "ast", label: "AST/G", accessor: r => r.rate.ast, display: r => r.rate.ast.toFixed(1), tooltip: "Assists (credited on a made shot when a teammate is tagged as the passer), per game." },
  { key: "stl", label: "STL/G", accessor: r => r.rate.stl, display: r => r.rate.stl.toFixed(1), tooltip: "Steals, per game. Feeds Def Rating below." },
  { key: "tovcredit", label: "TOV Credit %", advanced: true,
    accessor: r => r.turnoverCredit ? r.turnoverCredit.rate : null,
    display: r => r.turnoverCredit ? formatPct(r.turnoverCredit.rate) : "—",
    tooltip: `Of every turnover the opponent committed in games this player's own team was on defense (credited or not: the whole pool a credited one could come from), what share did this player individually get credited for forcing (a real steal, or being named on a standalone turnover)? A turnover with no one credited has no defender tag at all, so it can't honestly be pinned on one specific teammate over another; this only compares against the real, checkable pool. Separates active disruption from benefiting off sloppy opposing possessions without causing them. Needs ${TURNOVER_CREDIT_MIN_POOL}+ team turnovers forced.` },
  { key: "blk", label: "BLK/G", accessor: r => r.rate.blk, display: r => r.rate.blk.toFixed(1), tooltip: "Blocks (credited on a missed shot when this player is tagged as the blocker), per game. Feeds Def Rating below, except when the block is already one of this player's own Stops (the usual case); see Def Rating's own tooltip." },
  { key: "tov", label: "TOV/G", accessor: r => r.rate.tov, display: r => r.rate.tov.toFixed(1), tooltip: "Turnovers (including ones forced by a steal, or a miss ruled out of bounds), per game." },
  { key: "atov", label: "A/TO", accessor: r => r.tovSplit.liveBall === 0 ? (r.totals.ast === 0 ? 0 : Infinity) : r.totals.ast / r.tovSplit.liveBall, display: r => r.astTov, tooltip: "Assist-to-turnover ratio, counting live-ball turnovers only: a missed shot ruled out of bounds isn't charged against it (see TOV Recomputed below)." },
  { key: "pf", label: "PF/G", accessor: r => r.rate.pf, display: r => r.rate.pf.toFixed(1), tooltip: "Personal fouls, per game." },
  { key: "ptsAllowed", label: "Pts Allowed/G", accessor: r => r.rateDefense.ptsAllowed, display: r => r.rateDefense.ptsAllowed.toFixed(1), tooltip: "Points scored by opponents on shots where this player was the tagged defender, per game." },
  { key: "oppfg", label: "Opp FG%", accessor: r => pct(r.defense.timesBeaten, r.defense.timesBeaten + r.defense.stops), display: r => formatPct(pct(r.defense.timesBeaten, r.defense.timesBeaten + r.defense.stops)), tooltip: "Shooting percentage of everyone this player was tagged defending, make or miss: a real 'shooting percentage allowed.'" },
  { key: "oppefg", label: "Opp eFG%", advanced: true,
    accessor: r => effectiveFgPct(r.defense.timesBeaten, r.defense.tpmAgainst, r.defense.timesBeaten + r.defense.stops),
    display: r => formatPct(effectiveFgPct(r.defense.timesBeaten, r.defense.tpmAgainst, r.defense.timesBeaten + r.defense.stops)),
    tooltip: "Opp FG%'s value-weighted counterpart, the exact same formula offensive eFG% uses just applied to shots allowed: a made 3 counts as 1.5x a made 2. Separates a defender who allows a lot of made 3s from one allowing the same raw FG% but mostly on 2s, who currently look identical on plain Opp FG% alone." },
  { key: "beaten", label: "Beaten/G", accessor: r => r.rateDefense.timesBeaten, display: r => r.rateDefense.timesBeaten.toFixed(1), tooltip: "Times scored on while tagged as the defender on a made shot, per game." },
  { key: "stops", label: "Stops/G", accessor: r => r.rateDefense.stops - (r.rateDefense.beatMisses || 0), display: r => (r.rateDefense.stops - (r.rateDefense.beatMisses || 0)).toFixed(1), tooltip: "Times tagged as the defender on a missed shot, per game." },
  { key: "defrtg25", label: "Def Rating/G", accessor: r => defensiveRating(r.rate, r.rateDefense), display: r => defensiveRating(r.rate, r.rateDefense).toFixed(1), tooltip: "This tool's Defensive Rating: STL, plus BLK (only when it isn't already one of this player's own Stops, so a blocked-and-tagged shot isn't credited twice), plus Stops minus Beaten minus 0.4×Pts Allowed, all per game. Not points-allowed-per-100-possessions like the NBA stat of the same name; possessions aren't tracked here, so combined points stands in as the pace proxy, same as every other per-game rate on this board. 0 for anyone never tagged as a defender with no steals or blocks, not a penalty for conservative tagging." },
  { key: "ptsallowedunderxp", label: "Pts Allowed Under Exp", advanced: true,
    accessor: r => r.expectedPointsAgainst ? r.expectedPointsAgainst.pointsAllowedUnderExpected : null,
    display: r => {
      if (!r.expectedPointsAgainst) return "—";
      const v = r.expectedPointsAgainst.pointsAllowedUnderExpected;
      return `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;
    },
    tooltip: "Expected Points' defensive counterpart, using the same zone rates: every shot this player is tagged defending gets that shot zone's league-average points-per-attempt as its expected value (Close/Midrange/Line/Deep), summed and compared to what was actually scored on them. Positive means allowing fewer points than the shot difficulty they actually faced would predict, the good outcome for defense (opposite sign convention from offensive Pts +/- Exp, where scoring more than expected is good). Separates 'suppresses shooting below what's normal for the shots faced' from 'happens to face an easier or harder mix of shots than average': Opp FG% alone can't tell those apart. Needs 10+ tagged defended shots to show at all; inherits the same still-early zone-rate caveat as offensive Expected Points, and doesn't touch the separate, still-open question of whether a 'beaten' shot was genuinely well-defended or not." },
  { key: "offrtg25", label: "Off Rating/G", accessor: r => r.offRatingPer25, display: r => r.offRatingPer25.toFixed(1), tooltip: "Offense-only Game Score: PTS, shooting efficiency, rebounds, assists, TOV, and fouls, adapted from the standard basketball Game Score formula, minus its STL and BLK terms, which live in Def Rating instead, per game." },
  { key: "twoway25", label: "Two-Way/G", accessor: r => r.twoWayPer25, display: r => r.twoWayPer25.toFixed(1), tooltip: "Off Rating plus Def Rating, per game." },
  { key: "last5", label: "Last 5", accessor: r => r.last5OffRatingPer25, display: r => r.last5Gp > 0 ? `${r.last5Trend} ${r.last5OffRatingPer25.toFixed(1)}` : "—", tooltip: "Off Rating/G over their last 5 games with real shots logged (fewer if they haven't played 5 yet). ▲/▼ shows whether that's above or below their season Off Rating/G; within ±0.5 counts as flat (–)." }
];

let leaderboardSort = { key: "twoway25", dir: "desc" };

const SHOW_ADVANCED_COLS_KEY = "poolLeagueShowAdvancedCols";

let showAdvancedCols = localStorage.getItem(SHOW_ADVANCED_COLS_KEY) === "true";

function visibleLeaderboardColumns() {
  return LEADERBOARD_COLUMNS.filter(c => !c.advanced || showAdvancedCols);
}

function updateAdvancedColsBtnLabel() {
  const input = document.getElementById("toggleAdvancedColsBtn");
  if (input) input.checked = showAdvancedCols;
}

function updateImbalancedGamesBtnLabel() {
  const input = document.getElementById("toggleImbalancedGamesBtn");
  if (input) input.checked = includeImbalancedGames;
}

function updateOutlierGamesBtnLabel() {
  const input = document.getElementById("toggleOutlierGamesBtn");
  if (input) input.checked = includeOutlierGames;
}

const PAST_SEASONS_TOGGLE_BTN_IDS = ["togglePastSeasonsBtn", "togglePastSeasonsBtnPlayer"];

function updatePastSeasonsBtnLabel() {
  PAST_SEASONS_TOGGLE_BTN_IDS.forEach(id => {
    const input = document.getElementById(id);
    if (!input) return;
    if (!state.currentSeasonStartedAt) {
      input.checked = false;
      input.disabled = true;
      input.title = "No season has been closed yet (Export → Data Management → Start New Season). Nothing archived to include.";
      return;
    }
    input.disabled = false;
    input.title = "";
    input.checked = includePastSeasons;
  });
}

function togglePastSeasonsInclusion(e) {
  includePastSeasons = e.target.checked;
  localStorage.setItem(INCLUDE_PAST_SEASONS_KEY, String(includePastSeasons));
  updatePastSeasonsBtnLabel();
  invalidateComputedCaches();
  // isQualifyingGame() feeds both views off the same flag, so both need a fresh render — cheap
  // even for the one not currently on screen, and keeps it correct whenever the user switches
  // back rather than re-deriving on tab switch.
  renderLeaderboard();
  if (currentPlayerId) renderPlayerDetail();
}

function compareForSort(a, b, dir) {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  const cmp = typeof a === "string" ? a.localeCompare(b) : a - b;
  return dir === "asc" ? cmp : -cmp;
}

function renderSortableHeader(headerRowEl, columns, sortState, onChange) {
  headerRowEl.innerHTML = "";
  columns.forEach(col => {
    const th = document.createElement("th");
    th.className = "sortable-th";
    const active = sortState.key === col.key;
    th.textContent = col.label + (active ? (sortState.dir === "desc" ? " ▼" : " ▲") : "");
    if (active) th.classList.add("sorted");
    th.addEventListener("click", () => {
      if (sortState.key === col.key) {
        sortState.dir = sortState.dir === "desc" ? "asc" : "desc";
      } else {
        sortState.key = col.key;
        sortState.dir = "desc";
      }
      onChange();
    });
    headerRowEl.appendChild(th);
  });
}

function renderLeaderboardHeader() {
  const headerRow = document.getElementById("leaderboardHeaderRow");
  headerRow.innerHTML = "";
  visibleLeaderboardColumns().forEach(col => {
    const th = document.createElement("th");
    th.className = col.key === "player" ? "sortable-th sticky-col" : "sortable-th";
    if (col.tooltip) th.title = col.tooltip;
    const active = leaderboardSort.key === col.key;
    th.textContent = col.label + (active ? (leaderboardSort.dir === "desc" ? " ▼" : " ▲") : "");
    if (active) th.classList.add("sorted");
    th.addEventListener("click", () => {
      if (leaderboardSort.key === col.key) {
        leaderboardSort.dir = leaderboardSort.dir === "desc" ? "asc" : "desc";
      } else {
        leaderboardSort = { key: col.key, dir: "desc" };
      }
      renderLeaderboard();
    });
    headerRow.appendChild(th);
  });
}

function renderLeaderboard() {
  updateAdvancedColsBtnLabel();
  updateImbalancedGamesBtnLabel();
  updatePastSeasonsBtnLabel();
  updateOutlierGamesBtnLabel();
  renderLeaderboardHighlights();
  renderLeaderboardHeader();
  renderLeagueSeasonStandings();
  renderConsistencyStandings();
  renderAwardsVsStats();
  renderPowerRankingVsPerformance();
  renderQuadrantChart();
  renderVolumeEfficiencyChart();
  renderPlayStyleClusters();
  renderTwoWayRankChart();
  renderLeagueHeatmap();
  renderShotZonePanel();
  renderDefensiveShotZonePanel();
  renderShotTypePanel();
  renderDeepShotCheckPanel();
  renderMoveCheckPanel();
  renderShotTypeContestPanel();
  appendShotTypeExclusionNote(["shotTypePanel", "deepShotCheckPanel", "moveCheckPanel", "shotTypeContestPanel"]);
  renderCalibrationPanel();
  renderLeagueDirectionSplits();
  renderLeagueTsByZoneChart();
  renderWideOpenShootingPanel();
  renderShotMakingAddedPanel();
  renderShotMakingAddedChart();
  renderLeagueTsChart();
  renderMatchupGrid();
  renderPassingChemistrySelects();
  renderPassingChemistryPair();
  renderPassingChemistryGrid();
  renderOppAdjReboundPanel();
  renderReboundBattleRecordPanel();
  renderReboundBattleGridPanel();
  renderTeammateLiftMatrix();
  renderTeammateContextPanel();
  renderAssistSynergy();
  renderOutOfBoundsPanel();
  renderSecondChancePanel();
  renderSecondChanceAllowedPanel();
  renderPointsOffTakeawaysPanel();
  renderTurnoverTypeBreakdownPanel();
  renderTovRecomputedPanel();
  renderSelfInflictedVsForcedChart();
  renderTurnoverTypeMixPanel();
  renderForcedTurnoverCreditPanel();
  renderTurnoverVsShotTypePanel();
  renderTurnoverTypeOverSeasonChart();
  renderSelfCreationFullPanel();
  renderGameWinningBucketsPanel();
  renderDefensiveLoadPanel();
  renderContestEngagementPanel();
  renderShooterQualityDefPanel();
  renderDefenderQualityOffPanel();
  renderWinSharesModelPanel();
  renderCloseGameShootingPanel();
  renderCloseGameDefensePanel();
  renderComebackTracker();
  renderSeasonRecap();
  renderAwardRace();
  renderSeasonTimeline();
  renderRivalries();
  renderRealHeadToHead();
  renderRealRivalryMatrix();
  renderUpsetTracker();
  renderPartyRecap();
  renderTrophyCase();
  renderIronMan();
  renderIndividualGamePerformances();
  renderPlaySearch();
  renderLeagueHighlights();
  renderPlayerComparisonSelects();
  renderPlayerComparison();
  const body = document.getElementById("leaderboardBody");
  body.innerHTML = "";
  // Players with no games yet just clutter the table with a row of dashes.
  const rows = computeLeaderboard().filter(r => r.gp > 0);
  const cols = visibleLeaderboardColumns();
  if (rows.length === 0) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    body.innerHTML = `<tr><td colspan="${cols.length}" class="empty-state">No games with players yet.</td></tr>`;
    return;
  }
  const sortCol = LEADERBOARD_COLUMNS.find(c => c.key === leaderboardSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), leaderboardSort.dir));

  // Highlights whoever's leading each column this season — reuses the same "which direction is
  // better" data Player Comparison already established (COMPARISON_NEUTRAL_KEYS/
  // COMPARISON_LOWER_IS_BETTER_KEYS below), so a column reads as a leaderboard the same way in
  // both places rather than inventing a second opinion on which stats even have a "better."
  // "last5" is excluded too — its own display is a trend arrow, not a plain number, same
  // reasoning Player Comparison uses to skip it.
  const columnBest = {};
  const columnWorst = {};
  cols.forEach(col => {
    if (col.key === "player" || col.key === "last5" || COMPARISON_NEUTRAL_KEYS.has(col.key)) return;
    const values = rows.map(r => col.accessor(r)).filter(v => typeof v === "number" && !Number.isNaN(v));
    if (values.length === 0) return;
    const lowerBetter = COMPARISON_LOWER_IS_BETTER_KEYS.has(col.key);
    const best = lowerBetter ? Math.min(...values) : Math.max(...values);
    const worst = lowerBetter ? Math.max(...values) : Math.min(...values);
    columnBest[col.key] = best;
    // Only mark a worst when it's actually distinct from the best — with every value tied (or
    // just one row), the same cell being both "leader" and "last place" would be confusing
    // rather than informative.
    if (worst !== best) columnWorst[col.key] = worst;
  });

  rows.forEach(r => {
    const tr = document.createElement("tr");
    cols.forEach(col => {
      const td = document.createElement("td");
      if (col.key === "player") {
        // sticky-col's own solid background already wins over sorted-col's tint here (same
        // specificity, declared later), so there's nothing to add when player is the sort key.
        td.className = "sticky-col";
        const nameBtn = document.createElement("button");
        nameBtn.className = "icon-btn player-name-btn";
        nameBtn.style.color = "var(--accent)";
        nameBtn.style.fontWeight = "700";
        // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
        nameBtn.innerHTML = `${renderPlayerAvatar(r.player)}${escapeHtml(r.player.name)}`;
        nameBtn.addEventListener("click", () => openPlayerDetail(r.player.id));
        td.appendChild(nameBtn);
      } else {
        td.className = col.key === leaderboardSort.key ? "num-cell sorted-col" : "num-cell";
        td.textContent = col.display ? col.display(r) : col.accessor(r);
        const value = col.accessor(r);
        if (columnBest[col.key] !== undefined && value === columnBest[col.key]) {
          td.classList.add("leaderboard-leader-cell");
          td.title = "Season leader in this column";
        } else if (columnWorst[col.key] !== undefined && value === columnWorst[col.key]) {
          // Lowest value in the column: left unmarked on purpose, only the leader is called out.
        }
      }
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
  renderLeaderboardSectionTeasers();
}

// A rebound nobody contested counts this much in Fought REB/G; a contested one (or one with no contest tag) counts in full.
const FREE_REBOUND_WEIGHT = 0.5;
const foughtCache = new WeakMap();
function foughtReboundsPer25(r) {
  if (foughtCache.has(r)) return foughtCache.get(r);
  const total = r.totals.oreb + r.totals.dreb;
  let free = 0;
  qualifyingGamesForPlayer(r.player.id).forEach(game => game.scoringEvents.forEach(ev => {
    if (ev.made === false && ev.rebounderId === r.player.id && !ev.turnoverEventId && ev.reboundNoContest) free++;
  }));
  // REB/G is a straight per-game rate, so its scale carries over to the weighted count.
  const scale = total > 0 ? (r.rate.oreb + r.rate.dreb) / total : 0;
  const v = Math.max(0, total - (1 - FREE_REBOUND_WEIGHT) * free) * scale;
  foughtCache.set(r, v);
  return v;
}

// How much data sits behind each percentage, so tables can print the count next to it and fade thin ones (thresholds: sampleSize.ts).
const SAMPLE_OF = {
  fg: r => shotSample(r.shooting.fgm, r.shooting.fga),
  tpt: r => shotSample(r.shooting.tpm, r.shooting.tpa),
  ft: r => shotSample(r.shooting.ftm, r.shooting.fta),
  efg: r => fgaSample(r.shooting.fga),
  ts: r => fgaSample(r.shooting.fga),
  tovpct: r => fgaSample(r.shooting.fga),
  oppfg: r => facedSample(r.defense.timesBeaten, r.defense.timesBeaten + r.defense.stops),
  pct: r => gamesSample(r.gp),
  shotpct: r => gamesSample(r.gp),
  astpct: r => gamesSample(r.gp),
  orebpct: r => gamesSample(r.gp),
  drebpct: r => gamesSample(r.gp),
  trebpct: r => gamesSample(r.gp),
  rebpermiss: r => gamesSample(r.gp),
  stlperplay: r => gamesSample(r.gp),
  astpermate: r => gamesSample(r.gp),
  livetov25: r => gamesSample(r.gp),
  livetovshare: r => gamesSample(r.gp),
};
for (const c of LEADERBOARD_COLUMNS) if (SAMPLE_OF[c.key]) c.sample = SAMPLE_OF[c.key];

const COMPARISON_NEUTRAL_KEYS = new Set(["gp", "shotpct", "astpct", "orebpct", "drebpct", "trebpct", "livetovshare"]);

const COMPARISON_LOWER_IS_BETTER_KEYS = new Set(["l", "tov", "pf", "ptsAllowed", "oppfg", "oppefg", "beaten", "tovpct", "livetov25"]);

function renderPlayerComparisonSelects() {
  const sel1 = document.getElementById("comparePlayer1Select");
  const sel2 = document.getElementById("comparePlayer2Select");
  if (!sel1 || !sel2) return;
  const options = ['<option value="">Select a player…</option>']
    .concat([...state.players].sort((a, b) => a.name.localeCompare(b.name)).map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`))
    .join("");
  const prev1 = sel1.value, prev2 = sel2.value;
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  sel1.innerHTML = options;
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  sel2.innerHTML = options;
  sel1.value = prev1;
  sel2.value = prev2;
}

function renderPlayerComparison() {
  const wrap = document.getElementById("playerComparisonResult");
  if (!wrap) return;
  const id1 = document.getElementById("comparePlayer1Select")?.value;
  const id2 = document.getElementById("comparePlayer2Select")?.value;
  if (!id1 || !id2) {
    wrap.innerHTML = '<p class="empty-state">Pick two players above.</p>';
    return;
  }
  if (id1 === id2) {
    wrap.innerHTML = '<p class="empty-state">Pick two different players.</p>';
    return;
  }
  const board = computeLeaderboard();
  const row1 = board.find(r => r.player.id === id1);
  const row2 = board.find(r => r.player.id === id2);
  if (!row1 || !row2) { wrap.innerHTML = ""; return; }

  const rowsHtml = LEADERBOARD_COLUMNS.filter(c => c.key !== "player" && c.key !== "last5").map(col => {
    const v1 = col.accessor(row1), v2 = col.accessor(row2);
    const d1 = col.display ? col.display(row1) : v1;
    const d2 = col.display ? col.display(row2) : v2;
    let cls1 = "", cls2 = "";
    if (!COMPARISON_NEUTRAL_KEYS.has(col.key) && typeof v1 === "number" && typeof v2 === "number" && v1 !== v2) {
      const lowerBetter = COMPARISON_LOWER_IS_BETTER_KEYS.has(col.key);
      const win1 = lowerBetter ? v1 < v2 : v1 > v2;
      cls1 = win1 ? "compare-better" : "compare-worse";
      cls2 = win1 ? "compare-worse" : "compare-better";
    }
    return `<tr title="${escapeHtml(col.tooltip || "")}"><td class="compare-stat-label">${escapeHtml(col.label)}</td><td class="${cls1}">${d1}</td><td class="${cls2}">${d2}</td></tr>`;
  }).join("");

  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `
    <div class="table-scroll">
      <table class="matchup-table compare-table">
        <thead><tr><th></th><th>${playerLink(row1.player.id, row1.player.name)}</th><th>${playerLink(row2.player.id, row2.player.name)}</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

let currentPlayerId = null;

function renderPlayerDetail() {
  const player = state.players.find(p => p.id === currentPlayerId);
  if (!player) return;

  const row = computeLeaderboard().find(r => r.player.id === currentPlayerId);
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  document.getElementById("playerDetailTitle").innerHTML = `${renderPlayerAvatar(player, "large", playerAvatarRingClass(player.id))}<span>${escapeHtml(player.name)}</span>`;
  renderPlayerRankPill(player.id);
  document.getElementById("playerDetailSummary").textContent = row
    ? `${row.wins}-${row.losses}${row.ties ? `-${row.ties}` : ""} · ${row.rate.pts.toFixed(1)} PTS/G · ${row.offRatingPer25.toFixed(1)} Off Rating/G · ${row.twoWayPer25.toFixed(1)} Two-Way/G`
    : "No games yet";
  const shareBtn = document.getElementById("sharePlayerBtn");
  shareBtn.onclick = () => shareOrCopy({
    title: "Poolean",
    text: row
      ? `${player.name}: ${row.wins}-${row.losses}${row.ties ? `-${row.ties}` : ""}, ${row.twoWayPer25.toFixed(1)} Two-Way/G`
      : player.name,
    url: `${SITE}#player=${encodeURIComponent(player.id)}`
  }, shareBtn);
  const cardBtn = document.getElementById("downloadCardBtn");
  if (cardBtn) cardBtn.onclick = () => downloadTradingCard(player.id);

  // Render order follows the panels' actual top-to-bottom order in index.html — tips first, then
  // past-season context, then season overview, then offense detail (shots, then who defended
  // them), then defense detail (same shape, mirrored), then team context, then media. Keep the
  // two in sync.
  renderPlayerLeagueRank(player.id);
  renderPlayerAwardBadges(player.id);
  renderPlayerPowerRanking(player.id);
  renderPlayerRealSeasons(player.id);
  renderPlayerMilestones(player.id);
  renderPlayerRealRecord(player.id);
  renderPlayerRealPartners(player.id);
  renderPlayerStreaks(player.id);
  renderPlayerAttendanceStreak(player.id);
  renderPlayerTips(player.id);
  renderNotableMatchups(player.id);
  renderSeasonHistoryPanel(player.id);
  renderFlakeStatsPanel(player.id);
  renderTwoWayTrendChart(player.id);
  renderPlayerStatTrend(player.id);
  renderPlayerShotTypes(player.id);
  renderPlayerShotArc(player.id);
  renderPlayerGameLog(player.id);
  renderPlayerShotChart(player.id);
  renderPlayerHeatmap(player.id);
  renderHeadToHead(player.id); // fills both the As-Scorer and As-Defender tables in one pass
  renderPlayerDefensiveHeatmap(player.id);
  renderTeammateSynergy(player.id);
  renderTeammateQualityChart(player.id);
  renderAssistedByPanel(player.id);
  renderOffensiveMatchupDifficultyChart(player.id);
  renderDefensiveMatchupDifficultyChart(player.id);
  renderPlayerDefensiveLoadPanel(player.id);
  renderPlayerReel(player.id);
  renderAreasToWorkOn(player.id);
  renderPlayerContestQualityEngagement(player.id);
  renderPlayerResistanceShotMaking(player.id);
  renderPlayerSelfCreationPanel(player.id);
  renderPlayerPassingPanel(player.id);
  renderPlayerTurnoverMixPanel(player.id);
  renderShootingByDirection(player.id);
  renderPlayerSectionTeasers(player.id);
}

const SHOOTING_BY_DIRECTION_MIN_FGA = 5;

function computeShootingByDirection(playerId) {
  const totals = { left: { fgm: 0, fga: 0, fta: 0, pts: 0 }, right: { fgm: 0, fga: 0, fta: 0, pts: 0 } };
  qualifyingGamesForPlayer(playerId).forEach(game => {
    const dir = playerShotDirection(game, playerId);
    if (!dir) return;
    const sh = shootingStats(game, playerId);
    totals[dir].fgm += sh.fgm;
    totals[dir].fga += sh.fga;
    totals[dir].fta += sh.fta;
    const s = game.stats.find(st => st.playerId === playerId);
    if (s) totals[dir].pts += s.pts;
  });
  const build = t => t.fga < SHOOTING_BY_DIRECTION_MIN_FGA ? null : {
    fga: t.fga, fgPct: pct(t.fgm, t.fga), tsPct: trueShootingPct(t.pts, t.fga, t.fta),
  };
  return { left: build(totals.left), right: build(totals.right) };
}

function renderShootingByDirection(playerId) {
  const wrap = document.getElementById("playerShootingByDirection");
  if (!wrap) return;
  const panel = wrap.closest(".panel");
  const { left, right } = computeShootingByDirection(playerId);
  // Almost no historical game has "Where is Team A shooting?" set, so this panel is an empty
  // state for nearly every player -- hidden until there's real data instead of adding to the
  // wall of empty-state text on the page.
  if (!left && !right) {
    if (panel) panel.style.display = "none";
    return;
  }
  if (panel) panel.style.display = "";
  const row = (label, t) => t
    ? `<tr><td>${label}</td><td>${t.fga}</td><td>${formatPct(t.fgPct)}</td><td>${formatPct(t.tsPct)}</td></tr>`
    : `<tr><td>${label}</td><td colspan="3" class="hint">Not enough attempts yet (${SHOOTING_BY_DIRECTION_MIN_FGA}+ needed)</td></tr>`;
  let diffNote = "";
  if (left && right) {
    const diff = left.fgPct - right.fgPct;
    if (Math.abs(diff) >= 8) {
      const better = diff > 0 ? directionLabel("left") : directionLabel("right");
      diffNote = `<p class="hint" style="margin:8px 0 0">${Math.abs(diff)} points better shooting toward the ${escapeHtml(better.toLowerCase())} so far, worth watching if it holds up as more games get set.</p>`;
    }
  }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <table class="matchup-table">
      <thead><tr><th>Direction</th><th>FGA</th><th>FG%</th><th>TS%</th></tr></thead>
      <tbody>${row(directionLabel("left"), left)}${row(directionLabel("right"), right)}</tbody>
    </table>
    ${diffNote}
  `;
}

function renderPlayerReel(playerId) {
  const body = document.getElementById("playerReelBody");
  const clips = [];
  state.games.forEach(g => {
    g.plays.forEach(play => {
      if (play.playerId === playerId) clips.push({ ...play, gameId: g.id, gameDate: g.date });
    });
  });
  clips.sort((a, b) => (b.gameDate || "").localeCompare(a.gameDate || ""));

  if (clips.length === 0) {
    body.innerHTML = '<tr><td colspan="5" class="empty-state">No clips tagged to this player yet.</td></tr>';
    return;
  }
  body.innerHTML = "";
  clips.forEach(clip => {
    const tr = document.createElement("tr");
    // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
    tr.innerHTML = `
      <td>${escapeHtml(formatDateDisplay(clip.gameDate))}</td>
      <td>${clip.type === "highlight" ? `<span class="badge badge-highlight">${icon("flame")} Highlight</span>` : `<span class="badge badge-lowlight">${icon("lowlight")} Lowlight</span>`}</td>
      <td>${formatTime(clip.start)}–${formatTime(clip.end)}</td>
      <td>${escapeHtml(clip.note || "")}</td>
    `;
    const tdBtn = document.createElement("td");
    const goBtn = document.createElement("button");
    goBtn.type = "button";
    goBtn.className = "secondary-btn";
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    goBtn.innerHTML = `${icon("play")} Jump`;
    goBtn.addEventListener("click", () => playClipInline(body.closest("table").parentElement, clip.gameId, clip.start, clip.end, formatDateDisplay(clip.gameDate) + " · " + formatTime(clip.start) + "-" + formatTime(clip.end) + (clip.note ? " · " + clip.note : "")));
    tdBtn.appendChild(goBtn);
    tr.appendChild(tdBtn);
    body.appendChild(tr);
  });
}

const PLAY_SEARCH_TYPES = [
  { key: "made-2", label: "Made 2PT" },
  { key: "made-3", label: "Made 3PT" },
  { key: "made-ft", label: "Made FT" },
  { key: "missed-2", label: "Missed 2PT" },
  { key: "missed-3", label: "Missed 3PT" },
  { key: "missed-ft", label: "Missed FT" },
  { key: "dunk", label: "Dunks" },
  { key: "assist", label: "Assists" },
  { key: "steal", label: "Steals" },
  { key: "block", label: "Blocks" },
  { key: "turnover", label: "Turnovers" },
  { key: "foul", label: "Fouls" },
  { key: "oreb", label: "Offensive Rebounds" },
  { key: "dreb", label: "Defensive Rebounds" }
];

const PLAY_SEARCH_LABEL_BY_KEY = Object.fromEntries(PLAY_SEARCH_TYPES.map(t => [t.key, t.label]));

function computePlaySearchResults() {
  const rows = [];
  const add = (type, playerId, game, videoTime, otherId, extra) => {
    rows.push({
      type, playerId, gameId: game.id, gameDate: game.date, videoTime: padJumpTime(videoTime),
      otherId: otherId || null, shotType: (extra && extra.shotType) || null, defenderIds: (extra && extra.defenderIds) || []
    });
  };
  state.games.forEach(game => {
    game.scoringEvents.forEach(ev => {
      const made = ev.made !== false;
      const fgExtra = { shotType: ev.shotType || null, defenderIds: ev.defenderIds || [] };
      if (made) {
        add(ev.points === 3 ? "made-3" : ev.points === 1 ? "made-ft" : "made-2", ev.scorerId, game, ev.videoTime, null, fgExtra);
        if (ev.assistId) add("assist", ev.assistId, game, ev.videoTime, ev.scorerId);
      } else {
        add(ev.points === 3 ? "missed-3" : ev.points === 1 ? "missed-ft" : "missed-2", ev.scorerId, game, ev.videoTime, null, fgExtra);
        if (ev.blockerId) add("block", ev.blockerId, game, ev.videoTime, ev.scorerId);
        if (ev.rebounderId) add(sameTeam(game, ev.scorerId, ev.rebounderId) ? "oreb" : "dreb", ev.rebounderId, game, ev.videoTime);
      }
      if (ev.dunk) add("dunk", ev.scorerId, game, ev.videoTime, null, fgExtra);
    });
    game.stealEvents.forEach(ev => add("steal", ev.playerId, game, ev.videoTime, ev.opponentId));
    game.turnoverEvents.forEach(ev => { if (!ev.missEventId) add("turnover", ev.playerId, game, ev.videoTime, ev.opponentId); });
    game.foulEvents.forEach(ev => add("foul", ev.playerId, game, ev.videoTime, ev.opponentId));
  });
  return rows.sort((a, b) => (b.gameDate || "").localeCompare(a.gameDate || ""));
}

const PLAY_SEARCH_DETAIL_VERB = { assist: "assisted", block: "blocked", steal: "off", turnover: "forced by", foul: "on" };

function renderPlaySearch() {
  const playerSel = document.getElementById("playSearchPlayerSelect");
  const typeSel = document.getElementById("playSearchTypeSelect");
  const shotTypeSel = document.getElementById("playSearchShotTypeSelect");
  const defenderSel = document.getElementById("playSearchDefenderSelect");
  const body = document.getElementById("playSearchBody");
  const summary = document.getElementById("playSearchSummary");
  if (!playerSel || !typeSel || !shotTypeSel || !defenderSel || !body) return;
  const prevPlayer = playerSel.value, prevDefender = defenderSel.value;
  const playerOptions = [...state.players].sort((a, b) => a.name.localeCompare(b.name)).map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("");
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  playerSel.innerHTML = '<option value="">Any player</option>' + playerOptions;
  playerSel.value = prevPlayer;
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  defenderSel.innerHTML = '<option value="">Any defender</option>' + playerOptions;
  defenderSel.value = prevDefender;
  if (!typeSel.dataset.wired) {
    typeSel.dataset.wired = "1";
    // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
    typeSel.innerHTML = '<option value="">Any play</option>' + PLAY_SEARCH_TYPES.map(t => `<option value="${t.key}">${escapeHtml(t.label)}</option>`).join("");
    // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
    shotTypeSel.innerHTML = '<option value="">Any shot type</option>' + TAGGABLE_SHOT_TYPES.map(t => `<option value="${t.key}">${escapeHtml(t.label)}</option>`).join("");
    [playerSel, typeSel, shotTypeSel, defenderSel].forEach(sel => sel.addEventListener("change", renderPlaySearch));
  }
  const rows = computePlaySearchResults().filter(r =>
    (!playerSel.value || r.playerId === playerSel.value) &&
    (!typeSel.value || r.type === typeSel.value) &&
    (!shotTypeSel.value || r.shotType === shotTypeSel.value) &&
    (!defenderSel.value || r.defenderIds.includes(defenderSel.value)));
  const gameCount = new Set(rows.map(r => r.gameId)).size;
  summary.textContent = rows.length
    ? `${rows.length} play${rows.length === 1 ? "" : "s"} across ${gameCount} game${gameCount === 1 ? "" : "s"}.`
    : "No plays match yet.";
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.length === 0 ? "" : rows.map(r => {
    const player = state.players.find(p => p.id === r.playerId);
    const other = r.otherId ? state.players.find(p => p.id === r.otherId) : null;
    const bits = [];
    if (other && PLAY_SEARCH_DETAIL_VERB[r.type]) bits.push(`${PLAY_SEARCH_DETAIL_VERB[r.type]} ${escapeHtml(other.name)}`);
    if (r.shotType) bits.push(escapeHtml((TAGGABLE_SHOT_TYPES.find(t => t.key === r.shotType) || {}).label || r.shotType));
    if (r.defenderIds.length) bits.push(`vs. ${r.defenderIds.map(id => escapeHtml(state.players.find(p => p.id === id)?.name || "?")).join("/")}`);
    const detail = bits.join(" · ");
    return `<tr>
      <td class="sticky-col">${player ? playerLink(player.id, player.name) : "?"}</td>
      <td>${escapeHtml(formatDateDisplay(r.gameDate))}</td>
      <td>${escapeHtml(PLAY_SEARCH_LABEL_BY_KEY[r.type])}</td>
      <td>${detail}</td>
      <td><button type="button" class="secondary-btn play-search-jump" data-game-id="${escapeHtml(r.gameId)}" data-video-time="${r.videoTime === null || r.videoTime === undefined ? "" : r.videoTime}">${icon("play")} Jump</button></td>
    </tr>`;
  }).join("");
  body.querySelectorAll(".play-search-jump").forEach(btn => btn.addEventListener("click", () => {
    const t = btn.dataset.videoTime;
    openGameAndSeek(btn.dataset.gameId, t === "" ? null : Number(t));
  }));
}

function computeLeagueHighlights() {
  const clips = [];
  state.games.forEach(g => {
    g.plays.forEach(play => {
      const player = state.players.find(p => p.id === play.playerId);
      if (player) clips.push({ ...play, player, gameId: g.id, gameDate: g.date });
    });
  });
  return clips.sort((a, b) => (b.gameDate || "").localeCompare(a.gameDate || ""));
}

function renderLeagueHighlights() {
  const body = document.getElementById("leagueHighlightsBody");
  if (!body) return;
  updateLeagueExportButton();
  const clips = computeLeagueHighlights();
  body.innerHTML = "";
  if (clips.length === 0) {
    body.innerHTML = '<tr><td colspan="6" class="empty-state">No clips tagged yet. Mark one from the Highlight / Lowlight Reel table in Stat Entry.</td></tr>';
    return;
  }
  clips.forEach(clip => {
    const tr = document.createElement("tr");
    // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
    tr.innerHTML = `
      <td>${escapeHtml(formatDateDisplay(clip.gameDate))}</td>
      <td>${playerLink(clip.player.id, clip.player.name)}</td>
      <td>${clip.type === "highlight" ? `<span class="badge badge-highlight">${icon("flame")} Highlight</span>` : `<span class="badge badge-lowlight">${icon("lowlight")} Lowlight</span>`}</td>
      <td>${formatTime(clip.start)}–${formatTime(clip.end)}</td>
      <td>${escapeHtml(clip.note || "")}</td>
    `;
    const tdBtn = document.createElement("td");
    const goBtn = document.createElement("button");
    goBtn.type = "button";
    goBtn.className = "secondary-btn";
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    goBtn.innerHTML = `${icon("play")} Jump`;
    goBtn.addEventListener("click", () => openGameAndSeek(clip.gameId, clip.start));
    tdBtn.appendChild(goBtn);
    tr.appendChild(tdBtn);
    body.appendChild(tr);
  });
}

let leagueExportState = null;

function leagueClipsByGameChronological() {
  return state.games
    .map(game => ({ game, clips: reelClipsChronological(game) }))
    .filter(({ clips }) => clips.length > 0)
    .sort((a, b) => (a.game.date || "").localeCompare(b.game.date || ""));
}

function updateLeagueExportButton() {
  const btn = document.getElementById("exportLeagueVideoBtn");
  if (!btn) return;
  const totalClips = leagueClipsByGameChronological().reduce((sum, { clips }) => sum + clips.length, 0);
  btn.disabled = !!leagueExportState || totalClips === 0;
}

const leagueExportVideoSrcCache = {};

async function getGameVideoSrcForExport(game) {
  const cacheKey = game.masterVideoId || game.id;
  if (cacheKey in leagueExportVideoSrcCache) return leagueExportVideoSrcCache[cacheKey];
  let src = null;
  const file = await getVideoFile(cacheKey);
  if (file) {
    src = URL.createObjectURL(file);
  } else if (cloudVideoUrl(game)) {
    const link = cloudVideoUrl(game);
    const isYouTube = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))/.test(link);
    const isDirectVideo = /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(link);
    if (!isYouTube && isDirectVideo) src = link;
  }
  leagueExportVideoSrcCache[cacheKey] = src;
  return src;
}

function loadVideoSrc(video, src, timeoutMs = 20000) {
  return new Promise(resolve => {
    let settled = false;
    function cleanup() {
      video.removeEventListener("loadedmetadata", onReady);
      video.removeEventListener("error", onError);
      clearTimeout(timeout);
    }
    function onReady() { if (settled) return; settled = true; cleanup(); resolve("done"); }
    function onError() { if (settled) return; settled = true; cleanup(); resolve("error"); }
    video.addEventListener("loadedmetadata", onReady, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.src = src;
    video.load();
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve("timeout");
    }, timeoutMs);
  });
}

async function runClipExportFromGroups(grouped, downloadFilename) {
  if (leagueExportState) return;
  if (grouped.length === 0) return;
  const mimeType = pickRecorderMimeType();
  const statusEl = document.getElementById("leagueExportStatus");
  if (!mimeType) {
    statusEl.textContent = "This browser doesn't support recording video. Try a recent Chrome or Firefox.";
    return;
  }

  const previewWrap = document.getElementById("leagueExportPreviewWrap");
  const video = document.getElementById("leagueExportVideo");
  previewWrap.hidden = false;
  video.muted = false;

  let resolveCancel;
  const cancelPromise = new Promise(resolve => { resolveCancel = resolve; });
  leagueExportState = { cancelled: false, resolveCancel };
  document.getElementById("exportLeagueVideoBtn").disabled = true;
  document.getElementById("cancelLeagueExportBtn").hidden = false;

  // Resolve every game's video source up front, before any recording starts — this way "which
  // games got skipped" is known before spending any real recording time, and games sharing the
  // same source (a shared session video) only ever get fetched once.
  statusEl.textContent = "Checking video sources…";
  const queue = []; // flat list of {game, clip, src}, video reloads only happen when src changes
  let skippedGames = 0, skippedClips = 0;
  for (const { game, clips } of grouped) {
    if (leagueExportState.cancelled) break;
    let src = null;
    try { src = await getGameVideoSrcForExport(game); } catch (e) { src = null; }
    if (!src) {
      skippedGames++;
      skippedClips += clips.length;
      continue;
    }
    clips.forEach(clip => queue.push({ game, clip, src }));
  }

  const totalClips = queue.length;
  let done = 0;
  let currentSrc = null;
  let stoppedEarly = null;
  const chunks = [];

  // captureStream() has to happen once this element actually has a real frame to capture — call
  // it while `video` still has no src at all (as it does right here, since this element only ever
  // exists for exports and nothing else ever sets its src) and on Chrome the captured stream just
  // stays black for the entire recording, regardless of every later src swap. So the very first
  // clip's source loads BEFORE captureStream()/the MediaRecorder get created, not after — every
  // other src swap later in the loop below is fine, since the stream's already bound to a real,
  // already-playing video by then.
  // Started paused so only actual clip playback — not the seeking/loading between clips or
  // between games — ends up in the recording. pause()/resume() (not stop-and-restart) keeps it
  // one continuous MediaRecorder session — normally. Pulled into its own function since a src
  // swap can force rebuilding this mid-export too (see the try/catch around .resume() below).
  function createLeagueRecorder() {
    const stream = video.captureStream ? video.captureStream() : video.mozCaptureStream();
    const r = new MediaRecorder(stream, { mimeType });
    r.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
    r.start();
    r.pause();
    return r;
  }

  let recorder = null;
  if (totalClips > 0 && !leagueExportState.cancelled) {
    const first = queue[0];
    statusEl.textContent = `Loading video for ${formatDateDisplay(first.game.date)}…`;
    const firstLoadOutcome = await raceCancel(loadVideoSrc(video, first.src), cancelPromise);
    if (firstLoadOutcome === "error" || firstLoadOutcome === "timeout") {
      stoppedEarly = `Couldn't load the video for ${formatDateDisplay(first.game.date)}. Stopped there.`;
    } else if (firstLoadOutcome !== "cancelled") {
      currentSrc = first.src;
      recorder = createLeagueRecorder();
    }
  }
  try {
    for (const { game, clip, src } of queue) {
      if (leagueExportState.cancelled || !recorder) break;

      if (src !== currentSrc) {
        statusEl.textContent = `Loading video for ${formatDateDisplay(game.date)}…`;
        const loadOutcome = await raceCancel(loadVideoSrc(video, src), cancelPromise);
        if (loadOutcome === "cancelled") break;
        if (loadOutcome !== "done") {
          stoppedEarly = `Couldn't load the video for ${formatDateDisplay(game.date)}. Stopped there.`;
          break;
        }
        currentSrc = src;
      }

      done++;
      statusEl.textContent = `Recording clip ${done} of ${totalClips} (${formatDateDisplay(game.date)})…`;

      const seekOutcome = await raceCancel(waitForSeek(video, clip.start), cancelPromise);
      if (seekOutcome === "cancelled") break;
      if (seekOutcome === "timeout") {
        stoppedEarly = `Clip ${done} of ${totalClips} never finished seeking. Stopped there.`;
        break;
      }

      // Real bug found by testing: a video src swap can end the MediaRecorder's captured track
      // out from under it — Chrome auto-stops a MediaRecorder once its source track ends, per
      // spec — and exactly when that transition actually lands isn't reliably predictable ahead
      // of time (checking `recorder.state` right after the swap succeeds was too early; the
      // recorder was still "paused" then and only flipped to "inactive" some time after). Calling
      // `.resume()` on an inactive recorder throws, which used to propagate straight out of this
      // whole function, skipping every bit of cleanup below and leaving `leagueExportState` stuck
      // non-null forever (every future export attempt silently no-ops from then on) — from the
      // outside this looked exactly like a permanent freeze on whichever clip happened to be the
      // first one needing a source swap. Catching the failure right here, at the one place it can
      // actually happen, and rebuilding fresh bound to the now-current video, sidesteps needing to
      // predict the timing at all — the new recorder keeps pushing into the same `chunks` array,
      // so the segments concatenate into one downloadable blob at the end.
      try {
        recorder.resume();
      } catch (e) {
        recorder = createLeagueRecorder();
        recorder.resume();
      }
      const playPromise = video.play().catch(() => {});
      const playOutcome = await Promise.race([
        playPromise.then(() => "played"),
        cancelPromise.then(() => "cancelled"),
        new Promise(resolve => setTimeout(() => resolve("timeout"), 8000))
      ]);
      if (playOutcome !== "played") {
        recorder.pause();
        if (playOutcome === "cancelled") break;
        stoppedEarly = `Clip ${done} of ${totalClips} didn't start playing. Stopped there.`;
        break;
      }

      // Same per-clip-sized timeout as the per-game export above, not a flat constant.
      const remaining = Math.max(0, clip.end - video.currentTime);
      const waitOutcome = await raceCancel(waitUntilTime(video, clip.end, Math.max(15000, remaining * 3000)), cancelPromise);
      video.pause();
      recorder.pause();
      if (waitOutcome === "cancelled") break;
      if (waitOutcome === "timeout") {
        stoppedEarly = `Clip ${done} of ${totalClips} stalled partway through. Stopped there.`;
        break;
      }
    }
  } finally {
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
      await new Promise(resolve => { recorder.onstop = resolve; });
    }
    video.pause();
    video.removeAttribute("src");
    video.load();
    previewWrap.hidden = true;
  }

  const cancelled = leagueExportState.cancelled;
  leagueExportState = null;
  document.getElementById("cancelLeagueExportBtn").hidden = true;
  updateLeagueExportButton();

  const skipNote = skippedClips > 0
    ? ` (${skippedClips} clip${skippedClips === 1 ? "" : "s"} across ${skippedGames} game${skippedGames === 1 ? "" : "s"} skipped: no usable video source.)`
    : "";
  if (cancelled) {
    statusEl.textContent = "Cancelled. Nothing downloaded.";
  } else if (chunks.length === 0) {
    statusEl.textContent = (stoppedEarly || "Recording produced no data. Try again.") + skipNote;
  } else {
    const blob = new Blob(chunks, { type: mimeType });
    download(`${downloadFilename}.${pickRecorderExtension(mimeType)}`, blob, mimeType);
    statusEl.textContent = stoppedEarly
      ? `${stoppedEarly} Downloaded what was recorded before that.${skipNote}`
      : `Done: ${done} clip${done === 1 ? "" : "s"} combined and downloaded.${skipNote}`;
  }
}

function exportLeagueVideo() {
  return runClipExportFromGroups(leagueClipsByGameChronological(), "league-highlights");
}

const PLAYER_GAME_LOG_COLUMNS = [
  { key: "date", label: "Date", accessor: r => r.game.date || "" },
  { key: "result", label: "Result", accessor: r => r.result || "" },
  { key: "day", label: "Game of the Day", accessor: r => r.load ? r.load.before : null },
  { key: "pts", label: "PTS", accessor: r => r.s.pts },
  { key: "fg", label: "FG", accessor: r => r.sh.fga },
  { key: "tpt", label: "3PT", accessor: r => r.sh.tpa },
  { key: "ft", label: "FT", accessor: r => r.sh.fta },
  { key: "efg", label: "eFG%", accessor: r => effectiveFgPct(r.sh.fgm, r.sh.tpm, r.sh.fga) },
  { key: "ts", label: "TS%", accessor: r => trueShootingPct(r.s.pts, r.sh.fga, r.sh.fta) },
  { key: "oreb", label: "OREB", accessor: r => r.s.oreb },
  { key: "dreb", label: "DREB", accessor: r => r.s.dreb },
  { key: "ast", label: "AST", accessor: r => r.s.ast },
  { key: "stl", label: "STL", accessor: r => r.s.stl },
  { key: "blk", label: "BLK", accessor: r => r.s.blk },
  { key: "tov", label: "TOV", accessor: r => r.s.tov },
  { key: "tovdetail", label: "TOV Detail", accessor: r => r.s.tov },
  { key: "atov", label: "A/TO", accessor: r => r.s.liveBallTov === 0 ? (r.s.ast === 0 ? 0 : Infinity) : r.s.ast / r.s.liveBallTov },
  { key: "pf", label: "PF", accessor: r => r.s.pf },
  { key: "ptsAllowed", label: "Pts Allowed", accessor: r => r.def.ptsAllowed, display: r => fmtCount(r.def.ptsAllowed) },
  { key: "oppfg", label: "Opp FG%", accessor: r => r.def.oppFgPct },
  { key: "beaten", label: "Beaten", accessor: r => r.def.timesBeaten, display: r => fmtCount(r.def.timesBeaten) },
  { key: "stops", label: "Stops", accessor: r => r.def.stops - (r.def.beatMisses || 0), display: r => fmtCount(r.def.stops - (r.def.beatMisses || 0)) },
  { key: "offrtg", label: "Off Rating", accessor: r => r.offRtg },
  { key: "twoway", label: "Two-Way", accessor: r => r.twoWay }
];

let playerGameLogSort = { key: "date", dir: "desc" };

function turnoverTypeDetailForGame(game, playerId) {
  const evs = game.turnoverEvents.filter(ev => ev.playerId === playerId);
  if (evs.length === 0) return "—";
  const counts = {};
  let oob = 0, untagged = 0;
  evs.forEach(ev => {
    if (ev.missEventId) { oob++; return; }
    if (!ev.turnoverType) { untagged++; return; }
    counts[ev.turnoverType] = (counts[ev.turnoverType] || 0) + 1;
  });
  const parts = Object.entries(counts).map(([key, n]) => `${n} ${turnoverTypeLabel(key).toLowerCase()}`);
  if (oob > 0) parts.push(`${oob} OOB`);
  if (untagged > 0) parts.push(`${untagged} untagged`);
  return `${evs.length} TOV${parts.length > 0 ? `: ${parts.join(", ")}` : ""}`;
}

function renderPlayerGameLog(playerId) {
  const headerRow = document.getElementById("playerGameLogHeaderRow");
  const body = document.getElementById("playerGameLogBody");
  renderSortableHeader(headerRow, PLAYER_GAME_LOG_COLUMNS, playerGameLogSort, () => renderPlayerGameLog(playerId));
  body.innerHTML = "";
  const games = state.games.filter(g => g.teamA.includes(playerId) || g.teamB.includes(playerId));
  if (games.length === 0) {
    body.innerHTML = '<tr><td colspan="24" class="empty-state">No games recorded for this player yet.</td></tr>';
    return;
  }
  const rows = games.map(game => {
    const s = getOrCreatePlayerStats(game, playerId);
    const sh = shootingStats(game, playerId);
    const def = gameDefenseStats(game, playerId);
    return { game, s, sh, def, result: playerGameResult(game, playerId), load: (loadsFor(state, game) || new Map()).get(playerId) || null, offRtg: offensiveRating(s, sh), twoWay: twoWayScore(s, sh, def) };
  });
  // Best/worst individual game by Two-Way score, same 🔥/👎 language as the Games list's own
  // best/worst-this-game badges — only among games with real shots logged, so an unreviewed
  // 0-everything game can never wrongly "win" either title, and only when there are at least 2
  // reviewed games (with just 1, best and worst would trivially be the same game).
  const reviewed = rows.filter(r => r.game.scoringEvents.length > 0 && !r.game.stoppedEarly);
  let bestGameId = null, worstGameId = null;
  if (reviewed.length >= 2) {
    bestGameId = reviewed.reduce((a, b) => b.twoWay > a.twoWay ? b : a).game.id;
    worstGameId = reviewed.reduce((a, b) => b.twoWay < a.twoWay ? b : a).game.id;
    if (worstGameId === bestGameId) worstGameId = null;
  }
  const sortCol = PLAYER_GAME_LOG_COLUMNS.find(c => c.key === playerGameLogSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), playerGameLogSort.dir));
  rows.forEach(r => {
    const tr = document.createElement("tr");
    const twoWayBadge = r.game.id === bestGameId
      ? ` <span class="badge badge-highlight" title="Best individual game this season by Two-Way score.">${icon("flame")}</span>`
      : r.game.id === worstGameId
        ? ` <span class="badge" title="Lowest Two-Way score of any game this season. Every season has one.">Rough one</span>`
        : "";
    const stoppedEarlyBadge = r.game.stoppedEarly
      ? ` <span class="badge badge-lowlight" title="This game ended early. Not comparable to a complete game: excluded from Best/Worst Games, Power Ranking vs. Performance, Shot Attempt Differential, Pace/PPP, and Win Shares.">${icon("stop")}</span>`
      : "";
    // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
    tr.innerHTML = `
      <td><button type="button" class="icon-btn game-log-date-btn" data-game-id="${escapeHtml(r.game.id)}" style="padding:0;font-weight:600;color:var(--accent)">${escapeHtml(formatDateDisplay(r.game.date))}</button>${stoppedEarlyBadge}</td>
      <td>${r.result || "—"}</td>
      <td>${r.load ? loadText(r.load) : "-"}</td>
      <td>${r.s.pts}</td>
      <td>${formatShootingSplit(r.sh.fgm, r.sh.fga)}</td>
      <td>${formatShootingSplit(r.sh.tpm, r.sh.tpa)}</td>
      <td>${formatShootingSplit(r.sh.ftm, r.sh.fta)}</td>
      <td>${formatPct(effectiveFgPct(r.sh.fgm, r.sh.tpm, r.sh.fga))}</td>
      <td>${formatPct(trueShootingPct(r.s.pts, r.sh.fga, r.sh.fta))}</td>
      <td>${r.s.oreb}</td>
      <td>${r.s.dreb}</td>
      <td>${r.s.ast}</td>
      <td>${r.s.stl}</td>
      <td>${r.s.blk}</td>
      <td>${r.s.tov}</td>
      <td>${escapeHtml(turnoverTypeDetailForGame(r.game, playerId))}</td>
      <td>${formatAstTov(r.s.ast, r.s.liveBallTov)}</td>
      <td>${foulCellHtml(r.s.pf)}</td>
      <td>${fmtCount(r.def.ptsAllowed)}</td>
      <td>${formatPct(r.def.oppFgPct)}</td>
      <td>${fmtCount(r.def.timesBeaten)}</td>
      <td>${fmtCount(r.def.stops - (r.def.beatMisses || 0))}</td>
      <td>${r.offRtg.toFixed(1)}</td>
      <td>${r.twoWay.toFixed(1)}${twoWayBadge}</td>
    `;
    body.appendChild(tr);
  });
  body.querySelectorAll(".game-log-date-btn").forEach(btn => {
    btn.addEventListener("click", () => openGame(btn.dataset.gameId));
  });
}

function accumulateHeadToHeadFg(matchEvent, keysFor) {
  const totals = {}; // key -> { fgm, fga }
  state.games.filter(isQualifyingGame).forEach(g => {
    g.scoringEvents.filter(matchEvent).forEach(ev => {
      keysFor(ev).forEach(key => {
        totals[key] = totals[key] || { fgm: 0, fga: 0 };
        totals[key].fga++;
        if (ev.made !== false) totals[key].fgm++;
      });
    });
  });
  return totals;
}

function headToHeadAsScorer(playerId) {
  const totals = accumulateHeadToHeadFg(
    ev => ev.scorerId === playerId,
    ev => (ev.defenderIds && ev.defenderIds.length > 0) ? ev.defenderIds : ["none"]
  );
  return Object.entries(totals)
    .map(([key, v]) => ({ defenderId: key === "none" ? null : key, ...v }))
    .sort((a, b) => b.fga - a.fga);
}

function headToHeadAsDefender(playerId) {
  const totals = accumulateHeadToHeadFg(
    ev => (ev.defenderIds || []).includes(playerId),
    ev => [ev.scorerId]
  );
  return Object.entries(totals)
    .map(([scorerId, v]) => ({ scorerId, ...v }))
    .sort((a, b) => b.fga - a.fga);
}

const NOTABLE_MATCHUP_MIN_FGA = 5;

const NOTABLE_MATCHUP_MIN_DEVIATION = 15;

function computeNotableMatchups(onlyPlayerId) {
  const cellTotals = {}; // "scorerId|defenderId" -> { fgm, fga }
  state.games.filter(isQualifyingGame).forEach(g => {
    g.scoringEvents.forEach(ev => {
      (ev.defenderIds || []).forEach(defenderId => {
        const key = `${ev.scorerId}|${defenderId}`;
        const cell = cellTotals[key] = cellTotals[key] || { fgm: 0, fga: 0 };
        cell.fga++;
        if (ev.made !== false) cell.fgm++;
      });
    });
  });
  const ownFgById = {};
  computeLeaderboard().filter(r => r.gp > 0).forEach(r => { ownFgById[r.player.id] = pct(r.shooting.fgm, r.shooting.fga); });

  const rows = [];
  Object.entries(cellTotals).forEach(([key, cell]) => {
    if (cell.fga < NOTABLE_MATCHUP_MIN_FGA) return;
    const [scorerId, defenderId] = key.split("|");
    if (onlyPlayerId && scorerId !== onlyPlayerId && defenderId !== onlyPlayerId) return;
    const scorer = state.players.find(p => p.id === scorerId);
    const defender = state.players.find(p => p.id === defenderId);
    const ownFg = ownFgById[scorerId];
    if (!scorer || !defender || ownFg === undefined || ownFg === null) return;
    const fgPct = pct(cell.fgm, cell.fga);
    const deviation = fgPct - ownFg;
    if (Math.abs(deviation) < NOTABLE_MATCHUP_MIN_DEVIATION) return;
    rows.push({ scorer, defender, fgm: cell.fgm, fga: cell.fga, fgPct, ownFgPct: ownFg, deviation });
  });
  rows.sort((a, b) => Math.abs(b.deviation) - Math.abs(a.deviation));
  return rows;
}

function renderNotableMatchups(playerId) {
  const wrap = document.getElementById("playerNotableMatchups");
  if (!wrap) return;
  const rows = computeNotableMatchups(playerId);
  if (rows.length === 0) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    wrap.innerHTML = `<p class="empty-state">No matchup of theirs yet has both ${NOTABLE_MATCHUP_MIN_FGA}+ attempts and a real (${NOTABLE_MATCHUP_MIN_DEVIATION}+ point) swing from the scorer's own overall FG%.</p>`;
    return;
  }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<ul class="notable-matchups-list">${rows.map(r => {
    const suppressed = r.deviation < 0;
    const iconHtml = suppressed ? icon("warning") : icon("check");
    const verb = suppressed ? "is being held to" : "is shooting";
    const compare = suppressed ? "under" : "above";
    const games = gamesForMatchup(r.scorer.id, r.defender.id);
    const watchLinks = watchFilmLinksHtml(games);
    return `<li>
      <span class="player-tip-icon">${iconHtml}</span>
      <span><button type="button" class="icon-btn notable-matchup-player-btn" data-player-id="${escapeHtml(r.scorer.id)}" style="padding:0;font-weight:700;color:var(--accent)">${escapeHtml(r.scorer.name)}</button> ${verb} ${formatPct(r.fgPct)} against
      <button type="button" class="icon-btn notable-matchup-player-btn" data-player-id="${escapeHtml(r.defender.id)}" style="padding:0;font-weight:700;color:var(--accent)">${escapeHtml(r.defender.name)}</button>
      (${r.fgm}/${r.fga}), ${Math.abs(r.deviation).toFixed(0)} points ${compare} ${forPlayer(r.scorer.id, "their")} own ${formatPct(r.ownFgPct)} overall.${watchLinks}</span>
    </li>`;
  }).join("")}</ul>`;
  wrap.querySelectorAll(".notable-matchup-player-btn").forEach(btn => {
    btn.addEventListener("click", () => openPlayerDetail(btn.dataset.playerId));
  });
  wireWatchFilmButtons(wrap);
}

const H2H_SCORER_COLUMNS = [
  { key: "defender", label: "Defender", accessor: r => r.defender ? r.defender.name : "No defender" },
  { key: "fg", label: "FG", accessor: r => r.fga },
  { key: "fgpct", label: "FG%", accessor: r => pct(r.fgm, r.fga) }
];

let h2hScorerSort = { key: "fg", dir: "desc" };

const H2H_DEFENDER_COLUMNS = [
  { key: "scorer", label: "Scorer", accessor: r => r.scorer ? r.scorer.name : "?" },
  { key: "fg", label: "FG Allowed", accessor: r => r.fga },
  { key: "fgpct", label: "FG% Allowed", accessor: r => pct(r.fgm, r.fga) }
];

let h2hDefenderSort = { key: "fg", dir: "desc" };

function renderHeadToHead(playerId) {
  const scorerHeaderRow = document.getElementById("h2hScorerHeaderRow");
  const scorerBody = document.getElementById("h2hScorerBody");
  // Each table sits in its own tab now, so only one of the two is on the page at a time.
  if (scorerBody) {
  renderSortableHeader(scorerHeaderRow, H2H_SCORER_COLUMNS, h2hScorerSort, () => renderHeadToHead(playerId));
  const scorerRows = headToHeadAsScorer(playerId).map(r => ({ ...r, defender: r.defenderId ? state.players.find(p => p.id === r.defenderId) : null }));
  const scorerSortCol = H2H_SCORER_COLUMNS.find(c => c.key === h2hScorerSort.key);
  scorerRows.sort((a, b) => compareForSort(scorerSortCol.accessor(a), scorerSortCol.accessor(b), h2hScorerSort.dir));
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  scorerBody.innerHTML = scorerRows.length === 0
    ? '<tr><td colspan="3" class="empty-state">No tagged shots yet.</td></tr>'
    : scorerRows.map(r => `<tr><td>${r.defender ? playerLink(r.defender.id, r.defender.name) : "No defender"}</td><td>${formatShootingSplit(r.fgm, r.fga)}</td><td>${formatPct(pct(r.fgm, r.fga))}</td></tr>`).join("");

  }
  const defenderHeaderRow = document.getElementById("h2hDefenderHeaderRow");
  const defenderBody = document.getElementById("h2hDefenderBody");
  if (defenderBody) {
  renderSortableHeader(defenderHeaderRow, H2H_DEFENDER_COLUMNS, h2hDefenderSort, () => renderHeadToHead(playerId));
  const defenderRows = headToHeadAsDefender(playerId).map(r => ({ ...r, scorer: state.players.find(p => p.id === r.scorerId) }));
  const defenderSortCol = H2H_DEFENDER_COLUMNS.find(c => c.key === h2hDefenderSort.key);
  defenderRows.sort((a, b) => compareForSort(defenderSortCol.accessor(a), defenderSortCol.accessor(b), h2hDefenderSort.dir));
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  defenderBody.innerHTML = defenderRows.length === 0
    ? '<tr><td colspan="3" class="empty-state">No tagged shots yet.</td></tr>'
    : defenderRows.map(r => `<tr><td>${r.scorer ? playerLink(r.scorer.id, r.scorer.name) : "?"}</td><td>${formatShootingSplit(r.fgm, r.fga)}</td><td>${formatPct(pct(r.fgm, r.fga))}</td></tr>`).join("");
  }
}

function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function readBackupMeta() {
  try { return JSON.parse(localStorage.getItem(BACKUP_META_KEY) || "{}"); } catch (e) { return {}; }
}

function writeBackupMeta(patch) {
  try { localStorage.setItem(BACKUP_META_KEY, JSON.stringify({ ...readBackupMeta(), ...patch })); } catch (e) { /* storage full or blocked */ }
}

function noteEditForBackup() {
  const meta = readBackupMeta();
  writeBackupMeta({ editsSinceBackup: (meta.editsSinceBackup || 0) + 1 });
}

function downloadBackup(filename) {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  download(filename || `pool-league-backup-${stamp}.json`, JSON.stringify(state, null, 2), "application/json");
  writeBackupMeta({ lastBackupAt: Date.now(), editsSinceBackup: 0 });
  renderBackupReminder();
}

function renderBackupReminder() {
  const el = document.getElementById("backupReminder");
  if (!el) return;
  const meta = readBackupMeta();
  const days = meta.lastBackupAt ? Math.floor((Date.now() - meta.lastBackupAt) / 86400000) : null;
  let text = "";
  if (state.games.length > 0 && days === null) {
    text = "Your games are saved only in this browser. Save a backup file so they're safe if it gets cleared.";
  } else if (days !== null && days >= BACKUP_NUDGE_DAYS && (meta.editsSinceBackup || 0) > 0) {
    text = `Last backup was ${days} days ago, and there have been changes since.`;
  }
  el.hidden = !text;
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  el.innerHTML = text ? `${icon("save")} ${text} <button type="button" class="secondary-btn" id="backupNowBtn">Save Backup</button>` : "";
  document.getElementById("backupNowBtn")?.addEventListener("click", () => downloadBackup());
}

let labelFrameNames = [];

let labelResults = {};

let labelFrameIndex = 0;

let labelShotKey = "";

let labelNaturalSize = null;

let labelShotStartIndex = null;

let labelShotEndIndex = null;

function labelEntryFor(filename) {
  return Object.prototype.hasOwnProperty.call(labelResults, filename) ? labelResults[filename] : undefined;
}

function labelStepSize() {
  return Math.max(1, parseInt(document.getElementById("labelStepSize").value, 10) || 1);
}

const LABEL_INTERP_MAX_GAP = 8;

function interpolateLabelFrames(rangeStart, rangeEnd) {
  const filled = {};
  const anchors = [];
  for (let i = rangeStart; i <= rangeEnd; i++) {
    const entry = labelResults[labelFrameNames[i]];
    if (entry && typeof entry === "object") anchors.push({ i, x: entry.x, y: entry.y });
  }
  for (let a = 0; a < anchors.length - 1; a++) {
    const p0 = anchors[a], p1 = anchors[a + 1];
    const gap = p1.i - p0.i;
    if (gap <= 1 || gap > LABEL_INTERP_MAX_GAP) continue;
    for (let i = p0.i + 1; i < p1.i; i++) {
      const name = labelFrameNames[i];
      const existing = labelResults[name];
      if (existing && typeof existing === "object") continue; // a real click already covers it
      const frac = (i - p0.i) / gap;
      filled[name] = {
        x: Math.round((p0.x + (p1.x - p0.x) * frac) * 10) / 10,
        y: Math.round((p0.y + (p1.y - p0.y) * frac) * 10) / 10,
      };
    }
  }
  return filled;
}

function labelFrameUrl(filename) {
  return `shot-arc/frames/${labelShotKey}/${filename}`;
}

function renderLabelFrame() {
  const wrap = document.getElementById("labelFrameWrap");
  const progressEl = document.getElementById("labelProgress");
  if (labelFrameNames.length === 0) {
    wrap.innerHTML = "";
    progressEl.textContent = "";
    return;
  }
  const name = labelFrameNames[labelFrameIndex];
  const entry = labelEntryFor(name);
  const labeledCount = labelFrameNames.filter(n => labelEntryFor(n) !== undefined).length;
  const rangeText = labelShotStartIndex === null && labelShotEndIndex === null
    ? "Shot range: whole clip (not trimmed)."
    : `Shot range: frame ${(labelShotStartIndex ?? 0) + 1} to ${(labelShotEndIndex ?? labelFrameNames.length - 1) + 1}.`;
  progressEl.textContent = `Frame ${labelFrameIndex + 1} of ${labelFrameNames.length} (${name}): ${labeledCount} of ${labelFrameNames.length} labeled so far. ${rangeText} Click the ball's center, or use "No ball visible."`;

  wrap.innerHTML = `<img id="labelFrameImg" src="${escapeHtml(labelFrameUrl(name))}" style="display:block;max-width:100%;cursor:crosshair" draggable="false">`;
  const img = document.getElementById("labelFrameImg");
  img.addEventListener("load", () => {
    if (!labelNaturalSize) labelNaturalSize = { w: img.naturalWidth, h: img.naturalHeight };
    if (entry && typeof entry === "object") {
      const marker = document.createElement("div");
      const rect = img.getBoundingClientRect();
      const scaleX = rect.width / img.naturalWidth;
      const scaleY = rect.height / img.naturalHeight;
      marker.style.cssText = `position:absolute;left:${entry.x * scaleX - 5}px;top:${entry.y * scaleY - 5}px;width:10px;height:10px;border-radius:50%;background:#ff3b30;border:2px solid #fff;pointer-events:none`;
      wrap.appendChild(marker);
    }
  }, { once: true });
  img.addEventListener("click", e => {
    const rect = img.getBoundingClientRect();
    const scaleX = img.naturalWidth / rect.width;
    const scaleY = img.naturalHeight / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    labelResults[name] = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    advanceLabelFrame(labelStepSize());
  });

  document.getElementById("labelPrevFrameBtn").disabled = labelFrameIndex === 0;
  document.getElementById("labelNextFrameBtn").disabled = labelFrameIndex === labelFrameNames.length - 1;
}

function advanceLabelFrame(delta) {
  const next = labelFrameIndex + delta;
  if (next < 0 || next >= labelFrameNames.length) return;
  labelFrameIndex = next;
  renderLabelFrame();
}

function csvEscape(val) {
  const s = String(val ?? "");
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function videoTimeCsv(videoTime) {
  return videoTime === null || videoTime === undefined ? ["", ""] : [videoTime.toFixed(1), formatTime(videoTime)];
}

function renderExportGameSelect() {
  const sel = document.getElementById("exportGameSelect");
  sel.innerHTML = [...state.games].sort((x, y) => (x.date || "").localeCompare(y.date || ""))
    .map(g => `<option value="${escapeHtml(g.id)}">${escapeHtml(formatDateDisplay(g.date))} (${g.teamA.length + g.teamB.length} players)</option>`).join("");
}

async function loadBackfillVideo(game, videoWrap) {
  let url = null;
  if (game.masterVideoId) {
    url = masterVideoBlobUrls[game.masterVideoId];
    if (!url) {
      const file = await getVideoFile(game.masterVideoId);
      if (file) { url = URL.createObjectURL(file); masterVideoBlobUrls[game.masterVideoId] = url; }
    }
  } else {
    url = localVideoBlobUrls[game.id];
    if (!url) {
      const file = await getVideoFile(game.id);
      if (file) { url = URL.createObjectURL(file); localVideoBlobUrls[game.id] = url; }
    }
  }
  if (!url && cloudVideoUrl(game) && /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(cloudVideoUrl(game))) url = cloudVideoUrl(game);
  if (!videoWrap.isConnected) return; // panel moved on before this resolved — nothing to update
  if (url) {
    videoWrap.innerHTML = `<video controls class="backfill-video"></video>`;
    videoWrap.querySelector("video").src = url;
  } else {
    videoWrap.innerHTML = '<p class="hint" style="margin:0">No video available for this game. Mark from memory, or open it directly in Stat Entry.</p>';
  }
}

let backfillUndoTimer = null;

function showBackfillUndoToast(playerName, game, eventId, previousLocation) {
  const toast = document.getElementById("backfillUndoToast");
  if (!toast) return;
  clearTimeout(backfillUndoTimer);
  toast.innerHTML = `<span class="hint" style="margin:0">Location set for ${escapeHtml(playerName)}'s shot.</span> <button type="button" class="icon-btn" data-undo-location="1">Undo</button>`;
  toast.querySelector("[data-undo-location]").addEventListener("click", () => {
    const ev = game.scoringEvents.find(e => e.id === eventId);
    if (ev) ev.shotLocation = previousLocation;
    saveState();
    clearTimeout(backfillUndoTimer);
    renderBackfillShotLocations();
  });
  backfillUndoTimer = setTimeout(() => { toast.innerHTML = ""; }, 8000);
}

function setShotChartDot(svgEl, location) {
  const existing = svgEl.querySelector(".shot-chart-dot");
  if (existing) existing.remove();
  if (!location) return;
  const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  dot.setAttribute("cx", shotChartVbX(location.x));
  dot.setAttribute("cy", shotChartVbY(location.y));
  dot.setAttribute("r", "4");
  dot.setAttribute("class", "shot-chart-dot");
  svgEl.appendChild(dot);
}

let backfillShowMarked = false;

function computeUnresolvedDunkCandidates() {
  const rows = [];
  state.games.forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 || ev.dunk !== undefined || !ev.shotLocation) return;
      const band = shotBand(ev.shotLocation, ev.points);
      if (band !== "close" && band !== "mid") return;
      rows.push({ game, ev });
    });
  });
  return rows.sort((a, b) => (a.game.date || "").localeCompare(b.game.date || ""));
}

function renderDunkReview() {
  const wrap = document.getElementById("dunkReview");
  if (!wrap) return;
  const rows = computeUnresolvedDunkCandidates();
  if (rows.length === 0) {
    wrap.innerHTML = '<p class="empty-state">Every close/midrange field goal has been reviewed for dunks.</p>';
    return;
  }
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `<p class="hint dunk-review-summary" style="margin-top:0">${rows.length} close/midrange field goal${rows.length === 1 ? "" : "s"} still unreviewed.</p>
  <ul class="player-tips-list">${rows.map(({ game, ev }) => {
    const scorer = state.players.find(p => p.id === ev.scorerId);
    const hasTime = ev.videoTime !== null && ev.videoTime !== undefined;
    const watchLinks = watchFilmLinksHtml(hasTime ? [{ id: game.id, date: game.date, videoTime: ev.videoTime }] : []);
    return `<li data-event-id="${escapeHtml(ev.id)}">
      <span>${scorer ? playerLink(scorer.id, scorer.name) : "?"}: ${ev.made !== false ? "Make" : "Miss"} (${ev.points}pt, ${escapeHtml(formatDateDisplay(game.date))})${watchLinks}</span>
      <div class="button-row" style="margin-top:4px">
        <button type="button" class="secondary-btn" data-mark-dunk="${escapeHtml(ev.id)}">${icon("basketball")} Dunk</button>
        <button type="button" class="secondary-btn" data-mark-notdunk="${escapeHtml(ev.id)}">Not a dunk</button>
      </div>
    </li>`;
  }).join("")}</ul>`;
  wireWatchFilmButtons(wrap);

  const summaryEl = wrap.querySelector(".dunk-review-summary");
  const listEl = wrap.querySelector("ul");
  const resolveRow = (eventId, value) => {
    const ev = state.games.flatMap(g => g.scoringEvents).find(e => e.id === eventId);
    if (!ev) return;
    ev.dunk = value;
    saveState();
    listEl.querySelector(`li[data-event-id="${eventId}"]`)?.remove();
    const left = listEl.querySelectorAll("li").length;
    if (left === 0) {
      listEl.remove();
      summaryEl.textContent = "";
      if (!wrap.querySelector(".dunk-review-done-msg")) {
        const doneMsg = document.createElement("p");
        doneMsg.className = "empty-state dunk-review-done-msg";
        doneMsg.textContent = "Every close/midrange field goal has been reviewed for dunks.";
        wrap.appendChild(doneMsg);
      }
    } else {
      summaryEl.textContent = `${left} close/midrange field goal${left === 1 ? "" : "s"} still unreviewed.`;
    }
  };
  wrap.querySelectorAll("[data-mark-dunk]").forEach(btn => {
    btn.addEventListener("click", () => resolveRow(btn.dataset.markDunk, true));
  });
  wrap.querySelectorAll("[data-mark-notdunk]").forEach(btn => {
    btn.addEventListener("click", () => resolveRow(btn.dataset.markNotdunk, false));
  });
}

const SHOT_TYPES = [
  { key: "catchAndShoot", label: "Catch-and-shoot", cssClass: "shot-seg-type-cs", about: "Received the ball and shot without a dribble move or drive first." },
  { key: "deepHeave", label: "Deep heave", cssClass: "shot-seg-type-heave", about: "A long attempt taken right off a checked-in ball or a rebound, before the defense sets up." },
  { key: "drive", label: "Drive", cssClass: "shot-seg-type-drive", about: "Put the ball on the floor and attacked toward the basket before shooting, whether or not it ended at the rim." },
  { key: "move", label: "Move", cssClass: "shot-seg-type-move", about: "A shot after a specific move without a full drive: a spin, a hesitation, a pump fake, and so on." },
  // Not tagged by hand: any shot marked as a dunk lands here automatically (see effShotType).
  { key: "dunk", label: "Dunk", cssClass: "shot-seg-type-dunk", about: "Any shot marked as a dunk. Set automatically, not tagged.", auto: true }
];

const TAGGABLE_SHOT_TYPES = SHOT_TYPES.filter(t => !t.auto);

function effShotType(ev) {
  return ev.dunk === true ? "dunk" : (ev.shotType || null);
}

const SHOT_TYPE_MIN_ATTEMPTS = 5;

const SHOT_TYPE_DEEP_CHECK_MIN = 10;

function shotTypeLabel(key) {
  const t = SHOT_TYPES.find(s => s.key === key);
  return t ? t.label : "";
}

function shotTypeButtonsHtml(current, attr) {
  return TAGGABLE_SHOT_TYPES.map(t => `<button type="button" class="secondary-btn${current === t.key ? " selected" : ""}" data-${attr}="${t.key}" title="${escapeHtml(t.about)}">${escapeHtml(t.label)}</button>`).join("");
}

const TURNOVER_TYPES = [
  { key: "badPass", label: "Bad Pass", about: "Pass is inaccurate, intercepted, thrown away, or a teammate can't reasonably handle it. Tells us about passing/playmaking." },
  { key: "lostHandle", label: "Lost Handle", about: "Dribble off the foot, lose control, or mishandle the ball without a defender directly causing it. Tells us about ball handling." },
  { key: "stripped", label: "Stripped", about: "A defender knocks the ball away while dribbling or attacking. Tells us about ball security under pressure." },
  { key: "driveError", label: "Drive/Finish Error", about: "Travel, offensive foul, losing the ball while gathering, or stepping out while attacking. Tells us about scoring creation." },
  { key: "decisionError", label: "Possession/Decision Error", about: "Holding the ball too long, getting trapped with no outlet, or another clear bad decision that doesn't fit the categories above. Tells us about decision-making." },
  { key: "other", label: "Other", about: "Anything genuinely outside the categories above." }
];

function turnoverTypeLabel(key) {
  const t = TURNOVER_TYPES.find(x => x.key === key);
  return t ? t.label : "No type yet";
}

function turnoverTypeButtonsHtml(current, attr) {
  return TURNOVER_TYPES.map(t => `<button type="button" class="secondary-btn${current === t.key ? " selected" : ""}" data-${attr}="${t.key}" title="${escapeHtml(t.about)}">${escapeHtml(t.label)}</button>`).join("");
}

const TURNOVER_TYPE_MIN_TAGGED = 5;

const SELF_INFLICTED_TURNOVER_TYPES = new Set(["badPass", "lostHandle", "decisionError", "driveError"]);

const FORCED_TURNOVER_TYPES = new Set(["stripped"]);

function computeTurnoverTypeBreakdown(playerId) {
  const counts = Object.fromEntries(TURNOVER_TYPES.map(t => [t.key, 0]));
  let tagged = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.turnoverEvents.forEach(ev => {
      if (ev.playerId !== playerId) return;
      if (ev.missEventId) return;
      if (!ev.turnoverType || counts[ev.turnoverType] === undefined) return;
      counts[ev.turnoverType]++;
      tagged++;
    });
  });
  let selfInflicted = 0, forced = 0;
  Object.entries(counts).forEach(([key, n]) => {
    if (SELF_INFLICTED_TURNOVER_TYPES.has(key)) selfInflicted += n;
    else if (FORCED_TURNOVER_TYPES.has(key)) forced += n;
  });
  return {
    counts, tagged, selfInflicted, forced,
    selfInflictedPct: tagged >= TURNOVER_TYPE_MIN_TAGGED ? pct(selfInflicted, tagged) : null,
    forcedPct: tagged >= TURNOVER_TYPE_MIN_TAGGED ? pct(forced, tagged) : null,
  };
}

const TURNOVER_TYPE_CSS_CLASS = { badPass: "tov-seg-badpass", lostHandle: "tov-seg-losthandle", decisionError: "tov-seg-decisionerror", stripped: "tov-seg-stripped" };

function computeTurnoverTypeTaggedSummary() {
  let total = 0, tagged = 0;
  state.games.filter(isQualifyingGame).forEach(game => {
    game.turnoverEvents.forEach(ev => {
      if (ev.missEventId) return;
      total++;
      if (ev.turnoverType) tagged++;
    });
  });
  return { total, tagged, pct: pct(tagged, total) };
}

function turnoverTypeTaggedSummaryText() {
  const s = computeTurnoverTypeTaggedSummary();
  return s.total === 0 ? "No live-ball turnovers logged yet." : `${s.tagged} of ${s.total} turnovers tagged (${formatPct(s.pct)}).`;
}

const TURNOVER_TYPE_BREAKDOWN_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "badpass", label: "Bad Pass", accessor: r => r.breakdown.counts.badPass },
  { key: "losthandle", label: "Lost Handle", accessor: r => r.breakdown.counts.lostHandle },
  { key: "stripped", label: "Stripped", accessor: r => r.breakdown.counts.stripped },
  { key: "decisionerror", label: "Decision Error", accessor: r => r.breakdown.counts.decisionError },
  { key: "tagged", label: "Total Tagged", accessor: r => r.breakdown.tagged },
  { key: "selfinflicted", label: "Self-Inflicted %", accessor: r => r.breakdown.selfInflictedPct, display: r => r.breakdown.selfInflictedPct === null ? "—" : formatPct(r.breakdown.selfInflictedPct) },
  { key: "mix", label: "Mix", accessor: r => r.breakdown.tagged },
];

let turnoverTypeBreakdownSort = { key: "selfinflicted", dir: "desc" };

function computeTurnoverTypeBreakdownRows() {
  return state.players.map(player => {
    const breakdown = computeTurnoverTypeBreakdown(player.id);
    if (breakdown.tagged < TURNOVER_TYPE_MIN_TAGGED) return null;
    return { player, breakdown };
  }).filter(Boolean);
}

function renderTurnoverTypeBreakdownPanel() {
  const headerRow = document.getElementById("turnoverTypeBreakdownHeaderRow");
  const body = document.getElementById("turnoverTypeBreakdownBody");
  const legendWrap = document.getElementById("turnoverTypeLegend");
  const summaryEl = document.getElementById("turnoverTypeBreakdownSummary");
  if (!body) return;
  if (summaryEl) summaryEl.textContent = turnoverTypeTaggedSummaryText();
  if (legendWrap) {
    // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
    legendWrap.innerHTML = TURNOVER_TYPES.filter(t => t.key !== "other").map(t =>
      `<span class="legend-item"><span class="legend-swatch ${TURNOVER_TYPE_CSS_CLASS[t.key] || ""}"></span>${escapeHtml(t.label)}</span>`
    ).join("");
  }
  renderSortableHeader(headerRow, TURNOVER_TYPE_BREAKDOWN_COLUMNS, turnoverTypeBreakdownSort, renderTurnoverTypeBreakdownPanel);
  const rows = computeTurnoverTypeBreakdownRows();
  if (rows.length === 0) {
    body.innerHTML = `<tr><td colspan="8" class="empty-state">No live-ball turnovers with a type tagged yet (Export, Review Turnover Types).</td></tr>`;
    return;
  }
  const sortCol = TURNOVER_TYPE_BREAKDOWN_COLUMNS.find(c => c.key === turnoverTypeBreakdownSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), turnoverTypeBreakdownSort.dir));
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  body.innerHTML = rows.map(r => {
    const b = r.breakdown;
    const mix = TURNOVER_TYPES.map(t => {
      const n = b.counts[t.key];
      return n === 0 ? "" : `<div class="shot-seg ${TURNOVER_TYPE_CSS_CLASS[t.key] || ""}" style="width:${(n / b.tagged) * 100}%" title="${escapeHtml(r.player.name)}: ${n} ${escapeHtml(t.label)}"></div>`;
    }).join("");
    return `<tr>
      <td>${playerLink(r.player.id, r.player.name)}</td>
      <td>${b.counts.badPass}</td>
      <td>${b.counts.lostHandle}</td>
      <td>${b.counts.stripped}</td>
      <td>${b.counts.decisionError}</td>
      <td>${b.tagged}</td>
      <td>${b.selfInflictedPct === null ? "—" : formatPct(b.selfInflictedPct)}</td>
      <td><div class="shot-selection-bar">${mix}</div></td>
    </tr>`;
  }).join("");
}

const TOV_RECOMPUTED_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "oldtov", label: "Total TOV (old)", accessor: r => r.tovSplit.total },
  { key: "liveball", label: "Live-Ball TOV", accessor: r => r.tovSplit.liveBall },
  { key: "shotbased", label: "Shot-Based TOV", accessor: r => r.tovSplit.shotBased },
  { key: "oldpct", label: "TOV% (old)", accessor: r => r.oldTovPct, display: r => r.oldTovPct === null ? "—" : formatPct(r.oldTovPct) },
  { key: "newpct", label: "TOV% (new)", accessor: r => r.tovPct, display: r => r.tovPct === null ? "—" : formatPct(r.tovPct) },
];

let tovRecomputedSort = { key: "newpct", dir: "desc" };

function computeTovRecomputedRows() {
  return computeLeaderboard()
    .map(r => ({
      player: r.player, totals: r.totals, tovSplit: r.tovSplit, tovPct: r.tovPct,
      oldTovPct: turnoverPct(r.tovSplit.total, r.shooting.fga, r.shooting.fta),
    }))
    .filter(r => r.tovSplit.total > 0);
}

function renderTovRecomputedPanel() {
  const headerRow = document.getElementById("tovRecomputedHeaderRow");
  const body = document.getElementById("tovRecomputedBody");
  if (!body) return;
  renderSortableHeader(headerRow, TOV_RECOMPUTED_COLUMNS, tovRecomputedSort, renderTovRecomputedPanel);
  const rows = computeTovRecomputedRows();
  if (rows.length === 0) {
    body.innerHTML = `<tr><td colspan="6" class="empty-state">No turnovers logged yet.</td></tr>`;
    return;
  }
  const sortCol = TOV_RECOMPUTED_COLUMNS.find(c => c.key === tovRecomputedSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), tovRecomputedSort.dir));
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  body.innerHTML = rows.map(r => `<tr>
      <td>${playerLink(r.player.id, r.player.name)}</td>
      <td>${r.tovSplit.total}</td>
      <td>${r.tovSplit.liveBall}</td>
      <td>${r.tovSplit.shotBased}</td>
      <td>${r.oldTovPct === null ? "—" : formatPct(r.oldTovPct)}</td>
      <td>${r.tovPct === null ? "—" : formatPct(r.tovPct)}</td>
    </tr>`).join("");
}

function renderSelfInflictedVsForcedChart() {
  const wrap = document.getElementById("selfInflictedVsForcedChart");
  const summaryEl = document.getElementById("selfInflictedVsForcedSummary");
  if (!wrap) return;
  if (summaryEl) summaryEl.textContent = turnoverTypeTaggedSummaryText();
  const rows = computeTurnoverTypeBreakdownRows().sort((a, b) => b.breakdown.tagged - a.breakdown.tagged);
  if (rows.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No live-ball turnovers with a type tagged yet.</p>';
    return;
  }
  const maxTagged = Math.max(...rows.map(r => r.breakdown.tagged));
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<div class="tov-hbar-chart">${rows.map(r => {
    const b = r.breakdown;
    const barWidthPct = (b.tagged / maxTagged) * 100;
    const selfShare = b.tagged > 0 ? (b.selfInflicted / b.tagged) * 100 : 0;
    const forcedShare = b.tagged > 0 ? (b.forced / b.tagged) * 100 : 0;
    return `<div class="tov-hbar-row">
      <div class="tov-hbar-label">${playerLink(r.player.id, r.player.name)}</div>
      <div class="tov-hbar-track" style="width:${barWidthPct}%">
        <div class="tov-hbar-seg tov-hbar-self" style="width:${selfShare}%" title="${escapeHtml(r.player.name)}: ${b.selfInflicted} self-inflicted"></div>
        <div class="tov-hbar-seg tov-hbar-forced" style="width:${forcedShare}%" title="${escapeHtml(r.player.name)}: ${b.forced} forced (stripped)"></div>
      </div>
      <div class="tov-hbar-total">${b.tagged}</div>
    </div>`;
  }).join("")}</div>
  <div class="shot-selection-legend" style="margin-top:10px">
    <span class="legend-item"><span class="legend-swatch tov-hbar-self"></span>Self-Inflicted</span>
    <span class="legend-item"><span class="legend-swatch tov-hbar-forced"></span>Forced (Stripped)</span>
  </div>`;
}

const TURNOVER_TYPE_MIX_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "badpass", label: "Bad Pass %", accessor: r => pct(r.breakdown.counts.badPass, r.breakdown.tagged) },
  { key: "losthandle", label: "Lost Handle %", accessor: r => pct(r.breakdown.counts.lostHandle, r.breakdown.tagged) },
  { key: "stripped", label: "Stripped %", accessor: r => pct(r.breakdown.counts.stripped, r.breakdown.tagged) },
  { key: "decisionerror", label: "Decision Error %", accessor: r => pct(r.breakdown.counts.decisionError, r.breakdown.tagged) },
];

let turnoverTypeMixSort = { key: "player", dir: "asc" };

function renderTurnoverTypeMixPanel() {
  const headerRow = document.getElementById("turnoverTypeMixHeaderRow");
  const body = document.getElementById("turnoverTypeMixBody");
  const summaryEl = document.getElementById("turnoverTypeMixSummary");
  if (!body) return;
  if (summaryEl) summaryEl.textContent = turnoverTypeTaggedSummaryText();
  renderSortableHeader(headerRow, TURNOVER_TYPE_MIX_COLUMNS, turnoverTypeMixSort, renderTurnoverTypeMixPanel);
  const rows = computeTurnoverTypeBreakdownRows();
  if (rows.length === 0) {
    body.innerHTML = `<tr><td colspan="5" class="empty-state">No live-ball turnovers with a type tagged yet.</td></tr>`;
    return;
  }
  const sortCol = TURNOVER_TYPE_MIX_COLUMNS.find(c => c.key === turnoverTypeMixSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), turnoverTypeMixSort.dir));
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  body.innerHTML = rows.map(r => `<tr>
    <td>${playerLink(r.player.id, r.player.name)}</td>
    <td>${formatPct(pct(r.breakdown.counts.badPass, r.breakdown.tagged))}</td>
    <td>${formatPct(pct(r.breakdown.counts.lostHandle, r.breakdown.tagged))}</td>
    <td>${formatPct(pct(r.breakdown.counts.stripped, r.breakdown.tagged))}</td>
    <td>${formatPct(pct(r.breakdown.counts.decisionError, r.breakdown.tagged))}</td>
  </tr>`).join("");
}

function computeForcedTurnoverCredit(playerId) {
  let strips = 0, combinedPoints = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    combinedPoints += paceOf(game);
    game.turnoverEvents.forEach(ev => {
      if (ev.turnoverType !== "stripped") return;
      if (ev.opponentId !== playerId) return;
      strips++;
    });
  });
  if (strips === 0) return null;
  return { strips, stripsPer25: combinedPoints > 0 ? (strips / combinedPoints) * PER : 0 };
}

const FORCED_TURNOVER_CREDIT_COLUMNS = [
  { key: "player", label: "Defender", accessor: r => r.player.name },
  { key: "strips", label: "Strips Forced", accessor: r => r.credit.strips },
  { key: "per25", label: "Strips per game", accessor: r => r.credit.stripsPer25, display: r => r.credit.stripsPer25.toFixed(2) },
];

let forcedTurnoverCreditSort = { key: "strips", dir: "desc" };

function computeForcedTurnoverCreditRows() {
  return state.players.map(player => {
    const credit = computeForcedTurnoverCredit(player.id);
    return credit ? { player, credit } : null;
  }).filter(Boolean);
}

function renderForcedTurnoverCreditPanel() {
  const headerRow = document.getElementById("forcedTurnoverCreditHeaderRow");
  const body = document.getElementById("forcedTurnoverCreditBody");
  const summaryEl = document.getElementById("forcedTurnoverCreditSummary");
  if (!body) return;
  if (summaryEl) summaryEl.textContent = turnoverTypeTaggedSummaryText();
  renderSortableHeader(headerRow, FORCED_TURNOVER_CREDIT_COLUMNS, forcedTurnoverCreditSort, renderForcedTurnoverCreditPanel);
  const rows = computeForcedTurnoverCreditRows();
  if (rows.length === 0) {
    body.innerHTML = `<tr><td colspan="3" class="empty-state">No strips with a defender credited yet.</td></tr>`;
    return;
  }
  const sortCol = FORCED_TURNOVER_CREDIT_COLUMNS.find(c => c.key === forcedTurnoverCreditSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), forcedTurnoverCreditSort.dir));
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  body.innerHTML = rows.map(r => `<tr>
    <td>${playerLink(r.player.id, r.player.name)}</td>
    <td>${r.credit.strips}</td>
    <td>${r.credit.stripsPer25.toFixed(2)}</td>
  </tr>`).join("");
}

function computeTurnoverTypeVsSelfCreation(playerId) {
  let duringSelfCreation = 0, otherwise = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.turnoverEvents.forEach(ev => {
      if (ev.playerId !== playerId) return;
      if (ev.missEventId) return;
      if (!ev.turnoverType) return;
      if (SELF_INFLICTED_TURNOVER_TYPES.has(ev.turnoverType)) duringSelfCreation++;
      else if (FORCED_TURNOVER_TYPES.has(ev.turnoverType)) otherwise++;
    });
  });
  const total = duringSelfCreation + otherwise;
  if (total < TURNOVER_TYPE_MIN_TAGGED) return null;
  return { duringSelfCreation, otherwise, total };
}

const TURNOVER_VS_SHOT_TYPE_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "during", label: "Turnovers During Self-Creation", accessor: r => r.cross.duringSelfCreation },
  { key: "otherwise", label: "Turnovers Otherwise", accessor: r => r.cross.otherwise },
];

let turnoverVsShotTypeSort = { key: "during", dir: "desc" };

function computeTurnoverVsShotTypeRows() {
  return state.players.map(player => {
    const cross = computeTurnoverTypeVsSelfCreation(player.id);
    return cross ? { player, cross } : null;
  }).filter(Boolean);
}

function renderTurnoverVsShotTypePanel() {
  const headerRow = document.getElementById("turnoverVsShotTypeHeaderRow");
  const body = document.getElementById("turnoverVsShotTypeBody");
  const summaryEl = document.getElementById("turnoverVsShotTypeSummary");
  if (!body) return;
  if (summaryEl) summaryEl.textContent = turnoverTypeTaggedSummaryText();
  renderSortableHeader(headerRow, TURNOVER_VS_SHOT_TYPE_COLUMNS, turnoverVsShotTypeSort, renderTurnoverVsShotTypePanel);
  const rows = computeTurnoverVsShotTypeRows();
  if (rows.length === 0) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    body.innerHTML = `<tr><td colspan="3" class="empty-state">Nobody has ${TURNOVER_TYPE_MIN_TAGGED}+ tagged live-ball turnovers yet.</td></tr>`;
    return;
  }
  const sortCol = TURNOVER_VS_SHOT_TYPE_COLUMNS.find(c => c.key === turnoverVsShotTypeSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), turnoverVsShotTypeSort.dir));
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  body.innerHTML = rows.map(r => `<tr>
    <td>${playerLink(r.player.id, r.player.name)}</td>
    <td>${r.cross.duringSelfCreation}</td>
    <td>${r.cross.otherwise}</td>
  </tr>`).join("");
}

function computeTurnoverTypeOverSeason() {
  const games = [...state.games].filter(isQualifyingGame).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const dates = [...new Set(games.map(g => g.date).filter(Boolean))].sort();
  const counts = Object.fromEntries(TURNOVER_TYPES.map(t => [t.key, 0]));
  const series = {};
  dates.forEach(date => {
    games.filter(g => g.date === date).forEach(game => {
      game.turnoverEvents.forEach(ev => {
        if (ev.missEventId) return;
        if (!ev.turnoverType || counts[ev.turnoverType] === undefined) return;
        counts[ev.turnoverType]++;
      });
    });
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    if (total === 0) return;
    Object.keys(counts).forEach(type => {
      (series[type] = series[type] || []).push({ date, share: (counts[type] / total) * 100 });
    });
  });
  // Only plot types that actually occur at least once -- driveError/other sitting at a permanent
  // 0% line the whole season would just be visual noise, not a real absence worth a line for.
  Object.keys(series).forEach(type => { if (series[type].every(p => p.share === 0)) delete series[type]; });
  return { dates, series };
}

function renderTurnoverTypeOverSeasonChart() {
  const wrap = document.getElementById("turnoverTypeOverSeasonChart");
  const gateEl = document.getElementById("turnoverTypeOverSeasonGate");
  if (!wrap) return;
  const { dates, series } = computeTurnoverTypeOverSeason();
  if (gateEl) {
    gateEl.textContent = dates.length < 8
      ? `Only ${dates.length} game date${dates.length === 1 ? "" : "s"} logged so far: too little date-range history for a real trend yet. Read this as a placeholder for the shape the chart will take, not a signal.`
      : `${dates.length} game dates logged.`;
  }
  const types = Object.keys(series);
  if (dates.length === 0 || types.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No tagged live-ball turnovers yet.</p>';
    return;
  }
  const W = 680, H = 400, PAD_L = 40, PAD_R = 110, PAD_T = 16, PAD_B = 34;
  const plotW = W - PAD_L - PAD_R, plotH = H - PAD_T - PAD_B;
  const xScale = i => dates.length === 1 ? PAD_L + plotW / 2 : PAD_L + (i / (dates.length - 1)) * plotW;
  const yScale = share => PAD_T + (1 - share / 100) * plotH;
  const dateIndex = {};
  dates.forEach((d, i) => dateIndex[d] = i);
  const colorVar = { badPass: "var(--danger)", lostHandle: "var(--warning)", decisionError: "var(--accent)", stripped: "var(--tag-defender-text)", driveError: "var(--success)", other: "var(--muted)" };

  const linesSvg = types.map(type => {
    const points = series[type];
    const color = colorVar[type] || "var(--muted)";
    const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"}${xScale(dateIndex[p.date])},${yScale(p.share)}`).join(" ");
    const last = points[points.length - 1];
    const dotsSvg = points.map(p => `<circle cx="${xScale(dateIndex[p.date])}" cy="${yScale(p.share)}" r="4" style="fill:${color}"><title>${escapeHtml(turnoverTypeLabel(type))}: ${p.share.toFixed(0)}% as of ${escapeHtml(formatDateDisplay(p.date))}</title></circle>`).join("");
    const labelSvg = `<text x="${xScale(dateIndex[last.date]) + 12}" y="${yScale(last.share)}" dominant-baseline="central" class="rank-line-label" style="fill:${color}">${escapeHtml(turnoverTypeLabel(type))}</text>`;
    return `<path d="${pathD}" style="stroke:${color}" class="rank-line-path" />${dotsSvg}${labelSvg}`;
  }).join("");

  const labelEvery = Math.max(1, Math.ceil(dates.length / 6));
  const xLabelsSvg = dates.map((d, i) => (i % labelEvery !== 0 && i !== dates.length - 1) ? "" : `
    <text x="${xScale(i)}" y="${H - PAD_B + 16}" text-anchor="middle" class="quadrant-axis-label">${escapeHtml(formatDateDisplay(d))}</text>
  `).join("");
  const yTicksSvg = [0, 25, 50, 75, 100].map(v =>
    `<text x="${PAD_L - 8}" y="${yScale(v) + 3}" text-anchor="end" class="quadrant-axis-label">${v}%</text>`
  ).join("");

  // security-ok: SVG whose interpolations are computed coordinates, numbers and prebuilt SVG pieces that escape their labels
  wrap.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="quadrant-svg">
      <line x1="${PAD_L}" y1="${PAD_T}" x2="${PAD_L}" y2="${H - PAD_B}" class="quadrant-axis" />
      <line x1="${PAD_L}" y1="${H - PAD_B}" x2="${W - PAD_R}" y2="${H - PAD_B}" class="quadrant-axis" />
      ${yTicksSvg}
      ${linesSvg}
      ${xLabelsSvg}
      <text x="${PAD_L - 10}" y="${PAD_T - 4}" text-anchor="end" class="quadrant-axis-label">Share</text>
    </svg>
  `;
}

const SELF_CREATION_FULL_MIN = 5;

function computeSelfCreationFullAccounting(playerId) {
  let selfCreatedFga = 0, selfCreatedPts = 0, selfCreatedTov = 0;
  qualifyingGamesForPlayer(playerId).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.scorerId !== playerId) return;
      if (ev.points !== 2 && ev.points !== 3) return;
      if (ev.passerId !== "none") return;
      selfCreatedFga++;
      if (ev.made !== false) selfCreatedPts += ev.points;
    });
    game.turnoverEvents.forEach(ev => {
      if (ev.playerId !== playerId) return;
      if (ev.missEventId) return;
      if (!ev.turnoverType || !SELF_INFLICTED_TURNOVER_TYPES.has(ev.turnoverType)) return;
      selfCreatedTov++;
    });
  });
  const possessions = selfCreatedFga + selfCreatedTov;
  if (possessions < SELF_CREATION_FULL_MIN) return null;
  return {
    selfCreatedFga, selfCreatedTov, selfCreatedPts, possessions,
    successRate: pct(selfCreatedFga, possessions),
    ptsPerPossession: selfCreatedPts / possessions,
  };
}

const SELF_CREATION_FULL_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "fga", label: "Self-Created FGA", accessor: r => r.full.selfCreatedFga },
  { key: "tov", label: "Self-Created TOV", accessor: r => r.full.selfCreatedTov },
  { key: "poss", label: "Total Possessions", accessor: r => r.full.possessions },
  { key: "success", label: "Success Rate", accessor: r => r.full.successRate, display: r => formatPct(r.full.successRate) },
  { key: "ppp", label: "Pts per Possession", accessor: r => r.full.ptsPerPossession, display: r => r.full.ptsPerPossession.toFixed(2) },
];

let selfCreationFullSort = { key: "poss", dir: "desc" };

function computeSelfCreationFullRows() {
  return state.players.map(player => {
    const full = computeSelfCreationFullAccounting(player.id);
    return full ? { player, full } : null;
  }).filter(Boolean);
}

function renderSelfCreationFullPanel() {
  const headerRow = document.getElementById("selfCreationFullHeaderRow");
  const body = document.getElementById("selfCreationFullBody");
  if (!body) return;
  renderSortableHeader(headerRow, SELF_CREATION_FULL_COLUMNS, selfCreationFullSort, renderSelfCreationFullPanel);
  const rows = computeSelfCreationFullRows();
  if (rows.length === 0) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    body.innerHTML = `<tr><td colspan="6" class="empty-state">Nobody has ${SELF_CREATION_FULL_MIN}+ self-creation possessions yet.</td></tr>`;
    return;
  }
  const sortCol = SELF_CREATION_FULL_COLUMNS.find(c => c.key === selfCreationFullSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), selfCreationFullSort.dir));
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  body.innerHTML = rows.map(r => `<tr>
    <td>${playerLink(r.player.id, r.player.name)}</td>
    <td>${r.full.selfCreatedFga}</td>
    <td>${r.full.selfCreatedTov}</td>
    <td>${r.full.possessions}</td>
    <td>${formatPct(r.full.successRate)}</td>
    <td>${r.full.ptsPerPossession.toFixed(2)}</td>
  </tr>`).join("");
}

const OPP_ADJ_REBOUND_MIN = 5;

function computeOpportunityAdjustedRebounding(playerId) {
  let totalReb = 0, opportunities = 0;
  const games = qualifyingGamesForPlayer(playerId);
  games.forEach(game => {
    const s = game.stats.find(st => st.playerId === playerId);
    if (s) totalReb += s.oreb + s.dreb;
    opportunities += game.scoringEvents.filter(ev => (ev.points === 2 || ev.points === 3) && ev.made === false).length;
  });
  if (opportunities < OPP_ADJ_REBOUND_MIN) return null;
  return { totalReb, opportunities, rate: pct(totalReb, opportunities), rawRpg: games.length > 0 ? totalReb / games.length : 0 };
}

const OPP_ADJ_REBOUND_COLUMNS = [
  { key: "player", label: "Player", accessor: r => r.player.name },
  { key: "reb", label: "OREB+DREB", accessor: r => r.adj.totalReb },
  { key: "opp", label: "Rebound Opportunities", accessor: r => r.adj.opportunities },
  { key: "rate", label: "Adjusted Rate", accessor: r => r.adj.rate, display: r => formatPct(r.adj.rate) },
  { key: "rawrpg", label: "Raw RPG", accessor: r => r.adj.rawRpg, display: r => r.adj.rawRpg.toFixed(1) },
];

let oppAdjReboundSort = { key: "rate", dir: "desc" };

function computeOppAdjReboundRows() {
  return state.players.map(player => {
    const adj = computeOpportunityAdjustedRebounding(player.id);
    return adj ? { player, adj } : null;
  }).filter(Boolean);
}

function renderOppAdjReboundPanel() {
  const headerRow = document.getElementById("oppAdjReboundHeaderRow");
  const body = document.getElementById("oppAdjReboundBody");
  if (!body) return;
  renderSortableHeader(headerRow, OPP_ADJ_REBOUND_COLUMNS, oppAdjReboundSort, renderOppAdjReboundPanel);
  const rows = computeOppAdjReboundRows();
  if (rows.length === 0) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    body.innerHTML = `<tr><td colspan="5" class="empty-state">Nobody has ${OPP_ADJ_REBOUND_MIN}+ rebound opportunities yet.</td></tr>`;
    return;
  }
  const sortCol = OPP_ADJ_REBOUND_COLUMNS.find(c => c.key === oppAdjReboundSort.key);
  rows.sort((a, b) => compareForSort(sortCol.accessor(a), sortCol.accessor(b), oppAdjReboundSort.dir));
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  body.innerHTML = rows.map(r => `<tr>
    <td>${playerLink(r.player.id, r.player.name)}</td>
    <td>${r.adj.totalReb}</td>
    <td>${r.adj.opportunities}</td>
    <td>${formatPct(r.adj.rate)}</td>
    <td>${r.adj.rawRpg.toFixed(1)}</td>
  </tr>`).join("");
}

const CONTEST_LEVELS = [
  { key: "beat", label: "Got Beat", about: "The tagged defender was beaten right before the shot and is chasing the play." },
  { key: "light", label: "Light Contest", about: "A defender is credited nearby but didn't meaningfully affect the shot: a late closeout, trailing the play, a hand up from a step away." },
  { key: "medium", label: "Medium Contest", about: "A real, in-position defender with a hand up, but not draped on the shooter or altering the release." },
  { key: "heavy", label: "Heavy Contest", about: "A hand in their face, verticality, or real physical pressure that could plausibly alter the shot." }
];

function contestLevelLabel(key) {
  if (key === "none") return "No Contest";
  const t = CONTEST_LEVELS.find(x => x.key === key);
  return t ? t.label : "No level yet";
}

function contestLevelButtonsHtml(current, attr) {
  return CONTEST_LEVELS.map(t => `<button type="button" class="secondary-btn${current === t.key ? " selected" : ""}" data-${attr}="${t.key}" title="${escapeHtml(t.about)}">${escapeHtml(t.label)}</button>`).join("");
}

const RESISTANCE_LEVEL_SCORE = { none: 0, beat: 0, light: 1, medium: 2, heavy: 3 };

const AVG_RESISTANCE_MIN_FGA = 5;

function computeShotTypeStats() {
  const blank = () => ({ tagged: 0, fga: 0, resistSum: 0, resistN: 0, types: Object.fromEntries(SHOT_TYPES.map(t => [t.key, { a: 0, m: 0, pts: 0 }])) });
  const league = blank();
  const byPlayer = {};
  state.games.filter(isQualifyingGame).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      const p = byPlayer[ev.scorerId] = byPlayer[ev.scorerId] || blank();
      const resistScore = RESISTANCE_LEVEL_SCORE[ev.contestLevel];
      [p, league].forEach(t => {
        t.fga++;
        if (resistScore !== undefined) { t.resistSum += resistScore; t.resistN++; }
        const b = effShotType(ev) ? t.types[effShotType(ev)] : null;
        if (!b) return;
        t.tagged++;
        b.a++;
        if (ev.made !== false) { b.m++; b.pts += ev.points; }
      });
    });
  });
  const withResistance = t => ({ ...t, avgResistance: t.resistN >= AVG_RESISTANCE_MIN_FGA ? t.resistSum / t.resistN : null });
  const rows = Object.entries(byPlayer)
    .map(([playerId, v]) => ({ player: state.players.find(pl => pl.id === playerId), ...withResistance(v) }))
    .filter(r => r.player && r.tagged > 0)
    .sort((a, b) => b.tagged - a.tagged);
  return { rows, league: withResistance(league) };
}

function shotTypeCellHtml(b, tagged) {
  if (b.a === 0) return "<td>—</td>";
  const share = tagged > 0 ? Math.round((b.a / tagged) * 100) : 0;
  if (b.a < SHOT_TYPE_MIN_ATTEMPTS) return `<td>—<br><span class="hint" style="margin:0">${b.a} shot${b.a === 1 ? "" : "s"}, too few</span></td>`;
  return `<td>${Math.round((b.pts / (2 * b.a)) * 100)}% TS<br><span class="hint" style="margin:0">${b.m}/${b.a} · ${share}% of shots</span></td>`;
}

function renderShotTypePanel() {
  const wrap = document.getElementById("shotTypePanel");
  if (!wrap) return;
  const { rows, league } = computeShotTypeStats();
  if (league.tagged === 0) {
    wrap.innerHTML = '<p class="empty-state">No shots have a type yet. Tag new shots as they are logged in Stat Entry, or go through the older ones in Export, Review Shot Types.</p>';
    return;
  }
  const legend = SHOT_TYPES.map(t => `<span class="legend-item"><span class="legend-swatch ${t.cssClass}"></span>${escapeHtml(t.label)}</span>`).join("");
  const rowHtml = (name, r) => {
    const mix = SHOT_TYPES.map(t => {
      const a = r.types[t.key].a;
      return a === 0 ? "" : `<div class="shot-seg ${t.cssClass}" style="width:${(a / r.tagged) * 100}%" title="${escapeHtml(name)}: ${a} ${escapeHtml(t.label)}"></div>`;
    }).join("");
    const resistCell = r.avgResistance === null ? "—" : `${r.avgResistance.toFixed(2)}<br><span class="hint" style="margin:0">${r.resistN} shots</span>`;
    return `<tr><td>${escapeHtml(name)}</td>${SHOT_TYPES.map(t => shotTypeCellHtml(r.types[t.key], r.tagged)).join("")}<td>${r.tagged} of ${r.fga}</td><td><div class="shot-selection-bar">${mix}</div></td><td>${resistCell}</td></tr>`;
  };
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `
    <div class="shot-selection-legend">${legend}</div>
    <div class="table-scroll">
      <table class="matchup-table">
        <thead><tr><th>Player</th>${SHOT_TYPES.map(t => `<th>${escapeHtml(t.label)}</th>`).join("")}<th>Tagged</th><th>Mix</th><th title="How much real defensive resistance this player faces when they score, scored none=0 / light=1 / medium=2 / heavy=3 and averaged across every attempt with a contest level reviewed.">Avg Resistance Faced</th></tr></thead>
        <tbody>${rowHtml("League", league)}${rows.map(r => rowHtml(r.player.name, r)).join("")}</tbody>
      </table>
    </div>`;
}

function renderDeepShotCheckPanel() {
  const wrap = document.getElementById("deepShotCheckPanel");
  if (!wrap) return;
  const counts = Object.fromEntries(SHOT_TYPES.map(t => [t.key, { a: 0, m: 0 }]));
  let deepTotal = 0, tagged = 0;
  state.games.filter(isQualifyingGame).forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 3 || !ev.shotLocation || shotBand(ev.shotLocation, 3) !== "deep") return;
      deepTotal++;
      const b = effShotType(ev) ? counts[effShotType(ev)] : null;
      if (!b) return;
      tagged++;
      b.a++;
      if (ev.made !== false) b.m++;
    });
  });
  if (tagged < SHOT_TYPE_DEEP_CHECK_MIN) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    wrap.innerHTML = `<p class="empty-state">${tagged} of ${deepTotal} deep 3-pointers have a shot type so far. This needs ${SHOT_TYPE_DEEP_CHECK_MIN} to show a split.</p>`;
    return;
  }
  const heave = counts.deepHeave;
  const otherA = tagged - heave.a, otherM = SHOT_TYPES.reduce((s, t) => s + (t.key === "deepHeave" ? 0 : counts[t.key].m), 0);
  const p = (m, a) => a > 0 ? `${m}/${a} (${Math.round((m / a) * 100)}%)` : "no shots";
  const rows = TAGGABLE_SHOT_TYPES.map(t => {
    const b = counts[t.key];
    return `<tr><td>${escapeHtml(t.label)}</td><td>${b.a}</td><td>${Math.round((b.a / tagged) * 100)}%</td><td>${b.a > 0 ? Math.round((b.m / b.a) * 100) + "%" : "—"}</td></tr>`;
  }).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <p class="hint" style="margin-top:0">${tagged} of ${deepTotal} deep 3-pointers are tagged. <strong>${heave.a}</strong> (${Math.round((heave.a / tagged) * 100)}%) were deep heaves off a check or rebound. Those went ${p(heave.m, heave.a)}, against ${p(otherM, otherA)} for deep shots taken any other way.</p>
    <div class="table-scroll">
      <table class="matchup-table">
        <thead><tr><th>Shot type</th><th>Deep attempts</th><th>Share of tagged</th><th>FG%</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function shotTypeFgCell(m, a) {
  if (a === 0) return "<td>—</td>";
  if (a < SHOT_TYPE_MIN_ATTEMPTS) return `<td>${m}/${a}<br><span class="hint" style="margin:0">too few</span></td>`;
  return `<td>${Math.round((m / a) * 100)}%<br><span class="hint" style="margin:0">${m}/${a}</span></td>`;
}

function computeShotTypeCuts() {
  const contest = {};
  SHOT_TYPES.forEach(t => { contest[t.key] = { open: { a: 0, m: 0 }, contested: { a: 0, m: 0 } }; });
  // Catch-and-shoot again, but within each distance zone, so open vs. guarded is compared at the
  // same range instead of open shots (usually the longer ones) against guarded ones.
  const byZone = {};
  ["close", "mid", "arc", "deep"].forEach(z => { byZone[z] = { open: { a: 0, m: 0 }, contested: { a: 0, m: 0 } }; });
  state.games.filter(isQualifyingGame).forEach(game => {
    game.scoringEvents.forEach(ev => {
      const type = effShotType(ev);
      if ((ev.points !== 2 && ev.points !== 3) || !type || !contest[type]) return;
      const side = (ev.defenderIds || []).length > 0 ? "contested" : "open";
      const c = contest[type][side];
      c.a++;
      if (ev.made !== false) c.m++;
      if (type === "catchAndShoot" && ev.shotLocation) {
        const z = byZone[shotBand(ev.shotLocation, ev.points)];
        if (z) { z[side].a++; if (ev.made !== false) z[side].m++; }
      }
    });
  });
  return { contest, byZone };
}

function appendShotTypeExclusionNote(panelIds) {
  let left = 0;
  state.games.forEach(game => {
    if (isQualifyingGame(game)) return;
    game.scoringEvents.forEach(ev => { if ((ev.points === 2 || ev.points === 3) && effShotType(ev)) left++; });
  });
  if (left === 0) return;
  panelIds.forEach(id => {
    const wrap = document.getElementById(id);
    // security-ok: interpolations are a count and an icon from the app's own icon table
    if (wrap) wrap.insertAdjacentHTML("beforeend", `<p class="hint" style="margin:8px 0 0">${left} more tagged shot${left === 1 ? " is" : "s are"} in games left out by the Include Imbalanced Games and Include Past Seasons switches at the top of the Stats page. Turn them on to count ${left === 1 ? "it" : "them"}.</p>`);
  });
}

function renderShotTypeContestPanel() {
  const wrap = document.getElementById("shotTypeContestPanel");
  if (!wrap) return;
  const { contest, byZone } = computeShotTypeCuts();
  const total = SHOT_TYPES.reduce((s, t) => s + contest[t.key].open.a + contest[t.key].contested.a, 0);
  if (total === 0) {
    wrap.innerHTML = '<p class="empty-state">No tagged shots yet.</p>';
    return;
  }
  const rows = SHOT_TYPES.map(t => {
    const o = contest[t.key].open, c = contest[t.key].contested;
    const gap = o.a >= SHOT_TYPE_MIN_ATTEMPTS && c.a >= SHOT_TYPE_MIN_ATTEMPTS
      ? `${Math.round((o.m / o.a - c.m / c.a) * 100) > 0 ? "+" : ""}${Math.round((o.m / o.a - c.m / c.a) * 100)} pts`
      : "—";
    return `<tr><td>${escapeHtml(t.label)}</td>${shotTypeFgCell(o.m, o.a)}${shotTypeFgCell(c.m, c.a)}<td>${gap}</td></tr>`;
  }).join("");
  const zoneLabels = { close: "Close", mid: "Midrange", arc: "3PT Line", deep: "3PT Deep" };
  const zoneRows = Object.keys(zoneLabels).map(z => {
    const o = byZone[z].open, c = byZone[z].contested;
    const gap = o.a >= SHOT_TYPE_MIN_ATTEMPTS && c.a >= SHOT_TYPE_MIN_ATTEMPTS ? `${Math.round((o.m / o.a - c.m / c.a) * 100) > 0 ? "+" : ""}${Math.round((o.m / o.a - c.m / c.a) * 100)} pts` : "—";
    return `<tr><td>${zoneLabels[z]}</td>${shotTypeFgCell(o.m, o.a)}${shotTypeFgCell(c.m, c.a)}<td>${gap}</td></tr>`;
  }).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<div class="table-scroll"><table class="matchup-table">
    <thead><tr><th>Shot type</th><th>Open</th><th>Contested</th><th>Open minus contested</th></tr></thead>
    <tbody>${rows}</tbody></table></div>
    <h3 style="margin:14px 0 4px;font-size:1rem">Catch-and-shoot at the same distance</h3>
    <div class="table-scroll"><table class="matchup-table">
    <thead><tr><th>Distance</th><th>Open</th><th>Contested</th><th>Open minus contested</th></tr></thead>
    <tbody>${zoneRows}</tbody></table></div>`;
}

const MOVE_CHECK_EDGE_PTS = 10;

function renderMoveCheckPanel() {
  const wrap = document.getElementById("moveCheckPanel");
  if (!wrap) return;
  const { rows, league } = computeShotTypeStats();
  const tsOf = b => (b.a > 0 ? (b.pts / (2 * b.a)) * 100 : null);
  const combine = (r, excludeKey) => {
    const acc = { a: 0, m: 0, pts: 0 };
    TAGGABLE_SHOT_TYPES.forEach(t => { if (t.key !== excludeKey) { acc.a += r.types[t.key].a; acc.m += r.types[t.key].m; acc.pts += r.types[t.key].pts; } });
    return acc;
  };
  const verdict = gap => (gap >= MOVE_CHECK_EDGE_PTS ? "Move is working" : gap <= -MOVE_CHECK_EDGE_PTS ? "Move is trailing" : "About the same");
  const rowHtml = (name, r) => {
    const mv = r.types.move, other = combine(r, "move"), cs = r.types.catchAndShoot;
    if (mv.a < SHOT_TYPE_MIN_ATTEMPTS || other.a < SHOT_TYPE_MIN_ATTEMPTS) return null;
    const gap = tsOf(mv) - tsOf(other);
    return `<tr><td>${escapeHtml(name)}</td><td>${Math.round(tsOf(mv))}% TS<br><span class="hint" style="margin:0">${mv.m}/${mv.a}</span></td>
      <td>${Math.round(tsOf(other))}% TS<br><span class="hint" style="margin:0">${other.m}/${other.a}</span></td>
      <td>${cs.a >= SHOT_TYPE_MIN_ATTEMPTS ? Math.round(tsOf(cs)) + "% TS" : "—"}</td>
      <td>${gap > 0 ? "+" : ""}${Math.round(gap)}</td><td>${verdict(gap)}</td></tr>`;
  };
  const body = [rowHtml("League", league), ...rows.map(r => rowHtml(r.player.name, r))].filter(Boolean);
  if (body.length === 0) {
    wrap.innerHTML = '<p class="empty-state">Nobody has enough tagged Move shots yet. It needs 5 Move shots and 5 other tagged shots from the same player.</p>';
    return;
  }
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<div class="table-scroll"><table class="matchup-table">
    <thead><tr><th>Player</th><th>Move</th><th>All other tagged shots (no dunks)</th><th>Catch-and-shoot</th><th>Move minus other (pts of TS%)</th><th>Read</th></tr></thead>
    <tbody>${body.join("")}</tbody></table></div>`;
}

function gamesForShotType(playerId, typeKey, made) {
  const games = state.games.filter(isQualifyingGame).map(g => {
    const hits = g.scoringEvents.filter(ev => ev.scorerId === playerId && effShotType(ev) === typeKey && (ev.made !== false) === made);
    return hits.length ? { id: g.id, date: g.date, videoTime: hits[hits.length - 1].videoTime } : null;
  }).filter(Boolean);
  return games.sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 3);
}

function shotTypeTipCandidates(playerId) {
  const out = [];
  const { rows, league } = computeShotTypeStats();
  const mine = rows.find(r => r.player.id === playerId);
  if (!mine) return out;
  const ts = b => (b.pts / (2 * b.a)) * 100;
  TAGGABLE_SHOT_TYPES.forEach(t => {
    const b = mine.types[t.key], l = league.types[t.key];
    if (b.a < SHOT_TYPE_MIN_ATTEMPTS || l.a < SHOT_TYPE_MIN_ATTEMPTS * 3) return;
    const gap = ts(b) - ts(l);
    if (gap >= 15) {
      out.push({ diff: gap, icon: icon("flame"), text: `Shot type: your ${t.label.toLowerCase()} shots are going ${formatPct(Math.round(ts(b)))} TS (${b.a} attempts), well above the league's ${formatPct(Math.round(ts(l)))} on that kind of shot. Worth creating more of them.`, games: gamesForShotType(playerId, t.key, true) });
    } else if (gap <= -15) {
      out.push({ diff: -gap, icon: icon("target"), text: `Room to grow: your ${t.label.toLowerCase()} shots are at ${formatPct(Math.round(ts(b)))} TS (${b.a} attempts), under the league's ${formatPct(Math.round(ts(l)))} on that kind of shot. A good one to practice, or mix in fewer of until it clicks.`, games: gamesForShotType(playerId, t.key, false) });
    }
  });
  const heave = mine.types.deepHeave;
  const noDunkTagged = mine.tagged - mine.types.dunk.a;
  const otherA = noDunkTagged - heave.a;
  if (noDunkTagged >= 12 && heave.a / noDunkTagged >= 0.35 && heave.a >= SHOT_TYPE_MIN_ATTEMPTS && otherA >= SHOT_TYPE_MIN_ATTEMPTS) {
    const otherPts = TAGGABLE_SHOT_TYPES.reduce((s, t) => s + (t.key === "deepHeave" ? 0 : mine.types[t.key].pts), 0);
    const otherTs = (otherPts / (2 * otherA)) * 100;
    if (otherTs - ts(heave) >= 8) {
      out.push({ diff: (otherTs - ts(heave)) / 2, icon: icon("target"), text: `Shot selection: ${formatPct(Math.round((heave.a / noDunkTagged) * 100))} of your tagged shots (not counting dunks) are deep heaves off a check or rebound, at ${formatPct(Math.round(ts(heave)))} TS against ${formatPct(Math.round(otherTs))} on everything else. Letting the possession develop before shooting could raise the efficiency.`, games: gamesForShotType(playerId, "deepHeave", false) });
    }
  }
  return out;
}

function renderPlayerShotTypes(playerId) {
  const wrap = document.getElementById("playerShotTypes");
  if (!wrap) return;
  const { rows } = computeShotTypeStats();
  const r = rows.find(x => x.player.id === playerId);
  if (!r) {
    wrap.innerHTML = '<p class="empty-state">No shots by this player have a type yet.</p>';
    return;
  }
  const body = SHOT_TYPES.map(t => {
    const b = r.types[t.key];
    const enough = b.a >= SHOT_TYPE_MIN_ATTEMPTS;
    return `<tr><td>${escapeHtml(t.label)}</td><td>${b.a}</td><td>${Math.round((b.a / r.tagged) * 100)}%</td><td>${enough ? `${b.m}/${b.a} (${Math.round((b.m / b.a) * 100)}%)` : "—"}</td><td>${enough ? Math.round((b.pts / (2 * b.a)) * 100) + "%" : "—"}</td></tr>`;
  }).join("");
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `
    <p class="hint" style="margin-top:0">${r.tagged} of ${r.fga} field goal attempts have a shot type. Efficiency shows once a type has at least ${SHOT_TYPE_MIN_ATTEMPTS} tagged attempts.</p>
    <div class="table-scroll">
      <table class="matchup-table">
        <thead><tr><th>Shot type</th><th>Attempts</th><th>Share</th><th>FG</th><th>TS%</th></tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;
}

const SHOT_ARC_MIN = 8;

function shotArcRowsByShooter() {
  const rows = typeof SHOT_ARC_DATA !== "undefined" ? SHOT_ARC_DATA : [];
  const lookup = new Map(rows.map(r => [r[0] + "@" + r[1].toFixed(3), r]));
  const out = {};
  state.games.forEach(game => game.scoringEvents.forEach(ev => {
    if (ev.videoTime === null || ev.videoTime === undefined) return;
    const row = lookup.get(game.id + "@" + ev.videoTime.toFixed(3));
    if (row) (out[ev.scorerId] = out[ev.scorerId] || []).push(row);
  }));
  return out;
}

function shotArcMedian(values, q) {
  const v = values.slice().sort((a, b) => a - b);
  if (v.length === 0) return null;
  const pos = (v.length - 1) * (q === undefined ? 0.5 : q);
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return v[lo] + (v[hi] - v[lo]) * (pos - lo);
}

function shotArcPath(peak, height, w, h, pad) {
  const p = Math.min(0.95, Math.max(0.1, peak));
  const a = height / (p * p);
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const y = height - a * (t - p) * (t - p);
    pts.push(`${(pad + t * (w - 2 * pad)).toFixed(1)},${(h - pad - Math.max(0, y) * (h - 2 * pad)).toFixed(1)}`);
  }
  return "M" + pts.join(" L");
}

function renderPlayerShotArc(playerId) {
  const wrap = document.getElementById("playerShotArc");
  if (!wrap) return;
  const byShooter = shotArcRowsByShooter();
  const mine = byShooter[playerId] || [];
  const all = Object.values(byShooter).flat();
  if (all.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No shots have been traced from film yet.</p>';
    return;
  }
  if (mine.length < SHOT_ARC_MIN) {
    // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
    wrap.innerHTML = `<p class="empty-state">${mine.length} of this player's shots ${mine.length === 1 ? "has" : "have"} been traced from film. It needs at least ${SHOT_ARC_MIN} to describe a typical arc.</p>`;
    return;
  }
  const air = mine.map(r => r[2]), peak = mine.map(r => r[3]), arch = mine.map(r => r[4]);
  const leagueAir = shotArcMedian(all.map(r => r[2])), leaguePeak = shotArcMedian(all.map(r => r[3]));
  const myAir = shotArcMedian(air), myPeak = shotArcMedian(peak), myArch = shotArcMedian(arch);
  const archWord = myArch >= 1.12 ? `${Math.round((myArch - 1) * 100)}% higher than a typical arc`
    : myArch <= 0.88 ? `${Math.round((1 - myArch) * 100)}% flatter than a typical arc` : "about a typical arc height";
  const peakWord = myPeak - leaguePeak >= 0.08 ? "later in the flight than most"
    : myPeak - leaguePeak <= -0.08 ? "earlier in the flight than most" : "about the same point as most";
  const lo = shotArcMedian(air, 0.25), hi = shotArcMedian(air, 0.75);
  const W = 220, H = 96, PAD = 8, leagueHeight = 0.62;
  const heightFor = rel => Math.min(0.95, leagueHeight * rel);
  // security-ok: SVG whose interpolations are computed coordinates, numbers and prebuilt SVG pieces that escape their labels
  wrap.innerHTML = `
    <p class="hint" style="margin:0 0 8px">Based on ${mine.length} shots followed on film from release to the hoop.</p>
    <div class="shot-arc-body">
      <svg class="shot-arc-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="This player's typical arc compared with the league's">
        <path d="${shotArcPath(leaguePeak, heightFor(1), W, H, PAD)}" class="shot-arc-league" />
        <path d="${shotArcPath(myPeak, heightFor(myArch), W, H, PAD)}" class="shot-arc-mine" />
      </svg>
      <ul class="shot-arc-facts">
        <li><strong>${myAir.toFixed(2)} s</strong> in the air (league ${leagueAir.toFixed(2)} s). Most shots fall between ${lo.toFixed(2)} and ${hi.toFixed(2)} s.</li>
        <li>Arc height: <strong>${archWord}</strong>.</li>
        <li>Highest point: ${peakWord}.</li>
      </ul>
    </div>
    <div class="shot-chart-legend" style="margin-top:6px">
      <span class="legend-item"><span class="legend-dot shot-arc-key-mine"></span>This player</span>
      <span class="legend-item"><span class="legend-dot shot-arc-key-league"></span>League</span>
    </div>`;
}

const LEAGUE_RANK_MIN_GP = 2;

const LEAGUE_RANK_STATS = [
  { key: "pts", label: "PTS/G", higherBetter: true, value: r => r.rate.pts },
  { key: "ast", label: "AST/G", higherBetter: true, value: r => r.rate.ast },
  { key: "stocks", label: "STL+BLK/G", higherBetter: true, value: r => r.rate.stl + r.rate.blk },
  { key: "ts", label: "TS%", higherBetter: true, value: r => trueShootingPct(r.totals.pts, r.shooting.fga, r.shooting.fta) },
  { key: "tov", label: "TOV/G", higherBetter: false, value: r => r.rate.tov },
  { key: "offRating", label: "Off Rating/G", higherBetter: true, value: r => r.offRatingPer25 },
  { key: "defRating", label: "Def Rating/G", higherBetter: true, value: r => r.twoWayPer25 - r.offRatingPer25 },
  { key: "twoWay", label: "Two-Way/G", higherBetter: true, value: r => r.twoWayPer25 },
  { key: "winShares", label: "Win Shares", higherBetter: true, value: r => r.winShares ? r.winShares.winShares : null }
];

function computeLeagueRanks(playerId) {
  const board = computeLeaderboard().filter(r => r.gp >= LEAGUE_RANK_MIN_GP);
  return LEAGUE_RANK_STATS.map(s => {
    const entries = board.map(r => ({ id: r.player.id, value: s.value(r) })).filter(e => e.value !== null && e.value !== undefined && !Number.isNaN(e.value));
    entries.sort((a, b) => s.higherBetter ? b.value - a.value : a.value - b.value);
    const i = entries.findIndex(e => e.id === playerId);
    return i === -1 ? null : { ...s, rank: i + 1, of: entries.length, value: entries[i].value };
  }).filter(Boolean);
}

function renderPlayerLeagueRank(playerId) {
  const wrap = document.getElementById("playerLeagueRank");
  if (!wrap) return;
  const ranks = computeLeagueRanks(playerId);
  if (ranks.length === 0) {
    wrap.innerHTML = '<p class="empty-state">Needs at least 2 games played to show a league rank.</p>';
    return;
  }
  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  wrap.innerHTML = ranks.map(r => {
    const tier = r.rank === 1 ? " league-rank-rank1" : r.rank === 2 ? " league-rank-rank2" : r.rank === 3 ? " league-rank-rank3" : "";
    const shown = r.decimals === undefined ? (Number.isInteger(r.value) ? r.value : r.value.toFixed(1)) : r.value.toFixed(r.decimals);
    return `<div class="league-rank-badge${tier}" title="${escapeHtml(r.label)}: ${shown}${r.key === "ts" ? "%" : ""} among players with at least ${LEAGUE_RANK_MIN_GP} games played">
      <span class="league-rank-place">${ordinal(r.rank)}</span>
      <span class="league-rank-label">${escapeHtml(r.label)}</span>
      <span class="league-rank-of">of ${r.of}</span>
    </div>`;
  }).join("");
}

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function computePlayerSectionTeasers(playerId) {
  const row = computeLeaderboard().find(r => r.player.id === playerId);
  if (!row) return {};
  const tsPct = trueShootingPct(row.totals.pts, row.shooting.fga, row.shooting.fta);
  const defAttempts = row.defense.timesBeaten + row.defense.stops;
  const record = `${row.wins}-${row.losses}${row.ties ? `-${row.ties}` : ""}`;
  return {
    shooting: tsPct !== null ? `${tsPct}% TS, ${row.rate.pts.toFixed(1)} PTS/G` : "Not enough field goals yet",
    passing: `${row.rate.ast.toFixed(1)} AST/G · ${formatPct(row.tovPct)} turnover rate`,
    defense: defAttempts >= 5 ? `Opponents shooting ${formatPct(pct(row.defense.timesBeaten, defAttempts))} against` : "Not enough tagged defensive plays yet",
    matchups: "Individual matchup history, as scorer and as defender",
    team: "How this player's own numbers shift with and without each teammate",
    trends: `${record} · ${row.twoWayPer25.toFixed(1)} Two-Way/G`,
    media: "Every logged game, plus any clipped highlights and lowlights"
  };
}

function renderPlayerSectionTeasers(playerId) {
  const teasers = computePlayerSectionTeasers(playerId);
  Object.entries(teasers).forEach(([key, text]) => {
    const el = document.getElementById(`teaser-${key}`);
    if (el) el.textContent = text;
  });
}

function computeLeaderboardSectionTeasers() {
  const board = computeLeaderboard().filter(r => r.gp >= LEAGUE_RANK_MIN_GP);
  const tsVals = board.map(r => trueShootingPct(r.totals.pts, r.shooting.fga, r.shooting.fta)).filter(v => v !== null);
  const leagueTs = tsVals.length ? Math.round(tsVals.reduce((a, b) => a + b, 0) / tsVals.length) : null;
  return {
    comparison: "Full stat table, head-to-head player comparison, and season-long trends",
    shooting: leagueTs !== null ? `League averaging ${leagueTs}% TS` : "Shot zones, shot types, and shooting splits",
    matchups: "Head-to-head records, rebound battles, and teammate synergy",
    situational: "Out-of-bounds, second-chance, and close-game splits",
    style: "Each player's strengths against the league and the advanced models built on top of them",
    media: "Best and worst individual games, plus every clipped highlight"
  };
}

function renderLeaderboardSectionTeasers() {
  const teasers = computeLeaderboardSectionTeasers();
  Object.entries(teasers).forEach(([key, text]) => {
    const el = document.getElementById(`lb-teaser-${key}`);
    if (el) el.textContent = text;
  });
}

function computeGamesSectionTeasers() {
  return {
    setup: "RSVP who's coming and log tonight's game",
    balance: "Even splits, matchup odds, and a full night's schedule"
  };
}

function renderGamesSectionTeasers() {
  const teasers = computeGamesSectionTeasers();
  Object.entries(teasers).forEach(([key, text]) => {
    const el = document.getElementById(`games-teaser-${key}`);
    if (el) el.textContent = text;
  });
}

function computeExportSectionTeasers() {
  return {
    exportData: "Full data dump, or one game at a time",
    review: "Backfill shot locations and clear every flagged review queue",
    media: "Session recordings, broken links, and shot-arc labeling",
    dataManagement: "Start a new season or reset everything"
  };
}

const SHOT_TYPE_REVIEW_PAGE = 20;

const DRIVE_FAR_UNITS = 65;

let shotTypeReviewLimit = SHOT_TYPE_REVIEW_PAGE;

let shotTypeReviewPlayer = "";

let shotTypeReviewMode = "untagged";

const shotTypeSkipped = new Set();

const SHOT_TYPE_REVIEW_MODES = {
  untagged: { label: "Shots with no type yet", noun: "field goals still without a shot type", empty: "Every field goal has a shot type." },
  guardedCatch: { label: "Re-check: guarded catch-and-shoots", noun: "guarded catch-and-shoots to re-check", empty: "No guarded catch-and-shoots to re-check." },
  farDrives: { label: `Re-check: drives ${DRIVE_FAR_UNITS}+ shot-map points from the hoop`, noun: "far-out drives to re-check", empty: "No far-out drives to re-check." }
};

function shotTypeReviewMatches(ev) {
  if (ev.points !== 2 && ev.points !== 3) return false;
  const type = effShotType(ev);
  if (shotTypeReviewMode === "untagged") return !type;
  if (shotTypeReviewMode === "guardedCatch") return type === "catchAndShoot" && (ev.defenderIds || []).length > 0;
  if (shotTypeReviewMode === "farDrives") return type === "drive" && ev.shotLocation && shotDistanceFromHoop(ev.shotLocation) >= DRIVE_FAR_UNITS;
  return false;
}

function computeShotTypeReviewRows() {
  const rows = [];
  state.games.forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (!shotTypeReviewMatches(ev)) return;
      if (shotTypeReviewPlayer && ev.scorerId !== shotTypeReviewPlayer) return;
      if (shotTypeSkipped.has(ev.id)) return;
      rows.push({ game, ev });
    });
  });
  return rows.sort((a, b) => (a.game.date || "").localeCompare(b.game.date || "") || (a.ev.videoTime || 0) - (b.ev.videoTime || 0));
}

function renderShotTypeReview() {
  const wrap = document.getElementById("shotTypeReview");
  if (!wrap) return;
  const mode = SHOT_TYPE_REVIEW_MODES[shotTypeReviewMode];
  const all = computeShotTypeReviewRows();
  const shown = all.slice(0, shotTypeReviewLimit);
  // Players who have something in this view, so the filter never offers an empty choice.
  const inMode = new Set();
  state.games.forEach(g => g.scoringEvents.forEach(ev => { if (shotTypeReviewMatches(ev) && !shotTypeSkipped.has(ev.id)) inMode.add(ev.scorerId); }));
  const playerOptions = state.players.filter(p => inMode.has(p.id) || p.id === shotTypeReviewPlayer)
    .map(p => `<option value="${escapeHtml(p.id)}"${p.id === shotTypeReviewPlayer ? " selected" : ""}>${escapeHtml(p.name)}</option>`).join("");
  const controls = `<div class="button-row" style="margin:0 0 8px;gap:10px;align-items:center">
      <label>Show <select data-review-mode>${Object.entries(SHOT_TYPE_REVIEW_MODES).map(([k, m]) => `<option value="${k}"${k === shotTypeReviewMode ? " selected" : ""}>${escapeHtml(m.label)}</option>`).join("")}</select></label>
      <label>Player <select data-review-player><option value="">Everyone</option>${playerOptions}</select></label>
    </div>`;
  const recheck = shotTypeReviewMode !== "untagged";
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `${controls}
  ${all.length === 0 ? `<p class="empty-state">${escapeHtml(mode.empty)}</p>` : `<p class="hint shot-type-review-summary" style="margin-top:0"></p>
  <ul class="player-tips-list">${shown.map(({ game, ev }) => {
    const scorer = state.players.find(p => p.id === ev.scorerId);
    const hasTime = ev.videoTime !== null && ev.videoTime !== undefined;
    const watchLinks = watchFilmLinksHtml(hasTime ? [{ id: game.id, date: game.date, videoTime: ev.videoTime }] : []);
    const band = ev.shotLocation ? ` · ${escapeHtml(({ close: "close", mid: "midrange", arc: "at the line", deep: "deep" })[shotBand(ev.shotLocation, ev.points)])}` : "";
    const guarded = (ev.defenderIds || []).length > 0 ? " · guarded" : " · no defender/open";
    return `<li data-event-id="${escapeHtml(ev.id)}">
      <span>${scorer ? playerLink(scorer.id, scorer.name) : "?"}: ${ev.made !== false ? "Make" : "Miss"} (${ev.points}pt${band}${recheck ? guarded : ""}, ${escapeHtml(formatDateDisplay(game.date))})${recheck ? ` · currently ${escapeHtml(shotTypeLabel(ev.shotType))}` : ""}${watchLinks}</span>
      <div class="button-row" style="margin-top:4px">
        ${shotTypeButtonsHtml(recheck ? ev.shotType : null, "mark-shot-type")}
        <button type="button" class="icon-btn" data-skip-shot-type="${escapeHtml(ev.id)}">${recheck ? "Looks right" : "Skip"}</button>
      </div>
    </li>`;
  }).join("")}</ul>
  ${all.length > shown.length ? '<button type="button" class="secondary-btn" data-shot-type-more="1">Show more</button>' : ""}`}`;
  wireWatchFilmButtons(wrap);

  wrap.querySelector("[data-review-mode]").addEventListener("change", e => { shotTypeReviewMode = e.target.value; shotTypeReviewLimit = SHOT_TYPE_REVIEW_PAGE; renderShotTypeReview(); });
  wrap.querySelector("[data-review-player]").addEventListener("change", e => { shotTypeReviewPlayer = e.target.value; shotTypeReviewLimit = SHOT_TYPE_REVIEW_PAGE; renderShotTypeReview(); });
  if (all.length === 0) return;

  const summaryEl = wrap.querySelector(".shot-type-review-summary");
  const updateSummary = () => {
    const left = computeShotTypeReviewRows().length;
    summaryEl.textContent = `${left} ${mode.noun}.`;
  };
  updateSummary();
  const dropRow = eventId => {
    wrap.querySelector(`li[data-event-id="${eventId}"]`)?.remove();
    updateSummary();
    if (wrap.querySelectorAll("li").length === 0) renderShotTypeReview();
  };
  wrap.querySelectorAll("li").forEach(li => {
    const eventId = li.dataset.eventId;
    li.querySelectorAll("[data-mark-shot-type]").forEach(btn => {
      btn.addEventListener("click", () => {
        const ev = state.games.flatMap(g => g.scoringEvents).find(e => e.id === eventId);
        if (!ev) return;
        ev.shotType = btn.dataset.markShotType;
        saveState();
        // A re-check shot that is still a match after the change (same type picked) would otherwise
        // reappear on the next render, so it is also set aside for this visit.
        if (shotTypeReviewMatches(ev)) shotTypeSkipped.add(eventId);
        dropRow(eventId);
      });
    });
    li.querySelector("[data-skip-shot-type]").addEventListener("click", () => {
      shotTypeSkipped.add(eventId);
      dropRow(eventId);
    });
  });
  const moreBtn = wrap.querySelector("[data-shot-type-more]");
  if (moreBtn) moreBtn.addEventListener("click", () => { shotTypeReviewLimit += SHOT_TYPE_REVIEW_PAGE; renderShotTypeReview(); });
}

const TURNOVER_TYPE_REVIEW_PAGE = 20;

let turnoverTypeReviewLimit = TURNOVER_TYPE_REVIEW_PAGE;

let turnoverTypeReviewPlayer = "";

const turnoverTypeSkipped = new Set();

function computeTurnoverTypeReviewRows() {
  const rows = [];
  state.games.forEach(game => {
    game.turnoverEvents.forEach(ev => {
      if (ev.turnoverType) return;
      // A turnover auto-created from a missed shot marked out of bounds isn't a live-ball giveaway
      // -- none of Bad Pass/Lost Handle/Stripped/etc actually describe "the rebound went out of
      // bounds," so those never enter this queue at all rather than needing an Other on every one.
      if (ev.missEventId) return;
      if (turnoverTypeReviewPlayer && ev.playerId !== turnoverTypeReviewPlayer) return;
      if (turnoverTypeSkipped.has(ev.id)) return;
      rows.push({ game, ev });
    });
  });
  return rows.sort((a, b) => (a.game.date || "").localeCompare(b.game.date || "") || (a.ev.videoTime || 0) - (b.ev.videoTime || 0));
}

function renderTurnoverTypeReview() {
  const wrap = document.getElementById("turnoverTypeReview");
  if (!wrap) return;
  const all = computeTurnoverTypeReviewRows();
  const shown = all.slice(0, turnoverTypeReviewLimit);
  const inMode = new Set();
  state.games.forEach(g => g.turnoverEvents.forEach(ev => { if (!ev.turnoverType && !ev.missEventId && !turnoverTypeSkipped.has(ev.id)) inMode.add(ev.playerId); }));
  const playerOptions = state.players.filter(p => inMode.has(p.id) || p.id === turnoverTypeReviewPlayer)
    .map(p => `<option value="${escapeHtml(p.id)}"${p.id === turnoverTypeReviewPlayer ? " selected" : ""}>${escapeHtml(p.name)}</option>`).join("");
  const controls = `<div class="button-row" style="margin:0 0 8px;gap:10px;align-items:center">
      <label>Player <select data-tov-review-player><option value="">Everyone</option>${playerOptions}</select></label>
    </div>`;
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `${controls}
  ${all.length === 0 ? '<p class="empty-state">Every turnover has a type.</p>' : `<p class="hint turnover-type-review-summary" style="margin-top:0"></p>
  <ul class="player-tips-list">${shown.map(({ game, ev }) => {
    const player = state.players.find(p => p.id === ev.playerId);
    const opponent = state.players.find(p => p.id === ev.opponentId);
    const hasTime = ev.videoTime !== null && ev.videoTime !== undefined;
    const watchLinks = watchFilmLinksHtml(hasTime ? [{ id: game.id, date: game.date, videoTime: ev.videoTime }] : []);
    return `<li data-event-id="${escapeHtml(ev.id)}">
      <span>${player ? playerLink(player.id, player.name) : "?"}${opponent ? ` · forced by ${escapeHtml(opponent.name)}` : ""} (${escapeHtml(formatDateDisplay(game.date))})${watchLinks}</span>
      <div class="button-row" style="margin-top:4px">
        ${turnoverTypeButtonsHtml(null, "mark-turnover-type")}
        <button type="button" class="icon-btn" data-skip-turnover-type="${escapeHtml(ev.id)}">Skip</button>
      </div>
    </li>`;
  }).join("")}</ul>
  ${all.length > shown.length ? '<button type="button" class="secondary-btn" data-turnover-type-more="1">Show more</button>' : ""}`}`;
  wireWatchFilmButtons(wrap);

  wrap.querySelector("[data-tov-review-player]").addEventListener("change", e => { turnoverTypeReviewPlayer = e.target.value; turnoverTypeReviewLimit = TURNOVER_TYPE_REVIEW_PAGE; renderTurnoverTypeReview(); });
  if (all.length === 0) return;

  const summaryEl = wrap.querySelector(".turnover-type-review-summary");
  const updateSummary = () => {
    const left = computeTurnoverTypeReviewRows().length;
    summaryEl.textContent = `${left} turnovers still without a type.`;
  };
  updateSummary();
  const dropRow = eventId => {
    wrap.querySelector(`li[data-event-id="${eventId}"]`)?.remove();
    updateSummary();
    if (wrap.querySelectorAll("li").length === 0) renderTurnoverTypeReview();
  };
  wrap.querySelectorAll("li").forEach(li => {
    const eventId = li.dataset.eventId;
    li.querySelectorAll("[data-mark-turnover-type]").forEach(btn => {
      btn.addEventListener("click", () => {
        const ev = state.games.flatMap(g => g.turnoverEvents).find(e => e.id === eventId);
        if (!ev) return;
        ev.turnoverType = btn.dataset.markTurnoverType;
        saveState();
        dropRow(eventId);
      });
    });
    li.querySelector("[data-skip-turnover-type]").addEventListener("click", () => {
      turnoverTypeSkipped.add(eventId);
      dropRow(eventId);
    });
  });
  const moreBtn = wrap.querySelector("[data-turnover-type-more]");
  if (moreBtn) moreBtn.addEventListener("click", () => { turnoverTypeReviewLimit += TURNOVER_TYPE_REVIEW_PAGE; renderTurnoverTypeReview(); });
}

const SHOT_REVIEW_PAGE = 20;

let shotReviewLimit = SHOT_REVIEW_PAGE;

let shotReviewPlayer = "";

const shotReviewSkipped = new Set();

let shotReviewShowSkipped = false;

function shotReviewNeeds(ev) {
  if (ev.points !== 2 && ev.points !== 3) return { contest: false, passer: false };
  return {
    contest: (ev.defenderIds || []).length > 0 && !ev.contestLevel,
    passer: ev.made === false && ev.passerId === null
  };
}

function computeShotReviewRows() {
  const rows = [];
  state.games.forEach(game => {
    game.scoringEvents.forEach(ev => {
      const needs = shotReviewNeeds(ev);
      if (!needs.contest && !needs.passer) return;
      if (shotReviewPlayer && ev.scorerId !== shotReviewPlayer) return;
      if (!shotReviewShowSkipped && shotReviewSkipped.has(ev.id)) return;
      rows.push({ game, ev });
    });
  });
  return rows.sort((a, b) => (a.game.date || "").localeCompare(b.game.date || "") || (a.ev.videoTime || 0) - (b.ev.videoTime || 0));
}

function gameTeammatesOf(game, playerId) {
  const side = game.teamA.includes(playerId) ? game.teamA : game.teamB;
  return side.filter(id => id !== playerId).map(id => state.players.find(p => p.id === id)).filter(Boolean);
}

function shotReviewNeedsHtml(game, ev) {
  const needs = shotReviewNeeds(ev);
  const teammates = gameTeammatesOf(game, ev.scorerId);
  return `${needs.contest ? `<div class="button-row shot-review-need" style="margin-top:4px;align-items:center">
        <span class="stat-label">Contest</span>${contestLevelButtonsHtml(null, "mark-contest-level")}
      </div>` : ""}${needs.passer ? `<div class="button-row shot-review-need" style="margin-top:4px;align-items:center">
        <span class="stat-label">Passer</span>
        <button type="button" class="secondary-btn" data-mark-passer="none">No passer</button>
        ${teammates.map(t => `<button type="button" class="secondary-btn" data-mark-passer="${escapeHtml(t.id)}">${escapeHtml(t.name)}</button>`).join("")}
      </div>` : ""}`;
}

function countSkippedShotReviewRows() {
  let n = 0;
  state.games.forEach(game => {
    game.scoringEvents.forEach(ev => {
      const needs = shotReviewNeeds(ev);
      if (!needs.contest && !needs.passer) return;
      if (shotReviewPlayer && ev.scorerId !== shotReviewPlayer) return;
      if (shotReviewSkipped.has(ev.id)) n++;
    });
  });
  return n;
}

function renderShotReview() {
  const wrap = document.getElementById("shotReview");
  if (!wrap) return;
  const all = computeShotReviewRows();
  const shown = all.slice(0, shotReviewLimit);
  const inMode = new Set();
  state.games.forEach(g => g.scoringEvents.forEach(ev => {
    const needs = shotReviewNeeds(ev);
    if ((needs.contest || needs.passer) && (shotReviewShowSkipped || !shotReviewSkipped.has(ev.id))) inMode.add(ev.scorerId);
  }));
  const playerOptions = state.players.filter(p => inMode.has(p.id) || p.id === shotReviewPlayer)
    .map(p => `<option value="${escapeHtml(p.id)}"${p.id === shotReviewPlayer ? " selected" : ""}>${escapeHtml(p.name)}</option>`).join("");
  const skippedCount = countSkippedShotReviewRows();
  const controls = `<div class="button-row shot-review-controls" style="margin:0 0 8px;gap:10px;align-items:center">
      <label>Player <select data-shot-review-player><option value="">Everyone</option>${playerOptions}</select></label>
      ${skippedCount > 0 ? `<button type="button" class="icon-btn" data-toggle-show-skipped>${shotReviewShowSkipped ? "Hide skipped" : `Show skipped (${skippedCount})`}</button>` : ""}
    </div>`;
  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `${controls}
  ${all.length === 0 ? '<p class="empty-state">Every contested shot has a level, and every miss has a passer reviewed.</p>' : `<p class="hint shot-review-summary" style="margin-top:0"></p>
  <ul class="player-tips-list">${shown.map(({ game, ev }) => {
    const scorer = state.players.find(p => p.id === ev.scorerId);
    const hasTime = ev.videoTime !== null && ev.videoTime !== undefined;
    const watchLinks = watchFilmLinksHtml(hasTime ? [{ id: game.id, date: game.date, videoTime: ev.videoTime }] : []);
    const guarded = (ev.defenderIds || []).length > 0 ? `guarded by ${defenderNames(ev.defenderIds)}` : "no defender/open";
    const isSkipped = shotReviewSkipped.has(ev.id);
    const skipBtn = isSkipped
      ? `<button type="button" class="icon-btn" data-unskip-shot-review="${escapeHtml(ev.id)}">Unskip</button>`
      : `<button type="button" class="icon-btn" data-skip-shot-review="${escapeHtml(ev.id)}">Skip</button>`;
    return `<li data-event-id="${escapeHtml(ev.id)}">
      <span>${scorer ? playerLink(scorer.id, scorer.name) : "?"}: ${ev.made !== false ? "Make" : "Miss"} (${ev.points}pt, ${guarded}, ${escapeHtml(formatDateDisplay(game.date))})${isSkipped ? " · skipped" : ""}${watchLinks}</span>
      <div class="shot-review-needs">${shotReviewNeedsHtml(game, ev)}</div>
      <div class="button-row" style="margin-top:4px">${skipBtn}</div>
    </li>`;
  }).join("")}</ul>
  ${all.length > shown.length ? '<button type="button" class="secondary-btn" data-shot-review-more="1">Show more</button>' : ""}`}`;
  wireWatchFilmButtons(wrap);

  wrap.querySelector("[data-shot-review-player]").addEventListener("change", e => { shotReviewPlayer = e.target.value; shotReviewLimit = SHOT_REVIEW_PAGE; renderShotReview(); });
  const toggleSkippedBtn = wrap.querySelector("[data-toggle-show-skipped]");
  if (toggleSkippedBtn) toggleSkippedBtn.addEventListener("click", () => { shotReviewShowSkipped = !shotReviewShowSkipped; shotReviewLimit = SHOT_REVIEW_PAGE; renderShotReview(); });
  if (all.length === 0) return;

  const summaryEl = wrap.querySelector(".shot-review-summary");
  const updateSummary = () => {
    const left = computeShotReviewRows().length;
    summaryEl.textContent = shotReviewShowSkipped
      ? `${left} shots shown, including previously skipped ones.`
      : `${left} shots still need a contest level and/or a passer.`;
  };
  updateSummary();
  const updateSkipToggle = () => {
    const n = countSkippedShotReviewRows();
    const controlsRow = wrap.querySelector(".shot-review-controls");
    let btn = controlsRow.querySelector("[data-toggle-show-skipped]");
    if (n === 0) { btn?.remove(); return; }
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.className = "icon-btn";
      btn.dataset.toggleShowSkipped = "1";
      btn.addEventListener("click", () => { shotReviewShowSkipped = !shotReviewShowSkipped; shotReviewLimit = SHOT_REVIEW_PAGE; renderShotReview(); });
      controlsRow.appendChild(btn);
    }
    btn.textContent = shotReviewShowSkipped ? "Hide skipped" : `Show skipped (${n})`;
  };
  const dropRow = eventId => {
    wrap.querySelector(`li[data-event-id="${eventId}"]`)?.remove();
    updateSummary();
    updateSkipToggle();
    if (wrap.querySelectorAll("li").length === 0) renderShotReview();
  };
  const wireRowButtons = (li, game, ev) => {
    li.querySelectorAll("[data-mark-contest-level]").forEach(btn => {
      btn.addEventListener("click", () => {
        ev.contestLevel = btn.dataset.markContestLevel;
        saveState();
        refreshRow(li, game, ev);
      });
    });
    li.querySelectorAll("[data-mark-passer]").forEach(btn => {
      btn.addEventListener("click", () => {
        ev.passerId = btn.dataset.markPasser;
        saveState();
        refreshRow(li, game, ev);
      });
    });
  };
  const refreshRow = (li, game, ev) => {
    const needs = shotReviewNeeds(ev);
    if (!needs.contest && !needs.passer) { dropRow(ev.id); return; }
    // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
    li.querySelector(".shot-review-needs").innerHTML = shotReviewNeedsHtml(game, ev);
    wireRowButtons(li, game, ev);
    updateSummary();
  };
  wrap.querySelectorAll("li").forEach(li => {
    const eventId = li.dataset.eventId;
    const row = shown.find(r => r.ev.id === eventId);
    if (!row) return;
    wireRowButtons(li, row.game, row.ev);
    li.querySelector("[data-skip-shot-review]")?.addEventListener("click", () => {
      shotReviewSkipped.add(eventId);
      dropRow(eventId);
    });
    li.querySelector("[data-unskip-shot-review]")?.addEventListener("click", () => {
      shotReviewSkipped.delete(eventId);
      renderShotReview();
    });
  });
  const moreBtn = wrap.querySelector("[data-shot-review-more]");
  if (moreBtn) moreBtn.addEventListener("click", () => { shotReviewLimit += SHOT_REVIEW_PAGE; renderShotReview(); });
}

const sameMomentDismissed = new Set();

function parseVideoTimeInput(text) {
  const t = String(text || "").trim();
  if (!t) return null;
  const m = t.match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const secs = (m[1] ? parseInt(m[1], 10) * 60 : 0) + parseFloat(m[2]);
  return Number.isFinite(secs) ? secs : null;
}

function computeSameMomentGroups() {
  const groups = [];
  state.games.forEach(game => {
    const byTime = new Map();
    game.scoringEvents.forEach(ev => {
      if (ev.points !== 2 && ev.points !== 3) return;
      if (ev.videoTime === null || ev.videoTime === undefined) return;
      const k = ev.videoTime.toFixed(3);
      if (!byTime.has(k)) byTime.set(k, []);
      byTime.get(k).push(ev);
    });
    byTime.forEach((evs, k) => {
      if (evs.length < 2) return;
      const id = game.id + "@" + k;
      if (sameMomentDismissed.has(id)) return;
      groups.push({ id, game, time: evs[0].videoTime, evs });
    });
  });
  return groups.sort((a, b) => (a.game.date || "").localeCompare(b.game.date || "") || a.time - b.time);
}

function renderSameMomentReview() {
  const wrap = document.getElementById("sameMomentReview");
  if (!wrap) return;
  const groups = computeSameMomentGroups();
  if (groups.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No two shots share a video time.</p>';
    return;
  }
  const nameOf = id => (state.players.find(p => p.id === id) || {}).name || "?";
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `<p class="hint shot-type-review-summary" style="margin-top:0">${groups.length} moment${groups.length === 1 ? "" : "s"} with more than one shot.</p>
  <ul class="player-tips-list">${groups.map(g => {
    const later = g.evs.find(e => g.evs.some(o => o !== e && o.rebounderId === e.scorerId)) || g.evs[g.evs.length - 1];
    const line = g.evs.map(e => `${escapeHtml(nameOf(e.scorerId))} ${e.made !== false ? "made" : "missed"} a ${e.points}pt`).join(", then ");
    return `<li data-group="${escapeHtml(g.id)}">
      <span>${escapeHtml(formatDateDisplay(g.game.date))} at ${escapeHtml(formatVideoTime(g.time))}: ${line}</span>
      ${watchFilmLinksHtml([{ id: g.game.id, date: g.game.date, videoTime: Math.max(0, g.time - 3) }])}
      <div class="button-row" style="margin-top:4px;gap:8px;align-items:center">
        <label>New time for ${escapeHtml(nameOf(later.scorerId))}'s shot <input type="text" data-new-time size="7" placeholder="m:ss"></label>
        <button type="button" class="secondary-btn" data-save-time="${escapeHtml(later.id)}">Set time</button>
        <button type="button" class="icon-btn" data-same-ok="1">Same moment is right</button>
      </div>
    </li>`;
  }).join("")}</ul>`;
  wireWatchFilmButtons(wrap);
  wrap.querySelectorAll("li").forEach(li => {
    const gid = li.dataset.group;
    li.querySelector("[data-same-ok]").addEventListener("click", () => { sameMomentDismissed.add(gid); renderSameMomentReview(); });
    const btn = li.querySelector("[data-save-time]");
    btn.addEventListener("click", () => {
      const secs = parseVideoTimeInput(li.querySelector("[data-new-time]").value);
      if (secs === null) { alert("Enter the time as m:ss (for example 17:24) or as seconds."); return; }
      const ev = state.games.flatMap(x => x.scoringEvents).find(e => e.id === btn.dataset.saveTime);
      if (!ev) return;
      ev.videoTime = secs;
      saveState();
      renderSameMomentReview();
    });
  });
}

function computeReboundBattleCandidates() {
  const rows = [];
  state.games.forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (ev.made !== false || !ev.rebounderId || ev.turnoverEventId) return;
      if ((ev.reboundContesterIds || []).length > 0 || ev.reboundNoContest) return;
      rows.push({ game, ev });
    });
  });
  return rows.sort((a, b) => (a.game.date || "").localeCompare(b.game.date || ""));
}

function renderReboundBattleReview() {
  const wrap = document.getElementById("reboundBattleReview");
  if (!wrap) return;
  const rows = computeReboundBattleCandidates();
  if (rows.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No untagged rebounds left to review this session.</p>';
    return;
  }
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `<p class="hint rebound-battle-review-summary" style="margin-top:0">${rows.length} rebound${rows.length === 1 ? "" : "s"} still untagged.</p>
  <ul class="player-tips-list">${rows.map(({ game, ev }) => {
    const scorer = state.players.find(p => p.id === ev.scorerId);
    const rebounder = state.players.find(p => p.id === ev.rebounderId);
    const hasTime = ev.videoTime !== null && ev.videoTime !== undefined;
    const watchLinks = watchFilmLinksHtml(hasTime ? [{ id: game.id, date: game.date, videoTime: ev.videoTime }] : []);
    const scorerTeam = game.teamA.includes(ev.scorerId) ? game.teamA : game.teamB;
    const opponentTeam = game.teamA.includes(ev.scorerId) ? game.teamB : game.teamA;
    const rebounderOnScorerSide = scorerTeam.includes(ev.rebounderId);
    const contesterIds = rebounderOnScorerSide ? opponentTeam : scorerTeam;
    const contesters = contesterIds.map(id => state.players.find(p => p.id === id)).filter(Boolean);
    const kind = rebounderOnScorerSide ? "OREB" : "DREB";
    return `<li data-event-id="${escapeHtml(ev.id)}">
      <span>${scorer ? playerLink(scorer.id, scorer.name) : "?"} miss, ${kind} by ${rebounder ? playerLink(rebounder.id, rebounder.name) : "?"} (${escapeHtml(formatDateDisplay(game.date))})${watchLinks}</span>
      <div class="button-row" style="margin-top:4px">
        ${contesters.map(c => `<button type="button" class="secondary-btn" data-tag-contester="${escapeHtml(ev.id)}" data-contester-id="${escapeHtml(c.id)}">${escapeHtml(c.name)} contested</button>`).join("")}
        <button type="button" class="secondary-btn" data-no-contest="${escapeHtml(ev.id)}">No contest</button>
        <button type="button" class="secondary-btn" data-skip-contester="${escapeHtml(ev.id)}">Skip (unclear)</button>
      </div>
    </li>`;
  }).join("")}</ul>`;
  wireWatchFilmButtons(wrap);

  const summaryEl = wrap.querySelector(".rebound-battle-review-summary");
  const listEl = wrap.querySelector("ul");
  const removeRow = eventId => {
    listEl.querySelector(`li[data-event-id="${eventId}"]`)?.remove();
    const left = listEl.querySelectorAll("li").length;
    if (left === 0) {
      listEl.remove();
      summaryEl.textContent = "";
      if (!wrap.querySelector(".rebound-battle-review-done-msg")) {
        const doneMsg = document.createElement("p");
        doneMsg.className = "empty-state rebound-battle-review-done-msg";
        doneMsg.textContent = "No untagged rebounds left to review this session.";
        wrap.appendChild(doneMsg);
      }
    } else {
      summaryEl.textContent = `${left} rebound${left === 1 ? "" : "s"} still untagged.`;
    }
  };
  wrap.querySelectorAll("[data-tag-contester]").forEach(btn => {
    btn.addEventListener("click", () => {
      const ev = state.games.flatMap(g => g.scoringEvents).find(e => e.id === btn.dataset.tagContester);
      if (!ev) return;
      ev.reboundContesterIds = [btn.dataset.contesterId];
      saveState();
      removeRow(btn.dataset.tagContester);
    });
  });
  wrap.querySelectorAll("[data-no-contest]").forEach(btn => {
    btn.addEventListener("click", () => {
      const ev = state.games.flatMap(g => g.scoringEvents).find(e => e.id === btn.dataset.noContest);
      if (!ev) return;
      ev.reboundNoContest = true;
      saveState();
      removeRow(btn.dataset.noContest);
    });
  });
  wrap.querySelectorAll("[data-skip-contester]").forEach(btn => {
    btn.addEventListener("click", () => removeRow(btn.dataset.skipContester));
  });
}

function renderStoppedEarlyReview() {
  const wrap = document.getElementById("stoppedEarlyReview");
  if (!wrap) return;
  const games = state.games
    .filter(g => g.scoringEvents.length > 0)
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  if (games.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No reviewed games yet.</p>';
    return;
  }
  // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
  wrap.innerHTML = `<ul class="player-tips-list">${games.map(game => {
    const scoreA = teamScore(game, game.teamA);
    const scoreB = teamScore(game, game.teamB);
    const teamANames = game.teamA.map(id => state.players.find(p => p.id === id)?.name).filter(Boolean).join(", ") || "Team A";
    const teamBNames = game.teamB.map(id => state.players.find(p => p.id === id)?.name).filter(Boolean).join(", ") || "Team B";
    const times = game.scoringEvents.map(ev => ev.videoTime).filter(t => typeof t === "number");
    const lastPlay = times.length ? Math.max(...times) : null; // where a cut-short game shows itself
    return `<li data-game-id="${escapeHtml(game.id)}" style="display:block">
      <span>${escapeHtml(formatDateDisplay(game.date))}: ${escapeHtml(teamANames)} ${scoreA} - ${scoreB} ${escapeHtml(teamBNames)}</span>
      ${lastPlay === null ? "" : watchFilmLinksHtml([{ id: game.id, date: game.date, videoTime: Math.max(0, lastPlay - 10) }])}
      <div class="button-row" style="margin-top:4px">
        <button type="button" class="secondary-btn${game.stoppedEarly ? " selected" : ""}" data-toggle-stopped-early-review="${escapeHtml(game.id)}">${game.stoppedEarly ? `${icon("stop")} Stopped early` : "Mark as stopped early"}</button>
      </div>
    </li>`;
  }).join("")}</ul>`;
  wireWatchFilmButtons(wrap);
  wrap.querySelectorAll("[data-toggle-stopped-early-review]").forEach(btn => {
    btn.addEventListener("click", () => {
      const game = state.games.find(g => g.id === btn.dataset.toggleStoppedEarlyReview);
      if (!game) return;
      game.stoppedEarly = !game.stoppedEarly;
      saveState();
      btn.classList.toggle("selected", game.stoppedEarly);
      // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
      btn.innerHTML = game.stoppedEarly ? `${icon("stop")} Stopped early` : "Mark as stopped early";
    });
  });
}

function renderBackfillShotLocations() {
  const wrap = document.getElementById("backfillShotLocations");
  if (!wrap) return;
  const gamesWithShots = state.games
    .map(game => {
      const allFg = game.scoringEvents.filter(ev => ev.points === 2 || ev.points === 3);
      const missing = allFg.filter(ev => !ev.shotLocation);
      return { game, shots: backfillShowMarked ? allFg : missing, missingCount: missing.length };
    })
    .filter(({ shots }) => shots.length > 0)
    .sort((a, b) => (a.game.date || "").localeCompare(b.game.date || ""));

  const totalMissing = gamesWithShots.reduce((sum, { missingCount }) => sum + missingCount, 0);
  const toggleHtml = `<label class="hint" style="display:flex;align-items:center;gap:6px;margin:0 0 10px">
    <input type="checkbox" id="backfillShowMarkedToggle" ${backfillShowMarked ? "checked" : ""}>
    Show already-marked shots too (to fix a mistaken one)
  </label>`;

  if (gamesWithShots.length === 0) {
    // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
    wrap.innerHTML = toggleHtml + '<p class="empty-state">Every field goal has a shot location. Nothing to backfill.</p>';
    wrap.querySelector("#backfillShowMarkedToggle").addEventListener("change", e => {
      backfillShowMarked = e.target.checked;
      renderBackfillShotLocations();
    });
    return;
  }

  // security-ok: markup is built in this function from escaped text, numbers and ids; no raw user text is added here
  wrap.innerHTML = toggleHtml +
    `<p class="hint backfill-summary" style="margin-top:0">${totalMissing} shot${totalMissing === 1 ? "" : "s"} still missing a location.</p><div id="backfillUndoToast"></div>`;
  wrap.querySelector("#backfillShowMarkedToggle").addEventListener("change", e => {
    backfillShowMarked = e.target.checked;
    renderBackfillShotLocations();
  });
  const summaryEl = wrap.querySelector(".backfill-summary");

  gamesWithShots.forEach(({ game, shots }) => {
    const groupEl = document.createElement("div");
    groupEl.className = "backfill-game-group";
    groupEl.innerHTML = `<h4>${escapeHtml(formatDateDisplay(game.date))}</h4><div class="backfill-video-wrap"><p class="hint" style="margin:0">Loading video…</p></div>`;
    const videoWrap = groupEl.querySelector(".backfill-video-wrap");

    const rowsEl = document.createElement("div");
    rowsEl.className = "backfill-shot-rows";
    shots.forEach(ev => {
      const scorer = state.players.find(p => p.id === ev.scorerId);
      const hasTime = ev.videoTime !== null && ev.videoTime !== undefined;
      const row = document.createElement("div");
      row.className = ev.shotLocation ? "backfill-shot-row backfill-shot-row-marked" : "backfill-shot-row";
      // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
      row.innerHTML = `
        <div class="backfill-shot-label">
          ${scorer ? playerLink(scorer.id, scorer.name) : "?"}: ${ev.made !== false ? "Make" : "Miss"} (${ev.points}pt)
        </div>
        <button type="button" class="secondary-btn" data-watch="1" ${hasTime ? "" : "disabled"}>${icon("play")} Watch</button>
        ${renderShotChartBaseSvg("data-shot-chart")}
      `;
      setShotChartDot(row.querySelector("[data-shot-chart]"), ev.shotLocation);
      row.querySelector("[data-watch]").addEventListener("click", () => {
        const video = videoWrap.querySelector("video");
        if (!video || !hasTime) return;
        video.currentTime = ev.videoTime;
        video.play();
      });
      row.querySelector("[data-shot-chart]").addEventListener("click", e => {
        const rect = e.currentTarget.getBoundingClientRect();
        const previousLocation = ev.shotLocation;
        const xFrac = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
        const yFrac = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
        // Flipped rendering (hoop at the bottom) — invert back to the stored convention.
        ev.shotLocation = { x: xFrac, y: 100 - yFrac };
        saveState();
        // Order matters: show the toast (which needs #backfillUndoToast intact) before doing
        // any cleanup that might otherwise be tempted to wipe the whole panel.
        showBackfillUndoToast(scorer ? scorer.name : "?", game, ev.id, previousLocation);

        if (backfillShowMarked) {
          // The row stays either way in this mode — just redraw its dot.
          setShotChartDot(e.currentTarget, ev.shotLocation);
          row.classList.add("backfill-shot-row-marked");
          if (!previousLocation) {
            const left = Math.max(0, parseInt(summaryEl.textContent, 10) - 1);
            summaryEl.textContent = `${left} shot${left === 1 ? "" : "s"} still missing a location.`;
          }
          return;
        }
        row.remove();
        if (!rowsEl.querySelector(".backfill-shot-row")) groupEl.remove();
        const left = Math.max(0, parseInt(summaryEl.textContent, 10) - 1);
        if (left <= 0) {
          summaryEl.textContent = "";
          if (!wrap.querySelector(".backfill-done-msg")) {
            const doneMsg = document.createElement("p");
            doneMsg.className = "empty-state backfill-done-msg";
            doneMsg.textContent = "Every field goal has a shot location. Nothing to backfill.";
            wrap.appendChild(doneMsg);
          }
        } else {
          summaryEl.textContent = `${left} shot${left === 1 ? "" : "s"} still missing a location.`;
        }
      });
      rowsEl.appendChild(row);
    });
    groupEl.appendChild(rowsEl);
    wrap.appendChild(groupEl);
    // Only load the video once the group is actually attached to the live DOM — otherwise a
    // cached blob URL resolves synchronously, before appendChild above has run, and the
    // `videoWrap.isConnected` guard in loadBackfillVideo silently bails, leaving "Loading
    // video…" stuck forever. An uncached load only surfaced this by accident: the IndexedDB
    // round-trip is slow enough that the DOM always catches up first.
    loadBackfillVideo(game, videoWrap);
  });
}

function computeFlaggedShotMismatches() {
  const flagged = [];
  state.games.forEach(game => {
    game.scoringEvents.forEach(ev => {
      if (!ev.shotLocation || (ev.points !== 2 && ev.points !== 3)) return;
      const zone = ev.shotLocation.y >= 60 ? 3 : 2;
      if (zone !== ev.points) flagged.push({ game, ev });
    });
  });
  return flagged;
}

let flaggedUndoTimer = null;

function showFlaggedUndoToast(playerName, game, eventId, previousLocation) {
  const toast = document.getElementById("flaggedShotUndoToast");
  if (!toast) return;
  clearTimeout(flaggedUndoTimer);
  toast.innerHTML = `<span class="hint" style="margin:0">Location updated for ${escapeHtml(playerName)}'s shot.</span> <button type="button" class="icon-btn" data-undo-location="1">Undo</button>`;
  toast.querySelector("[data-undo-location]").addEventListener("click", () => {
    const ev = game.scoringEvents.find(e => e.id === eventId);
    if (ev) ev.shotLocation = previousLocation;
    saveState();
    clearTimeout(flaggedUndoTimer);
    renderFlaggedShotMismatches();
  });
  flaggedUndoTimer = setTimeout(() => { toast.innerHTML = ""; }, 8000);
}

function renderFlaggedShotMismatches() {
  const wrap = document.getElementById("flaggedShotMismatches");
  if (!wrap) return;
  const flagged = computeFlaggedShotMismatches();
  const byGame = {};
  flagged.forEach(({ game, ev }) => {
    (byGame[game.id] = byGame[game.id] || { game, shots: [] }).shots.push(ev);
  });
  const groups = Object.values(byGame).sort((a, b) => (a.game.date || "").localeCompare(b.game.date || ""));

  if (groups.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No flagged shots. Every marked 2PT/3PT location agrees with its point value.</p>';
    return;
  }

  // security-ok: interpolations are numbers, ids, class names and renderers that escape their own text
  wrap.innerHTML = `<p class="hint flagged-summary" style="margin-top:0">${flagged.length} shot${flagged.length === 1 ? "" : "s"} flagged.</p><div id="flaggedShotUndoToast"></div>`;
  const summaryEl = wrap.querySelector(".flagged-summary");

  groups.forEach(({ game, shots }) => {
    const groupEl = document.createElement("div");
    groupEl.className = "backfill-game-group";
    groupEl.innerHTML = `<h4>${escapeHtml(formatDateDisplay(game.date))}</h4><div class="backfill-video-wrap"><p class="hint" style="margin:0">Loading video…</p></div>`;
    const videoWrap = groupEl.querySelector(".backfill-video-wrap");

    const rowsEl = document.createElement("div");
    rowsEl.className = "backfill-shot-rows";
    shots.forEach(ev => {
      const scorer = state.players.find(p => p.id === ev.scorerId);
      const hasTime = ev.videoTime !== null && ev.videoTime !== undefined;
      const zoneLabel = ev.shotLocation.y >= 60 ? "3PT range" : "2PT range";
      const row = document.createElement("div");
      row.className = "backfill-shot-row backfill-shot-row-marked";
      // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
      row.innerHTML = `
        <div class="backfill-shot-label">
          ${scorer ? playerLink(scorer.id, scorer.name) : "?"}: picked ${ev.points}pt, marked at ${icon("pin")} ${zoneLabel}
        </div>
        <button type="button" class="secondary-btn" data-watch="1" ${hasTime ? "" : "disabled"}>${icon("play")} Watch</button>
        ${renderShotChartBaseSvg("data-shot-chart")}
      `;
      setShotChartDot(row.querySelector("[data-shot-chart]"), ev.shotLocation);
      row.querySelector("[data-watch]").addEventListener("click", () => {
        const video = videoWrap.querySelector("video");
        if (!video || !hasTime) return;
        video.currentTime = ev.videoTime;
        video.play();
      });
      row.querySelector("[data-shot-chart]").addEventListener("click", e => {
        const rect = e.currentTarget.getBoundingClientRect();
        const previousLocation = ev.shotLocation;
        const xFrac = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
        const yFrac = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
        ev.shotLocation = { x: xFrac, y: 100 - yFrac };
        saveState();
        showFlaggedUndoToast(scorer ? scorer.name : "?", game, ev.id, previousLocation);

        const stillFlagged = (ev.shotLocation.y >= 60 ? 3 : 2) !== ev.points;
        if (stillFlagged) {
          setShotChartDot(e.currentTarget, ev.shotLocation);
          return;
        }
        row.remove();
        if (!rowsEl.querySelector(".backfill-shot-row")) groupEl.remove();
        const left = Math.max(0, parseInt(summaryEl.textContent, 10) - 1);
        if (left <= 0) {
          summaryEl.textContent = "";
          if (!wrap.querySelector(".flagged-done-msg")) {
            const doneMsg = document.createElement("p");
            doneMsg.className = "empty-state flagged-done-msg";
            doneMsg.textContent = "No flagged shots. Every marked 2PT/3PT location agrees with its point value.";
            wrap.appendChild(doneMsg);
          }
        } else {
          summaryEl.textContent = `${left} shot${left === 1 ? "" : "s"} flagged.`;
        }
      });
      rowsEl.appendChild(row);
    });
    groupEl.appendChild(rowsEl);
    wrap.appendChild(groupEl);
    loadBackfillVideo(game, videoWrap);
  });
}

function renderBrokenVideoLinks() {
  const wrap = document.getElementById("brokenVideoLinks");
  if (!wrap) return;
  const broken = state.games
    .filter(g => g.masterVideoId && !state.masterVideos.some(m => m.id === g.masterVideoId))
    .sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  if (broken.length === 0) {
    wrap.innerHTML = '<p class="empty-state">No broken session video links found.</p>';
    return;
  }
  const table = document.createElement("table");
  table.className = "matchup-table";
  table.innerHTML = `<thead><tr><th>Game</th><th>Broken reference</th><th></th></tr></thead><tbody></tbody>`;
  const body = table.querySelector("tbody");
  broken.forEach(game => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${escapeHtml(formatDateDisplay(game.date))}</td><td><code>${escapeHtml(game.masterVideoId)}</code></td>`;
    const tdBtn = document.createElement("td");
    const fixBtn = document.createElement("button");
    fixBtn.type = "button";
    fixBtn.className = "secondary-btn";
    fixBtn.textContent = "Open in Stat Entry to fix";
    fixBtn.addEventListener("click", () => openGame(game.id));
    tdBtn.appendChild(fixBtn);
    tr.appendChild(tdBtn);
    body.appendChild(tr);
  });
  wrap.innerHTML = "";
  wrap.appendChild(table);
}

function renderMasterVideoList() {
  const body = document.getElementById("masterVideoListBody");
  if (!body) return;
  body.innerHTML = "";
  if (state.masterVideos.length === 0) {
    body.innerHTML = '<tr><td colspan="3" class="empty-state">No session videos uploaded yet.</td></tr>';
    return;
  }
  state.masterVideos.forEach(m => {
    const usedByCount = state.games.filter(g => g.masterVideoId === m.id).length;
    const tr = document.createElement("tr");
    const fileNameHint = m.fileName ? ` <span class="hint" style="margin:0">(${escapeHtml(m.fileName)})</span>` : "";
    // security-ok: every name, note and label here goes through escapeHtml or playerLink; the rest are numbers, ids and renderers that escape
    tr.innerHTML = `<td>${escapeHtml(m.name)}${fileNameHint}</td><td>${usedByCount} game${usedByCount === 1 ? "" : "s"}</td>`;
    const tdBtn = document.createElement("td");
    const delBtn = document.createElement("button");
    delBtn.className = "icon-btn";
    delBtn.textContent = "Remove";
    delBtn.addEventListener("click", async () => {
      if (!confirm(`Remove "${m.name}"? This clears it from ${usedByCount} game${usedByCount === 1 ? "" : "s"} using it.`)) return;
      state.games.forEach(g => {
        if (g.masterVideoId === m.id) { g.masterVideoId = null; g.videoStart = 0; }
      });
      state.masterVideos = state.masterVideos.filter(mv => mv.id !== m.id);
      if (masterVideoBlobUrls[m.id]) {
        URL.revokeObjectURL(masterVideoBlobUrls[m.id]);
        delete masterVideoBlobUrls[m.id];
      }
      await deleteVideoFile(m.id);
      saveState();
      renderMasterVideoList();
      renderGames();
    });
    tdBtn.appendChild(delBtn);
    tr.appendChild(tdBtn);
    body.appendChild(tr);
  });
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function playerLink(id, name, showAvatar = true) {
  const player = showAvatar ? state.players.find(p => p.id === id) : null;
  const avatar = player ? renderPlayerAvatar(player, "small") : "";
  return `<button type="button" class="icon-btn player-name-link" data-player-link="${escapeHtml(id)}">${avatar}${escapeHtml(name)}</button>`;
}

const POOL_DATA_SNAPSHOT_KEY = "poolDataSnapshot";

function computePoolDataDigest() {
  // Always the latest season's cards (the header picker may be showing an older season).
  if (typeof POOLEAN_SEASONS === "undefined" || typeof POOLEAN_SEASON_LIST === "undefined") return null;
  const latest = String(POOLEAN_SEASON_LIST[POOLEAN_SEASON_LIST.length - 1]);
  const latestCards = POOLEAN_SEASONS[latest].cards;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(POOL_DATA_SNAPSHOT_KEY) || "null"); } catch (e) { saved = null; }
  try { localStorage.setItem(POOL_DATA_SNAPSHOT_KEY, JSON.stringify({ season: latest, cards: latestCards })); } catch (e) { /* storage full/blocked: digest just won't have a next-time comparison */ }
  if (!saved) return null; // first time this browser's seen real data at all -- nothing to compare against
  // Snapshots saved before seasons existed are a bare cards object from the 2026 season.
  const savedSeason = saved.season ? String(saved.season) : "2026";
  const previous = saved.season ? saved.cards : saved;
  if (savedSeason !== latest) return [{ newSeason: latest }];
  const changes = [];
  Object.entries(latestCards).forEach(([slug, now]) => {
    const before = previous[slug];
    if (!before) { changes.push({ slug, isNew: true }); return; }
    const gpDelta = now.parties - before.parties;
    const gamesDelta = (now.w + now.l) - (before.w + before.l);
    const powerDelta = now.powerPct - before.powerPct;
    const crownsDelta = now.crowns - before.crowns;
    if (gpDelta || gamesDelta || powerDelta || crownsDelta) changes.push({ slug, gpDelta, gamesDelta, powerDelta, crownsDelta });
  });
  return changes.length > 0 ? changes : null;
}

const __playerText = (id, name) => escapeHtml(name);
function __withDisplay(cols, fns) { return cols.map((c, i) => (fns[i] ? { ...c, display: fns[i] } : c)); }
export const TABLE_PANELS = [
  (() => {
    const oppFgCell = r => r.realContested === null
    ? `Not enough contested volume yet<br><span class="hint" style="margin:0">was ${formatPct(r.oppFgPct)} any-tag</span>`
    : `${formatPct(r.realContested.fgPct)}<br><span class="hint" style="margin:0">${fmtCount(r.realContested.made)}/${fmtCount(r.realContested.attempts)} medium/heavy · was ${formatPct(r.oppFgPct)} any-tag</span>`;
    return { section: "style", order: 52, fn: "renderDefensiveLoadPanel", title: "Defensive Load", bodyId: "defensiveLoadPanelBody", headerId: "defensiveLoadPanelHeaderRow",
    columns: __withDisplay(DEFENSIVE_LOAD_COLUMNS, [(r) => `<button type="button" class="icon-btn defload-player-btn" data-player-id="${escapeHtml(r.player.id)}" style="padding:0;font-weight:700;color:var(--accent)">${escapeHtml(r.player.name)}</button>`, (r) => `${r.load.toFixed(2)}x`, (r) => `${oppFgCell(r)}`, (r) => `${r.defRtg.toFixed(1)}`, (r) => `${r.pointsAllowedUnderExpected === null ? "—" : `${r.pointsAllowedUnderExpected >= 0 ? "+" : ""}${r.pointsAllowedUnderExpected.toFixed(1)}`}`, (r) => `${gotBeatText(r.gotBeat)}`, (r) => `${escapeHtml(r.sentence)}`]),
    rows: () => (computeDefensiveLoadPanelRows()),
    sort: { key: "load", dir: "desc" },
    empty: () => `Nobody has enough tagged defensive volume yet (needs ${DEFENSIVE_LOAD_MIN_SHARE}+ expected tagged possessions across enough games).`,
    extra: [] };
  })(),
  { section: "style", order: 53, fn: "renderContestEngagementPanel", title: "Contest Level & Defensive Engagement", bodyId: "contestEngagementBody", headerId: "contestEngagementHeaderRow",
    columns: __withDisplay(CONTEST_ENGAGEMENT_COLUMNS, [(r) => `<button type="button" class="icon-btn" data-contest-eng-player="${escapeHtml(r.player.id)}" style="padding:0;font-weight:700;color:var(--accent)">${escapeHtml(r.player.name)}</button>`, (r) => `${r.dist.engagementRate === null ? `—<br><span class="hint" style="margin:0">needs ${CONTEST_ENGAGEMENT_MIN_TAGGED}+ tagged</span>` : formatPct(r.dist.engagementRate)}`, (r) => `${r.dist.counts.beat}`, (r) => `${r.dist.counts.light}`, (r) => `${r.dist.counts.medium}`, (r) => `${r.dist.counts.heavy}`, (r) => `${r.realContested === null ? "—" : formatPct(r.realContested.fgPct)}`]),
    rows: () => (computeContestEngagementRows()),
    sort: { key: "engagement", dir: "desc" },
    empty: () => `Nobody has a tagged defensive assignment with a contest level yet.`,
    extra: [{"id":"contestLevelSanityCheck","tag":"div","cls":"shot-selection-legend"}] },
  { section: "style", order: 54, fn: "renderShooterQualityDefPanel", title: "Shooter-Quality-Adjusted Defense", bodyId: "shooterQualityDefBody", headerId: "shooterQualityDefHeaderRow",
    columns: __withDisplay(SHOOTER_QUALITY_DEF_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.adj.n}`, (r) => `${formatPct(r.adj.shooterQualityFaced)}`, (r) => `${formatPct(r.adj.realContestedFgPct)}`, (r) => `${r.adj.defenseAboveExpected >= 0 ? "+" : ""}${r.adj.defenseAboveExpected.toFixed(1)}`, (r) => `${gotBeatText(r.gotBeat)}`]),
    rows: () => (computeShooterQualityDefRows()),
    sort: { key: "dae", dir: "desc" },
    empty: () => `Nobody has enough real-contested defensive volume yet.`,
    extra: [{"id":"shooterQualityGateStatus","tag":"p","cls":"hint"}] },
  { section: "style", order: 55, fn: "renderDefenderQualityOffPanel", title: "Defender-Quality-Adjusted Offense", bodyId: "defenderQualityOffBody", headerId: "defenderQualityOffHeaderRow",
    columns: __withDisplay(DEFENDER_QUALITY_OFF_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.adj.n}`, (r) => `${formatPct(r.adj.ownFgPct)}`, (r) => `${formatPct(r.adj.defenderQualityFaced)}`, (r) => `${r.adj.offenseAboveExpected >= 0 ? "+" : ""}${r.adj.offenseAboveExpected.toFixed(1)}`]),
    rows: () => (computeDefenderQualityOffRows()),
    sort: { key: "oae", dir: "desc" },
    empty: () => `Nobody has enough real-contested offensive volume yet.`,
    extra: [{"id":"defenderQualityGateStatus","tag":"p","cls":"hint"}] },
  { section: "situational", order: 48, fn: "renderCloseGameShootingPanel", title: "Close-Game Shooting", bodyId: "closeGameShootingBody", headerId: "closeGameShootingHeaderRow",
    columns: __withDisplay(CLOSE_GAME_SHOOTING_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.gp}`, (r) => `${r.attempts}`, (r) => `${formatPct(r.ts)}`]),
    rows: () => (computeCloseGameShooting()),
    sort: { key: "ts", dir: "desc" },
    empty: () => `No games decided by ${clutchMarginThreshold()} points or fewer yet.`,
    extra: [] },
  { section: "situational", order: 49, fn: "renderCloseGameDefensePanel", title: "Close-Game Defense", bodyId: "closeGameDefenseBody", headerId: "closeGameDefenseHeaderRow",
    columns: __withDisplay(CLOSE_GAME_DEFENSE_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.gp}`, (r) => `${r.attempts}`, (r) => `${formatPct(r.oppFgPct)}`]),
    rows: () => (computeCloseGameDefense()),
    sort: { key: "oppfg", dir: "asc" },
    empty: () => `No games decided by ${clutchMarginThreshold()} points or fewer yet.`,
    extra: [] },
  { section: "shooting", order: 20, fn: "renderWideOpenShootingPanel", title: "Wide-Open Shooting", bodyId: "wideOpenBody", headerId: "wideOpenHeaderRow",
    columns: __withDisplay(WIDE_OPEN_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.wideOpenFga}`, (r) => `${r.beatFga}`, (r) => `${formatPct(r.share)}`, (r) => `${formatPct(r.ts)}`]),
    rows: () => (computeWideOpenShooting()),
    sort: { key: "ts", dir: "desc" },
    empty: () => `No wide-open field goals yet.`,
    extra: [] },
  { section: "matchups", order: 33, fn: "renderTeammateContextPanel", title: "Teammate Context", bodyId: "teammateContextBody", headerId: "teammateContextHeaderRow",
    columns: __withDisplay(TEAMMATE_CONTEXT_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.gp}`, (r) => `${r.offRatingPer25.toFixed(1)}`, (r) => `${r.teammateQuality !== null ? r.teammateQuality.toFixed(1) : "—"}`, (r) => `${r.offMatchupDifficulty !== null ? r.offMatchupDifficulty.toFixed(1) : "—"}`, (r) => `${r.defMatchupDifficulty !== null ? r.defMatchupDifficulty.toFixed(1) : "—"}`, (r) => `${r.assistedPct !== null ? formatPct(r.assistedPct) : "—"}`, (r) => `${r.avgAssisterQuality !== null ? r.avgAssisterQuality.toFixed(1) : "—"}`]),
    rows: () => (computeTeammateContext()),
    sort: { key: "teammateQuality", dir: "desc" },
    empty: () => `No games with players yet.`,
    extra: [] },
  { section: "shooting", order: 21, fn: "renderShotMakingAddedPanel", title: "Shot-Making Added (xPTS)", bodyId: "shotMakingAddedBody", headerId: "shotMakingAddedHeaderRow",
    columns: __withDisplay(SHOT_MAKING_ADDED_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.sma.attempts}`, (r) => `${r.sma.actualPts}`, (r) => `${r.sma.xpts.toFixed(1)}`, (r) => `${r.sma.added >= 0 ? "+" : ""}${r.sma.added.toFixed(1)}`, (r) => `${r.sma.addedPerAttempt >= 0 ? "+" : ""}${r.sma.addedPerAttempt.toFixed(2)}`]),
    rows: () => (computeShotMakingAddedRows()),
    sort: { key: "addedper", dir: "desc" },
    empty: () => `Nobody has ${SHOT_MAKING_ADDED_MIN_FGA}+ qualifying field goal attempts yet.`,
    extra: [] },
  { section: "situational", order: 37, fn: "renderPointsOffTakeawaysPanel", title: "Points off Takeaways", bodyId: "pointsOffTakeawaysBody", headerId: "pointsOffTakeawaysHeaderRow",
    columns: __withDisplay(POINTS_OFF_TAKEAWAYS_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.pointsOffTakeaways.takeaways}`, (r) => `${r.pointsOffTakeaways.pointsOff}`, (r) => `${r.pointsOffTakeaways.perTakeaway.toFixed(2)}`]),
    rows: () => (computeLeaderboard().filter(r => r.pointsOffTakeaways !== null)),
    sort: { key: "pointsoff", dir: "desc" },
    empty: () => `No steals logged yet.`,
    extra: [{"id":"pointsOffTakeawaysSummary","tag":"p","cls":"hint"}] },
  { section: "situational", order: 46, fn: "renderSecondChancePanel", title: "Second-Chance Conversion", bodyId: "secondChanceBody", headerId: "secondChanceHeaderRow",
    columns: __withDisplay(SECOND_CHANCE_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.oreb}`, (r) => `${r.converted}`, (r) => `${formatPct(pct(r.converted, r.oreb))}`]),
    rows: () => (computeSecondChanceConversions()),
    sort: { key: "oreb", dir: "desc" },
    empty: () => `No offensive rebounds logged yet.`,
    extra: [{"id":"secondChanceSummary","tag":"p","cls":"hint"}] },
  { section: "situational", order: 47, fn: "renderSecondChanceAllowedPanel", title: "Second-Chance Points Allowed", bodyId: "secondChanceAllowedBody", headerId: "secondChanceAllowedHeaderRow",
    columns: __withDisplay(SECOND_CHANCE_ALLOWED_COLUMNS, [(r) => { const thin = r.situations < REBOUND_BATTLE_MIN_CONTESTS;
const thinFlag = thin ? ` <span class="hint" style="margin:0" title="Fewer than ${REBOUND_BATTLE_MIN_CONTESTS} situations: too little data to treat as a settled number yet">(small sample)</span>` : "";
 return `${__playerText(r.player.id, r.player.name)}`; }, (r) => { const thin = r.situations < REBOUND_BATTLE_MIN_CONTESTS;
const thinFlag = thin ? ` <span class="hint" style="margin:0" title="Fewer than ${REBOUND_BATTLE_MIN_CONTESTS} situations: too little data to treat as a settled number yet">(small sample)</span>` : "";
 return `${r.situations}${thinFlag}`; }, (r) => { const thin = r.situations < REBOUND_BATTLE_MIN_CONTESTS;
const thinFlag = thin ? ` <span class="hint" style="margin:0" title="Fewer than ${REBOUND_BATTLE_MIN_CONTESTS} situations: too little data to treat as a settled number yet">(small sample)</span>` : "";
 return `${r.allowed}`; }, (r) => { const thin = r.situations < REBOUND_BATTLE_MIN_CONTESTS;
const thinFlag = thin ? ` <span class="hint" style="margin:0" title="Fewer than ${REBOUND_BATTLE_MIN_CONTESTS} situations: too little data to treat as a settled number yet">(small sample)</span>` : "";
 return `${formatPct(pct(r.allowed, r.situations))}`; }]),
    rows: () => (computeSecondChancePointsAllowed()),
    sort: { key: "rate", dir: "asc" },
    empty: () => `No real rebound-battle-losing defenders on an offensive board yet.`,
    extra: [{"id":"secondChanceAllowedSummary","tag":"p","cls":"hint"}] },
  { section: "situational", order: 36, fn: "renderOutOfBoundsPanel", title: "Out-of-Bounds Misses", bodyId: "outOfBoundsBody", headerId: "outOfBoundsHeaderRow",
    columns: __withDisplay(OUT_OF_BOUNDS_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.misses}`, (r) => `${r.oob}`, (r) => `${formatPct(pct(r.oob, r.misses))}`]),
    rows: () => (computeOutOfBoundsStats()),
    sort: { key: "misses", dir: "desc" },
    empty: () => `No missed shots logged yet.`,
    extra: [{"id":"outOfBoundsSummary","tag":"p","cls":"hint"}] },
  { section: "situational", order: 38, fn: "renderTurnoverTypeBreakdownPanel", title: "Turnover Type Breakdown", bodyId: "turnoverTypeBreakdownBody", headerId: "turnoverTypeBreakdownHeaderRow",
    columns: __withDisplay(TURNOVER_TYPE_BREAKDOWN_COLUMNS, [(r) => { const b = r.breakdown;
const mix = TURNOVER_TYPES.map(t => {
      const n = b.counts[t.key];
      return n === 0 ? "" : `<div class="shot-seg ${TURNOVER_TYPE_CSS_CLASS[t.key] || ""}" style="width:${(n / b.tagged) * 100}%" title="${escapeHtml(r.player.name)}: ${n} ${escapeHtml(t.label)}"></div>`;
    }).join("");
 return `${__playerText(r.player.id, r.player.name)}`; }, (r) => { const b = r.breakdown;
const mix = TURNOVER_TYPES.map(t => {
      const n = b.counts[t.key];
      return n === 0 ? "" : `<div class="shot-seg ${TURNOVER_TYPE_CSS_CLASS[t.key] || ""}" style="width:${(n / b.tagged) * 100}%" title="${escapeHtml(r.player.name)}: ${n} ${escapeHtml(t.label)}"></div>`;
    }).join("");
 return `${b.counts.badPass}`; }, (r) => { const b = r.breakdown;
const mix = TURNOVER_TYPES.map(t => {
      const n = b.counts[t.key];
      return n === 0 ? "" : `<div class="shot-seg ${TURNOVER_TYPE_CSS_CLASS[t.key] || ""}" style="width:${(n / b.tagged) * 100}%" title="${escapeHtml(r.player.name)}: ${n} ${escapeHtml(t.label)}"></div>`;
    }).join("");
 return `${b.counts.lostHandle}`; }, (r) => { const b = r.breakdown;
const mix = TURNOVER_TYPES.map(t => {
      const n = b.counts[t.key];
      return n === 0 ? "" : `<div class="shot-seg ${TURNOVER_TYPE_CSS_CLASS[t.key] || ""}" style="width:${(n / b.tagged) * 100}%" title="${escapeHtml(r.player.name)}: ${n} ${escapeHtml(t.label)}"></div>`;
    }).join("");
 return `${b.counts.stripped}`; }, (r) => { const b = r.breakdown;
const mix = TURNOVER_TYPES.map(t => {
      const n = b.counts[t.key];
      return n === 0 ? "" : `<div class="shot-seg ${TURNOVER_TYPE_CSS_CLASS[t.key] || ""}" style="width:${(n / b.tagged) * 100}%" title="${escapeHtml(r.player.name)}: ${n} ${escapeHtml(t.label)}"></div>`;
    }).join("");
 return `${b.counts.decisionError}`; }, (r) => { const b = r.breakdown;
const mix = TURNOVER_TYPES.map(t => {
      const n = b.counts[t.key];
      return n === 0 ? "" : `<div class="shot-seg ${TURNOVER_TYPE_CSS_CLASS[t.key] || ""}" style="width:${(n / b.tagged) * 100}%" title="${escapeHtml(r.player.name)}: ${n} ${escapeHtml(t.label)}"></div>`;
    }).join("");
 return `${b.tagged}`; }, (r) => { const b = r.breakdown;
const mix = TURNOVER_TYPES.map(t => {
      const n = b.counts[t.key];
      return n === 0 ? "" : `<div class="shot-seg ${TURNOVER_TYPE_CSS_CLASS[t.key] || ""}" style="width:${(n / b.tagged) * 100}%" title="${escapeHtml(r.player.name)}: ${n} ${escapeHtml(t.label)}"></div>`;
    }).join("");
 return `${b.selfInflictedPct === null ? "—" : formatPct(b.selfInflictedPct)}`; }, (r) => { const b = r.breakdown;
const mix = TURNOVER_TYPES.map(t => {
      const n = b.counts[t.key];
      return n === 0 ? "" : `<div class="shot-seg ${TURNOVER_TYPE_CSS_CLASS[t.key] || ""}" style="width:${(n / b.tagged) * 100}%" title="${escapeHtml(r.player.name)}: ${n} ${escapeHtml(t.label)}"></div>`;
    }).join("");
 return `<div class="shot-selection-bar">${mix}</div>`; }]),
    rows: () => (computeTurnoverTypeBreakdownRows()),
    sort: { key: "selfinflicted", dir: "desc" },
    empty: () => `No live-ball turnovers with a type tagged yet (Export, Review Turnover Types).`,
    extra: [{"id":"turnoverTypeLegend","tag":"div","cls":"shot-selection-legend"},{"id":"turnoverTypeBreakdownSummary","tag":"p","cls":"hint"}] },
  { section: "situational", order: 39, fn: "renderTovRecomputedPanel", title: "TOV Recomputed", bodyId: "tovRecomputedBody", headerId: "tovRecomputedHeaderRow",
    columns: __withDisplay(TOV_RECOMPUTED_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.totals.tov}`, (r) => `${r.tovSplit.liveBall}`, (r) => `${r.tovSplit.shotBased}`, (r) => `${r.oldTovPct === null ? "—" : formatPct(r.oldTovPct)}`, (r) => `${r.tovPct === null ? "—" : formatPct(r.tovPct)}`]),
    rows: () => (computeTovRecomputedRows()),
    sort: { key: "newpct", dir: "desc" },
    empty: () => `No turnovers logged yet.`,
    extra: [] },
  { section: "situational", order: 41, fn: "renderTurnoverTypeMixPanel", title: "Turnover Type Mix", bodyId: "turnoverTypeMixBody", headerId: "turnoverTypeMixHeaderRow",
    columns: __withDisplay(TURNOVER_TYPE_MIX_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${formatPct(pct(r.breakdown.counts.badPass, r.breakdown.tagged))}`, (r) => `${formatPct(pct(r.breakdown.counts.lostHandle, r.breakdown.tagged))}`, (r) => `${formatPct(pct(r.breakdown.counts.stripped, r.breakdown.tagged))}`, (r) => `${formatPct(pct(r.breakdown.counts.decisionError, r.breakdown.tagged))}`]),
    rows: () => (computeTurnoverTypeBreakdownRows()),
    sort: { key: "player", dir: "asc" },
    empty: () => `No live-ball turnovers with a type tagged yet.`,
    extra: [{"id":"turnoverTypeMixSummary","tag":"p","cls":"hint"}] },
  { section: "situational", order: 42, fn: "renderForcedTurnoverCreditPanel", title: "Forced Turnover Credit", bodyId: "forcedTurnoverCreditBody", headerId: "forcedTurnoverCreditHeaderRow",
    columns: __withDisplay(FORCED_TURNOVER_CREDIT_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.credit.strips}`, (r) => `${r.credit.stripsPer25.toFixed(2)}`]),
    rows: () => (computeForcedTurnoverCreditRows()),
    sort: { key: "strips", dir: "desc" },
    empty: () => `No strips with a defender credited yet.`,
    extra: [{"id":"forcedTurnoverCreditSummary","tag":"p","cls":"hint"}] },
  { section: "situational", order: 43, fn: "renderTurnoverVsShotTypePanel", title: "Turnover Type vs. Shot Type", bodyId: "turnoverVsShotTypeBody", headerId: "turnoverVsShotTypeHeaderRow",
    columns: __withDisplay(TURNOVER_VS_SHOT_TYPE_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.cross.duringSelfCreation}`, (r) => `${r.cross.otherwise}`]),
    rows: () => (computeTurnoverVsShotTypeRows()),
    sort: { key: "during", dir: "desc" },
    empty: () => `Nobody has ${TURNOVER_TYPE_MIN_TAGGED}+ tagged live-ball turnovers yet.`,
    extra: [{"id":"turnoverVsShotTypeSummary","tag":"p","cls":"hint"}] },
  { section: "situational", order: 45, fn: "renderSelfCreationFullPanel", title: "Self-Creation Full Accounting", bodyId: "selfCreationFullBody", headerId: "selfCreationFullHeaderRow",
    columns: __withDisplay(SELF_CREATION_FULL_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.full.selfCreatedFga}`, (r) => `${r.full.selfCreatedTov}`, (r) => `${r.full.possessions}`, (r) => `${formatPct(r.full.successRate)}`, (r) => `${r.full.ptsPerPossession.toFixed(2)}`]),
    rows: () => (computeSelfCreationFullRows()),
    sort: { key: "poss", dir: "desc" },
    empty: () => `Nobody has ${SELF_CREATION_FULL_MIN}+ self-creation possessions yet.`,
    extra: [] },
  { section: "matchups", order: 30, fn: "renderOppAdjReboundPanel", title: "Opportunity-Adjusted Rebounding", bodyId: "oppAdjReboundBody", headerId: "oppAdjReboundHeaderRow",
    columns: __withDisplay(OPP_ADJ_REBOUND_COLUMNS, [(r) => `${__playerText(r.player.id, r.player.name)}`, (r) => `${r.adj.totalReb}`, (r) => `${r.adj.opportunities}`, (r) => `${formatPct(r.adj.rate)}`, (r) => `${r.adj.rawRpg.toFixed(1)}`]),
    rows: () => (computeOppAdjReboundRows()),
    sort: { key: "rate", dir: "desc" },
    empty: () => `Nobody has ${OPP_ADJ_REBOUND_MIN}+ rebound opportunities yet.`,
    extra: [] }
];


export const MOUNT_PANELS = [
  { title: "Player Comparison", section: "comparison", order: 1, html: "\r\n      <div class=\"compare-controls\">\r\n        <select id=\"comparePlayer1Select\"></select>\r\n        <span>vs.</span>\r\n        <select id=\"comparePlayer2Select\"></select>\r\n      </div>\r\n      <div id=\"playerComparisonResult\" class=\"table-scroll\"></div>\r\n    ", render: () => { renderPlayerComparisonSelects(); renderPlayerComparison(); }, wires: [{ id: "comparePlayer1Select", evt: "change", handler: renderPlayerComparison }, { id: "comparePlayer2Select", evt: "change", handler: renderPlayerComparison }] },
  { title: "Awards vs. Stats", section: "comparison", order: 2, html: "\r\n        <div id=\"awardsVsStats\" class=\"awards-grid\"></div>\r\n      ", render: () => { renderAwardsVsStats(); }, wires: [] },
  { title: "Power Ranking vs. Performance", section: "comparison", order: 3, html: "\r\n        <div id=\"powerRankingVsPerformance\"></div>\r\n      ", render: () => { renderPowerRankingVsPerformance(); }, wires: [] },
  { title: "Two-Way Quadrant", section: "comparison", order: 4, html: "\r\n        <div id=\"quadrantChart\"></div>\r\n      ", render: () => { renderQuadrantChart(); }, wires: [] },
  { title: "Volume vs. Efficiency", section: "comparison", order: 5, html: "\r\n        <div id=\"volumeEfficiencyChart\"></div>\r\n      ", render: () => { renderVolumeEfficiencyChart(); }, wires: [] },
  { title: "TS% by Shot Distance", section: "comparison", order: 6, html: "\r\n        <div id=\"leagueTsByZoneChart\"></div>\r\n      ", render: () => { renderLeagueTsByZoneChart(); }, wires: [] },
  { title: "League TS% Over Time", section: "comparison", order: 7, html: "\r\n        <div id=\"leagueTsChart\"></div>\r\n      ", render: () => { renderLeagueTsChart(); }, wires: [] },
  { title: "League Shot Heatmap", section: "comparison", order: 8, html: "\r\n        <div id=\"leagueHeatmap\"></div>\r\n      ", render: () => { renderLeagueHeatmap(); }, wires: [] },
  { title: "Two-Way/G Rank Over the Season", section: "comparison", order: 9, html: "\r\n        <div id=\"twoWayRankChart\"></div>\r\n      ", render: () => { renderTwoWayRankChart(); }, wires: [] },
  { title: "Closed Seasons in This App (League)", section: "comparison", order: 10, html: "\r\n        <select id=\"leagueSeasonSelect\" style=\"margin-bottom:10px\"></select>\r\n        <div class=\"table-scroll\">\r\n          <div id=\"leagueSeasonStandings\"></div>\r\n        </div>\r\n      ", render: () => { renderLeagueSeasonSelect(); renderLeagueSeasonStandings(); }, wires: [{ id: "leagueSeasonSelect", evt: "change", handler: renderLeagueSeasonStandings }] },
  { title: "Consistency", section: "comparison", order: 11, html: "\r\n        <div class=\"table-scroll\">\r\n          <div id=\"consistencyStandings\"></div>\r\n        </div>\r\n      ", render: () => { renderConsistencyStandings(); }, wires: [] },
  { title: "Shot Distance", section: "shooting", order: 12, html: "\r\n      <div class=\"shot-selection-legend\">\r\n        <span class=\"legend-item\"><span class=\"legend-swatch shot-seg-close\"></span>Close</span>\r\n        <span class=\"legend-item\"><span class=\"legend-swatch shot-seg-mid\"></span>Midrange</span>\r\n        <span class=\"legend-item\"><span class=\"legend-swatch shot-seg-line\"></span>3PT Line</span>\r\n        <span class=\"legend-item\"><span class=\"legend-swatch shot-seg-deep\"></span>3PT Deep</span>\r\n      </div>\r\n      <div class=\"table-scroll\">\r\n        <table class=\"matchup-table\" id=\"shotZoneTable\">\r\n          <thead><tr id=\"shotZoneHeaderRow\"></tr></thead>\r\n          <tbody id=\"shotZoneBody\"></tbody>\r\n        </table>\r\n      </div>\r\n    ", render: () => { renderShotZonePanel(); }, wires: [] },
  { title: "Defensive Shot Distance", section: "shooting", order: 13, html: "\r\n      <div class=\"table-scroll\">\r\n        <table class=\"matchup-table\" id=\"defensiveShotZoneTable\">\r\n          <thead><tr id=\"defensiveShotZoneHeaderRow\"></tr></thead>\r\n          <tbody id=\"defensiveShotZoneBody\"></tbody>\r\n        </table>\r\n      </div>\r\n    ", render: () => { renderDefensiveShotZonePanel(); }, wires: [] },
  { title: "Shot Type Efficiency", section: "shooting", order: 14, html: "\r\n      <div id=\"shotTypePanel\"></div>\r\n    ", render: () => { renderShotTypePanel(); }, wires: [] },
  { title: "Deep Shot Check", section: "shooting", order: 15, html: "\r\n      <div id=\"deepShotCheckPanel\"></div>\r\n    ", render: () => { renderDeepShotCheckPanel(); }, wires: [] },
  { title: "Is the Move Working?", section: "shooting", order: 16, html: "\r\n      <div id=\"moveCheckPanel\"></div>\r\n    ", render: () => { renderMoveCheckPanel(); }, wires: [] },
  { title: "Shot Types: Open vs. Contested", section: "shooting", order: 17, html: "\r\n      <div id=\"shotTypeContestPanel\"></div>\r\n    ", render: () => { renderShotTypeContestPanel(); }, wires: [] },
  { title: "Calibrated Thresholds", section: "shooting", order: 18, html: "\r\n      <div id=\"calibrationPanel\"></div>\r\n    ", render: () => { renderCalibrationPanel(); }, wires: [] },
  { title: "Shooting & Wins by Direction", section: "shooting", order: 19, html: "\r\n      <div id=\"leagueDirectionSplits\"></div>\r\n    ", render: () => { renderLeagueDirectionSplits(); }, wires: [] },
  { title: "Shot-Making Added, Cumulative Over the Season", section: "shooting", order: 22, html: "\r\n      <div id=\"shotMakingAddedChart\"></div>\r\n    ", render: () => { renderShotMakingAddedChart(); }, wires: [] },
  { title: "Rivalries", section: "matchups", order: 23, html: "\r\n      <div id=\"rivalriesPanel\"></div>\r\n    ", render: () => { renderRivalries(); }, wires: [] },
  { title: "Head to Head", section: "matchups", order: 24, html: "\r\n      <div id=\"realHeadToHead\"></div>\r\n    ", render: () => { renderRealHeadToHead(); }, wires: [] },
  { title: "Real Rivalry Matrix", section: "matchups", order: 25, html: "\r\n      <div id=\"realRivalryMatrix\"></div>\r\n    ", render: () => { renderRealRivalryMatrix(); }, wires: [] },
  { title: "Head-to-Head Matchup Grid", section: "matchups", order: 26, html: "\r\n      <div id=\"matchupGrid\"></div>\r\n    ", render: () => { renderMatchupGrid(); }, wires: [] },
  { title: "Passing Chemistry: Pair Detail", section: "matchups", order: 27, html: "\r\n      <div class=\"compare-controls\">\r\n        <select id=\"chemistryPlayer1Select\"></select>\r\n        <span>&amp;</span>\r\n        <select id=\"chemistryPlayer2Select\"></select>\r\n      </div>\r\n      <div id=\"passingChemistryPairResult\" class=\"table-scroll\"></div>\r\n    ", render: () => { renderPassingChemistrySelects(); renderPassingChemistryPair(); }, wires: [{ id: "chemistryPlayer1Select", evt: "change", handler: renderPassingChemistryPair }, { id: "chemistryPlayer2Select", evt: "change", handler: renderPassingChemistryPair }] },
  { title: "League Passing Chemistry Grid", section: "matchups", order: 28, html: "\r\n      <div id=\"passingChemistryGrid\"></div>\r\n    ", render: () => { renderPassingChemistryGrid(); }, wires: [] },
  { title: "Rebound Battle Record", section: "matchups", order: 29, html: "\r\n      <div class=\"table-scroll\">\r\n        <table class=\"matchup-table\" id=\"reboundBattleRecordTable\">\r\n          <thead><tr id=\"reboundBattleRecordHeaderRow\"></tr></thead>\r\n          <tbody id=\"reboundBattleRecordBody\"></tbody>\r\n        </table>\r\n      </div>\r\n    ", render: () => { renderReboundBattleRecordPanel(); }, wires: [] },
  { title: "Rebound Battle Head-to-Head", section: "matchups", order: 31, html: "\r\n      <div id=\"reboundBattleGrid\"></div>\r\n    ", render: () => { renderReboundBattleGridPanel(); }, wires: [] },
  { title: "Teammate Lift Matrix", section: "matchups", order: 32, html: "\r\n      <div id=\"teammateLiftMatrix\"></div>\r\n    ", render: () => { renderTeammateLiftMatrix(); }, wires: [] },
  { title: "Assist Connections", section: "matchups", order: 34, html: "\r\n        <div class=\"table-scroll\">\r\n          <table class=\"matchup-table\" id=\"assistSynergyTable\">\r\n            <thead><tr><th>Passer</th><th>Scorer</th><th>Assists</th></tr></thead>\r\n            <tbody id=\"assistSynergyBody\"></tbody>\r\n          </table>\r\n        </div>\r\n      ", render: () => { renderAssistSynergy(); }, wires: [] },
  { title: "Comeback Tracker", section: "situational", order: 35, html: "\r\n      <div id=\"comebackTracker\"></div>\r\n    ", render: () => { renderComebackTracker(); }, wires: [] },
  { title: "Self-Inflicted vs. Forced Turnover Rate", section: "situational", order: 40, html: "\r\n      <p class=\"hint\" id=\"selfInflictedVsForcedSummary\" style=\"margin-top:0\"></p>\r\n      <div id=\"selfInflictedVsForcedChart\"></div>\r\n    ", render: () => { renderSelfInflictedVsForcedChart(); }, wires: [] },
  { title: "Turnover Type Over Time", section: "situational", order: 44, html: "\r\n      <p class=\"hint\" id=\"turnoverTypeOverSeasonGate\" style=\"margin-top:0\"></p>\r\n      <div id=\"turnoverTypeOverSeasonChart\"></div>\r\n    ", render: () => { renderTurnoverTypeOverSeasonChart(); }, wires: [] },
  { title: "Game-Winning Buckets", section: "situational", order: 50, html: "\r\n      <div class=\"table-scroll\">\r\n        <table class=\"matchup-table\" id=\"gameWinningBucketsTable\">\r\n          <thead><tr><th>Player</th><th>Game-Winning Buckets</th></tr></thead>\r\n          <tbody id=\"gameWinningBucketsBody\"></tbody>\r\n        </table>\r\n      </div>\r\n    ", render: () => { renderGameWinningBucketsPanel(); }, wires: [] },
  { title: "Stat Strengths", section: "style", order: 51, html: "\r\n      <div id=\"playStyleClusters\"></div>\r\n    ", render: () => { renderPlayStyleClusters(); }, wires: [] },
  { title: "Win Shares Model (beta)", section: "style", order: 56, html: "\r\n      <div id=\"winSharesModelPanel\"></div>\r\n    ", render: () => { renderWinSharesModelPanel(); }, wires: [] },
  { title: "Season Timeline", section: "media", order: 57, html: "\r\n      <div id=\"seasonTimeline\"></div>\r\n    ", render: () => { renderSeasonTimeline(); }, wires: [] },
  { title: "Season Recap", section: "media", order: 58, html: "\r\n      <div id=\"seasonRecap\"></div>\r\n    ", render: () => { renderSeasonRecap(); }, wires: [] },
  { title: "Award Race", section: "media", order: 59, html: "\r\n      <div id=\"awardRace\"></div>\r\n    ", render: () => { renderAwardRace(); }, wires: [] },
  { title: "Trophy Case", section: "media", order: 60, html: "\r\n      <div id=\"trophyCase\"></div>\r\n    ", render: () => { renderTrophyCase(); }, wires: [] },
  { title: "Iron Man", section: "media", order: 61, html: "\r\n      <div id=\"ironManPanel\"></div>\r\n    ", render: () => { renderIronMan(); }, wires: [] },
  { title: "Upset Tracker", section: "media", order: 62, html: "\r\n      <div id=\"upsetTracker\"></div>\r\n    ", render: () => { renderUpsetTracker(); }, wires: [] },
  { title: "Party Recap", section: "media", order: 63, html: "\r\n      <div class=\"balance-controls\" style=\"margin-bottom:10px\">\r\n        <select id=\"partyRecapSelect\" aria-label=\"Party night\"></select>\r\n        <button type=\"button\" class=\"secondary-btn\" id=\"downloadPartyRecapBtn\">Download Image</button>\r\n        <button type=\"button\" class=\"secondary-btn\" id=\"copyPartyRecapBtn\">Copy Recap Text</button>\r\n        <span class=\"hint\" id=\"partyRecapCopyStatus\" style=\"margin:0\" aria-live=\"polite\"></span>\r\n      </div>\r\n      <div id=\"partyRecap\"></div>\r\n    ", render: () => { renderPartyRecap(); }, wires: [] },
  { title: "Best & Worst Individual Games", section: "media", order: 64, html: "\r\n      <div id=\"individualGamePerformances\"></div>\r\n    ", render: () => { renderIndividualGamePerformances(); }, wires: [] },
  { title: "Play Search", section: "media", order: 65, html: "\r\n      <div class=\"balance-controls\" style=\"margin-bottom:10px\">\r\n        <select id=\"playSearchPlayerSelect\" aria-label=\"Player\"></select>\r\n        <select id=\"playSearchTypeSelect\" aria-label=\"Play type\"></select>\r\n        <select id=\"playSearchShotTypeSelect\" aria-label=\"Shot type\"></select>\r\n        <select id=\"playSearchDefenderSelect\" aria-label=\"Defender\"></select>\r\n      </div>\r\n      <p class=\"hint\" id=\"playSearchSummary\" style=\"margin:0 0 10px\"></p>\r\n      <div class=\"table-scroll\">\r\n        <table class=\"matchup-table\">\r\n          <thead><tr><th class=\"sticky-col\">Player</th><th>Date</th><th>Play</th><th>Detail</th><th></th></tr></thead>\r\n          <tbody id=\"playSearchBody\"></tbody>\r\n        </table>\r\n      </div>\r\n    ", render: () => { renderPlaySearch(); }, wires: [] },
  { title: "Highlights & Lowlights (League)", section: "media", order: 66, html: "\r\n      <div class=\"table-scroll\">\r\n        <table class=\"matchup-table\" id=\"leagueHighlightsTable\">\r\n          <thead><tr><th>Date</th><th>Player</th><th>Type</th><th>Time</th><th>Note</th><th></th></tr></thead>\r\n          <tbody id=\"leagueHighlightsBody\"></tbody>\r\n        </table>\r\n      </div>\r\n      <div class=\"reel-export-row\">\r\n        <button type=\"button\" class=\"secondary-btn\" id=\"exportLeagueVideoBtn\" disabled><svg class=\"icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M7 3v18M3 7.5h4M3 12h18M3 16.5h4M17 3v18m0-13.5h4m-4 9h4\"/></g></svg> Combine All Clips Into One Video</button>\r\n        <button type=\"button\" class=\"secondary-btn\" id=\"cancelLeagueExportBtn\" hidden>Cancel</button>\r\n        <p class=\"hint\" id=\"leagueExportStatus\" style=\"margin:0\"></p>\r\n      </div>\r\n      <p class=\"hint\" style=\"margin:6px 0 0\">Records every clip into one video, oldest game first. Games with YouTube links are skipped. It can take a while, so keep this tab open and in front.</p>\r\n      <div id=\"leagueExportPreviewWrap\" hidden>\r\n        <video id=\"leagueExportVideo\" class=\"league-export-preview\" crossorigin=\"anonymous\" muted playsinline></video>\r\n      </div>\r\n    ", render: () => { renderLeagueHighlights(); }, wires: [{ id: "exportLeagueVideoBtn", evt: "click", handler: () => {
  exportLeagueVideo();
} }, { id: "cancelLeagueExportBtn", evt: "click", handler: () => {
  if (leagueExportState) {
    leagueExportState.cancelled = true;
    leagueExportState.resolveCancel();
  }
} }] }
];


export const PLAYER_PANELS = [
  { title: "League Rank", hint: "Where this player stands against everyone else this season, needing at least 2 games played to count. Built entirely from stats already tracked elsewhere on this page.", tag: null, open: true, section: "overview", order: 0, html: "\r\n      <div id=\"playerLeagueRank\" class=\"league-rank-grid\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerLeagueRank(pid); }, wires: [] },
  { title: "Old Site Awards", hint: "Wins and runner-up finishes from the real Poolean site's own voted awards, straight from that closed ballot. Nothing computed here; this app can't hold an election, it just shows the result.", tag: "Old site data", open: true, section: "overview", order: 1, html: "\r\n      <div id=\"playerAwardBadges\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerAwardBadges(pid); }, wires: [] },
  { title: "Power Rankings", hint: "The real site's power ranking for this player, averaged across every party they were ranked at.", tag: "Old site data", open: true, section: "overview", order: 2, html: "\r\n      <div id=\"playerPowerRanking\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerPowerRanking(pid); }, wires: [] },
  { title: "Old Site Seasons", hint: "This player's line from every season imported from the real site, with the change from the season before. Always shows every season, whichever one is picked at the top.", tag: "Old site data", open: true, section: "overview", order: 3, html: "\r\n      <div id=\"playerRealSeasons\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerRealSeasons(pid); }, wires: [] },
  { title: "Milestones", hint: "Career moments from real games: win and game counts, win streaks, #1 nights, and parties in a row. Newest first.", tag: "Old site data", open: true, section: "overview", order: 4, html: "\r\n      <div id=\"playerMilestones\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerMilestones(pid); }, wires: [] },
  { title: "Personalized Tips", hint: "This player's numbers next to the league average, shown only when something stands out: best and favorite shot zones, and defenders or scorers they do unusually well or badly against (5+ shots each). Watch film links go to the games behind it.", tag: null, open: true, section: "overview", order: 5, html: "\r\n      <div id=\"playerTips\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerTips(pid); }, wires: [] },
  { title: "Areas to Work On", hint: "Where this player is ahead of or behind a typical player in the league, one area at a time. Each area needs a minimum number of plays before it shows.", tag: null, open: true, section: "overview", order: 6, html: "\r\n      <div id=\"areasToWorkOn\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderAreasToWorkOn(pid); }, wires: [] },
  { title: "Stat Trend", hint: "Pick a stat to see it game by game, against this player's average (dashed) and the league's. The line stays faded until there are 5 games.", tag: null, open: true, section: "shooting", order: 7, html: "\r\n      <label class=\"stat-trend-picker\">Stat <select id=\"playerStatTrendSelect\"></select></label>\r\n      <p id=\"playerStatTrendNote\" class=\"hint\" style=\"margin:6px 0 10px\"></p>\r\n      <div id=\"playerStatTrend\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerStatTrend(pid); }, wires: [] },
  { title: "Resistance Faced & Shot-Making Added", hint: "How hard the shots were (Average Resistance Faced) and whether that difficulty got beaten (Shot-Making Added): two different questions, always shown together. A player facing high resistance with a modest Shot-Making Added number is a different story than one facing low resistance with the same number.", tag: null, open: true, section: "shooting", order: 8, html: "\r\n      <div id=\"playerResistanceShotMaking\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerResistanceShotMaking(pid); }, wires: [] },
  { title: "Self-Creation", hint: "Raw self-created % and the version excluding deep heaves, shown together: grabbing a loose ball and immediately heaving it up isn't the same skill as creating a real shot, and collapsing these into one number hides that gap.", tag: null, open: false, section: "shooting", order: 9, html: "\r\n      <div id=\"playerSelfCreationPanel\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerSelfCreationPanel(pid); }, wires: [] },
  { title: "Shot Types", hint: "How this player's field goals were created and how each type has gone. Efficiency only shows once a type has at least 5 tagged attempts.", tag: null, open: false, section: "shooting", order: 10, html: "\r\n      <div id=\"playerShotTypes\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerShotTypes(pid); }, wires: [] },
  { title: "Shot Arc", hint: "The shape of this player's shots, from the ones followed on film from release to the hoop. It describes how the player shoots and does not predict whether a shot goes in. Needs 8 followed shots before it shows.", tag: null, open: false, section: "shooting", order: 11, html: "\r\n      <div id=\"playerShotArc\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerShotArc(pid); }, wires: [] },
  { title: "Shot Chart", hint: "Every marked shot at its spot on the court: aqua make, crimson miss. Shape shows shot type: circle catch-and-shoot, square drive, triangle deep heave, diamond move, faint circle not tagged yet.", tag: null, open: false, section: "shooting", order: 12, html: "\r\n      <div id=\"playerShotChart\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerShotChart(pid); }, wires: [] },
  { title: "Shot Heatmap", hint: "Every marked field goal this player has taken, bucketed by court zone. Each zone is tinted against this player's own FG%: aqua above it, crimson below, the number is attempts. Only shots with a marked location are included.", tag: null, open: false, section: "shooting", order: 13, html: "\r\n      <div id=\"playerHeatmap\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerHeatmap(pid); }, wires: [] },
  { title: "Shooting by Direction", hint: "Shooting split by which hoop this player's team faced, to check whether the sun costs shots. Needs the direction set in Stat Entry and 5+ attempts per side.", tag: null, open: false, section: "shooting", order: 14, html: "\r\n      <div id=\"playerShootingByDirection\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderShootingByDirection(pid); }, wires: [] },
  { title: "Assisted By", hint: "How many of this player's made shots were set up by someone else, and how good those passers are. Free throws aren't counted.", tag: null, open: true, section: "passing", order: 15, html: "\r\n      <div id=\"playerAssistedBy\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderAssistedByPanel(pid); }, wires: [] },
  { title: "Passing Quality & Volume", hint: "Real Playmaking Volume and Weighted Pass Quality, shown together: volume alone (like the old assist count) and quality alone each tell an incomplete story. A player can be high on one and unremarkable on the other.", tag: null, open: true, section: "passing", order: 16, html: "\r\n      <div id=\"playerPassingPanel\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerPassingPanel(pid); }, wires: [] },
  { title: "Turnover Mix", hint: "What kind of turnover this player tends to commit, with Self-Inflicted % read against the league median (not league-best, same convention as Areas to Work On).", tag: null, open: true, section: "passing", order: 17, html: "\r\n      <div id=\"playerTurnoverMixPanel\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerTurnoverMixPanel(pid); }, wires: [] },
  { title: "Contest Quality & Engagement", hint: "Real Contested Opp FG% (quality) and Engagement Rate (how often that quality is even brought to bear), shown together: never one without the other. A high-quality, low-engagement defender and a high-quality, high-engagement one look identical on Opp FG% alone but mean completely different things.", tag: null, open: true, section: "defense", order: 18, html: "\r\n      <div id=\"playerContestQualityEngagement\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerContestQualityEngagement(pid); }, wires: [] },
  { title: "Defensive Heatmap", hint: "Shots this player defended, by court zone. Each zone is tinted against the opponents' overall FG%: aqua where they were held below it. Shows whether their defense holds up at every distance.", tag: null, open: true, section: "defense", order: 19, html: "\r\n      <div id=\"playerDefensiveHeatmap\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerDefensiveHeatmap(pid); }, wires: [] },
  { title: "Defensive Load", hint: "How much of the team's defending this player does: 1.0 is an even share, and above is more. Shots off a beaten defender are left out. The note beside it reads this together with their other defensive numbers, since a low share alone could mean several things.", tag: null, open: false, section: "defense", order: 20, html: "\r\n      <div id=\"defensiveLoad\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerDefensiveLoadPanel(pid); }, wires: [] },
  { title: "Notable Matchups", hint: "The biggest shooting swings involving this player, as scorer or defender, with film links. Needs 5+ shots against that opponent and a 15-point swing.", tag: null, open: true, section: "matchups", order: 21, html: "\r\n      <div id=\"playerNotableMatchups\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderNotableMatchups(pid); }, wires: [] },
  { title: "Head-to-Head: As Scorer", hint: "Shooting against each defender who has been tagged guarding this player's shots, across the season.", tag: null, open: false, section: "matchups", order: 22, html: "\r\n      <div class=\"table-scroll\">\r\n        <table class=\"matchup-table\" id=\"h2hScorerTable\">\r\n          <thead><tr id=\"h2hScorerHeaderRow\"></tr></thead>\r\n          <tbody id=\"h2hScorerBody\"></tbody>\r\n        </table>\r\n      </div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderHeadToHead(pid); }, wires: [] },
  { title: "Head-to-Head: As Defender", hint: "Shooting allowed to each scorer this player has been tagged defending, across the season.", tag: null, open: false, section: "matchups", order: 23, html: "\r\n      <div class=\"table-scroll\">\r\n        <table class=\"matchup-table\" id=\"h2hDefenderTable\">\r\n          <thead><tr id=\"h2hDefenderHeaderRow\"></tr></thead>\r\n          <tbody id=\"h2hDefenderBody\"></tbody>\r\n        </table>\r\n      </div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderHeadToHead(pid); }, wires: [] },
  { title: "Offensive Matchup Difficulty", hint: "How good the defenders guarding this player's shots have been, game by game. The dashed line is the season average.", tag: null, open: false, section: "matchups", order: 24, html: "\r\n      <div id=\"playerOffensiveMatchupDifficulty\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderOffensiveMatchupDifficultyChart(pid); }, wires: [] },
  { title: "Defensive Matchup Difficulty", hint: "How good the scorers this player guarded have been, game by game, to show whether they get the tough assignments. The dashed line is the season average.", tag: null, open: false, section: "matchups", order: 25, html: "\r\n      <div id=\"playerDefensiveMatchupDifficulty\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderDefensiveMatchupDifficultyChart(pid); }, wires: [] },
  { title: "Teammate Synergy (With/Without)", hint: "This player's numbers in games with each teammate versus without them. A dash means no games in that group yet, and a few games means it's noisy.", tag: null, open: true, section: "team", order: 26, html: "\r\n      <div class=\"table-scroll\">\r\n        <table class=\"matchup-table\" id=\"teammateSynergyTable\">\r\n          <thead><tr id=\"teammateSynergyHeaderRow\"></tr></thead>\r\n          <tbody id=\"teammateSynergyBody\"></tbody>\r\n        </table>\r\n      </div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderTeammateSynergy(pid); }, wires: [] },
  { title: "Teammate Quality", hint: "How good this player's teammates are on offense, game by game. The dashed line is the season average.", tag: null, open: false, section: "team", order: 27, html: "\r\n      <div id=\"playerTeammateQuality\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderTeammateQualityChart(pid); }, wires: [] },
  { title: "Two-Way Trend", hint: "This player's Two-Way/G game by game. The dashed line is their season average; recent games above it mean they're trending up.", tag: null, open: true, section: "trends", order: 28, html: "\r\n      <div id=\"playerTwoWayTrend\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderTwoWayTrendChart(pid); }, wires: [] },
  { title: "Flake %", hint: "Of the dates this player said they were coming (and games were played), how many they missed.", tag: null, open: false, section: "trends", order: 29, html: "\r\n      <div id=\"playerFlakeStats\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderFlakeStatsPanel(pid); }, wires: [] },
  { title: "Closed Seasons in This App", hint: "This player's final numbers from each season closed in this app (Start New Season in Export), from logged games. Real Site Seasons above has the real site's numbers. Turn on Include Past Seasons to blend them into the current numbers instead.", tag: null, open: false, section: "trends", order: 30, html: "\r\n      <label class=\"ios-switch-row\" style=\"margin-bottom:10px\">\r\n        <span>Include Past Seasons</span>\r\n        <span class=\"ios-switch\"><input type=\"checkbox\" id=\"togglePastSeasonsBtnPlayer\"><span class=\"ios-switch-track\"><span class=\"ios-switch-knob\"></span></span></span>\r\n      </label>\r\n      <div id=\"playerSeasonHistory\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderSeasonHistoryPanel(pid); }, wires: [{ id: "togglePastSeasonsBtnPlayer", evt: "change", handler: togglePastSeasonsInclusion }] },
  { title: "Real Game Record", hint: "This player's win-loss from every real game, next to the smaller set logged in detail from film in this app.", tag: "Old site data", open: false, section: "trends", order: 31, html: "\r\n      <div id=\"playerRealRecord\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerRealRecord(pid); }, wires: [] },
  { title: "Real Partners & Matchups", hint: "Best and worst teammate, and best and worst opponent, from the real Poolean site's full game history (not just what's logged in this app), needing at least 3 real games together or against to count.", tag: "Old site data", open: false, section: "trends", order: 32, html: "\r\n      <div id=\"playerRealPartners\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerRealPartners(pid); }, wires: [] },
  { title: "Streaks", hint: "Current and longest real win/losing streaks, from the real Poolean site's full game log in play order.", tag: "Old site data", open: false, section: "trends", order: 33, html: "\r\n      <div id=\"playerStreaks\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerStreaks(pid); }, wires: [] },
  { title: "Attendance Streak", hint: "Consecutive real parties attended without missing one, from the real Poolean site's full attendance history.", tag: "Old site data", open: false, section: "trends", order: 34, html: "\r\n      <div id=\"playerAttendanceStreak\"></div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerAttendanceStreak(pid); }, wires: [] },
  { title: "Game Log", hint: "Every game this player was in, most recent first.", tag: null, open: true, section: "media", order: 35, html: "\r\n      <div class=\"table-scroll\">\r\n        <table class=\"matchup-table\" id=\"playerGameLogTable\">\r\n          <thead><tr id=\"playerGameLogHeaderRow\"></tr></thead>\r\n          <tbody id=\"playerGameLogBody\"></tbody>\r\n        </table>\r\n      </div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerGameLog(pid); }, wires: [] },
  { title: "Highlights & Lowlights", hint: "Every clip tagged to this player, across all games. Tag a clip to a player from the Highlight / Lowlight Reel table in Stat Entry.", tag: null, open: false, section: "media", order: 36, html: "\r\n      <div class=\"table-scroll\">\r\n        <table class=\"matchup-table\" id=\"playerReelTable\">\r\n          <thead><tr><th>Date</th><th>Type</th><th>Time</th><th>Note</th><th></th></tr></thead>\r\n          <tbody id=\"playerReelBody\"></tbody>\r\n        </table>\r\n      </div>\r\n    ", render: (pid) => { currentPlayerId = pid; renderPlayerReel(pid); }, wires: [] }
];


export const EXPORT_PANELS = [
  { title: "Export All Data", hint: "Full dump of players, games, box scores, and matchups. Give this to your friend to integrate into the website.", tag: null, open: true, section: "exportData", order: 0, html: "\r\n          <div class=\"button-row\">\r\n            <button id=\"exportAllJsonBtn\">Download JSON</button>\r\n            <button id=\"exportBoxScoreCsvBtn\">Download Box Score CSV</button>\r\n            <button id=\"exportScoringLogCsvBtn\">Download Shot Log CSV</button>\r\n            <button id=\"exportShotLocationsCsvBtn\">Download Shot Locations CSV</button>\r\n            <button id=\"exportOtherEventsCsvBtn\">Download Other Events CSV</button>\r\n            <button id=\"exportMatchupCsvBtn\">Download Matchups CSV</button>\r\n            <button id=\"exportReelCsvBtn\">Download Highlight Reel CSV</button>\r\n            <button id=\"exportLeaderboardCsvBtn\">Download Stats CSV</button>\r\n            <button id=\"exportAssistSynergyCsvBtn\">Download Assist Connections CSV</button>\r\n            <button id=\"exportTeammateSynergyCsvBtn\">Download Teammate Synergy CSV</button>\r\n            <button id=\"exportOutOfBoundsCsvBtn\">Download Out-of-Bounds CSV</button>\r\n          </div>\r\n        ", render: () => {  }, wires: [{ id: "exportAllJsonBtn", evt: "click", handler: () => downloadBackup("pool-league-data.json") }, { id: "exportBoxScoreCsvBtn", evt: "click", handler: () => {
  const rows = [["game_id", "date", "team", "player", ...STAT_FIELDS,
    "fgm", "fga", "tpm", "tpa", "close_m", "close_a", "mid_m", "mid_a", "tp_arc_m", "tp_arc_a", "tp_deep_m", "tp_deep_a", "ftm", "fta", "efg_pct", "ts_pct", "stocks", "ast_tov",
    "pts_allowed", "opp_fg_pct", "times_beaten", "stops", "off_rating", "two_way_score"]];
  state.games.forEach(game => {
    game.stats.forEach(s => {
      const player = state.players.find(p => p.id === s.playerId);
      if (!player) return;
      const teamLabel = game.teamA.includes(s.playerId) ? "A" : game.teamB.includes(s.playerId) ? "B" : "";
      const sh = shootingStats(game, s.playerId);
      const def = gameDefenseStats(game, s.playerId);
      rows.push([
        game.id, game.date, teamLabel, player.name, ...STAT_FIELDS.map(f => s[f]),
        sh.fgm, sh.fga, sh.tpm, sh.tpa, sh.closeM, sh.closeA, sh.midM, sh.midA, sh.tpArcM, sh.tpArcA, sh.tpDeepM, sh.tpDeepA, sh.ftm, sh.fta,
        effectiveFgPct(sh.fgm, sh.tpm, sh.fga), trueShootingPct(s.pts, sh.fga, sh.fta),
        s.stl + s.blk, formatAstTov(s.ast, s.liveBallTov),
        def.ptsAllowed, def.oppFgPct, def.timesBeaten, def.stops - (def.beatMisses || 0), offensiveRating(s, sh).toFixed(1), twoWayScore(s, sh, def).toFixed(1)
      ]);
    });
  });
  download("box-scores.csv", rows.map(r => r.map(csvEscape).join(",")).join("\n"), "text/csv");
} }, { id: "exportScoringLogCsvBtn", evt: "click", handler: () => {
  const rows = [["game_id", "date", "shooter", "made", "points", "assist", "defenders", "blocked_by", "out_of_bounds_turnover", "rebounded_by", "rebound_type", "shot_x", "shot_y", "shot_band", "video_time_seconds", "video_time_mmss"]];
  state.games.forEach(game => {
    game.scoringEvents.forEach(ev => {
      const scorer = state.players.find(p => p.id === ev.scorerId);
      const assister = ev.assistId ? state.players.find(p => p.id === ev.assistId) : null;
      const blocker = ev.blockerId ? state.players.find(p => p.id === ev.blockerId) : null;
      const rebounder = ev.rebounderId ? state.players.find(p => p.id === ev.rebounderId) : null;
      const reboundType = rebounder ? (sameTeam(game, ev.scorerId, rebounder.id) ? "OREB" : "DREB") : "";
      const bandLabels = { close: "close", mid: "midrange", arc: "line", deep: "deep" };
      const band = ev.shotLocation && (ev.points === 2 || ev.points === 3) ? bandLabels[shotBand(ev.shotLocation, ev.points)] : "";
      rows.push([game.id, game.date, scorer ? scorer.name : "", ev.made !== false, ev.points, assister ? assister.name : "", defenderNames(ev.defenderIds), blocker ? blocker.name : "", !!ev.turnoverEventId, rebounder ? rebounder.name : "", reboundType, ev.shotLocation ? ev.shotLocation.x.toFixed(1) : "", ev.shotLocation ? ev.shotLocation.y.toFixed(1) : "", band, ...videoTimeCsv(ev.videoTime)]);
    });
  });
  download("shot-log.csv", rows.map(r => r.map(csvEscape).join(",")).join("\n"), "text/csv");
} }, { id: "exportShotLocationsCsvBtn", evt: "click", handler: () => {
  const rows = [["game_id", "date", "player", "team", "made", "points", "shot_x", "shot_y", "video_time_seconds", "video_time_mmss"]];
  state.games.forEach(game => {
    game.scoringEvents.filter(ev => ev.shotLocation).forEach(ev => {
      const scorer = state.players.find(p => p.id === ev.scorerId);
      const team = game.teamA.includes(ev.scorerId) ? "A" : game.teamB.includes(ev.scorerId) ? "B" : "";
      rows.push([game.id, game.date, scorer ? scorer.name : "", team, ev.made !== false, ev.points, ev.shotLocation.x.toFixed(1), ev.shotLocation.y.toFixed(1), ...videoTimeCsv(ev.videoTime)]);
    });
  });
  download("shot-locations.csv", rows.map(r => r.map(csvEscape).join(",")).join("\n"), "text/csv");
} }, { id: "exportOtherEventsCsvBtn", evt: "click", handler: () => {
  const rows = [["game_id", "date", "type", "player", "opponent", "via_steal", "video_time_seconds", "video_time_mmss"]];
  state.games.forEach(game => {
    TAGGED_STAT_CONFIG.forEach(cfg => {
      game[cfg.eventsKey].forEach(ev => {
        const player = state.players.find(p => p.id === ev.playerId);
        const opponent = ev.opponentId ? state.players.find(p => p.id === ev.opponentId) : null;
        const viaSteal = cfg.field === "tov" && !!ev.stealEventId;
        rows.push([game.id, game.date, cfg.verb, player ? player.name : "", opponent ? opponent.name : "", viaSteal, ...videoTimeCsv(ev.videoTime)]);
      });
    });
  });
  download("other-events.csv", rows.map(r => r.map(csvEscape).join(",")).join("\n"), "text/csv");
} }, { id: "exportMatchupCsvBtn", evt: "click", handler: () => {
  const rows = [["game_id", "date", "defender", "guarded_offender", "note", "video_time_seconds", "video_time_mmss"]];
  state.games.forEach(game => {
    game.matchups.forEach(m => {
      const defender = state.players.find(p => p.id === m.defenderId);
      const offender = state.players.find(p => p.id === m.offenderId);
      rows.push([game.id, game.date, defender ? defender.name : "", offender ? offender.name : "", m.note || "", ...videoTimeCsv(m.videoTime)]);
    });
  });
  download("matchups.csv", rows.map(r => r.map(csvEscape).join(",")).join("\n"), "text/csv");
} }, { id: "exportLeaderboardCsvBtn", evt: "click", handler: () => {
  const rows = [["player", "games_played", ...STAT_FIELDS,
    "fgm", "fga", "tpm", "tpa", "close_m", "close_a", "mid_m", "mid_a", "tp_arc_m", "tp_arc_a", "tp_deep_m", "tp_deep_a", "ftm", "fta", "shot_pct", "ast_pct", "oreb_pct", "dreb_pct", "treb_pct", "tov_pct", "efg_pct", "ts_pct", "stocks", "ast_tov",
    "pts_allowed", "opp_fg_pct", "times_beaten", "stops", "pts_per_25", "off_rating_per_25", "def_rating_per_25", "two_way_per_25", "reb_per_miss", "stl_per_opp_play", "ast_per_mate_fg"]];
  computeLeaderboard().forEach(r => {
    rows.push([
      r.player.name, r.gp, ...STAT_FIELDS.map(f => r.totals[f]),
      r.shooting.fgm, r.shooting.fga, r.shooting.tpm, r.shooting.tpa, r.shooting.closeM, r.shooting.closeA, r.shooting.midM, r.shooting.midA, r.shooting.tpArcM, r.shooting.tpArcA, r.shooting.tpDeepM, r.shooting.tpDeepA, r.shooting.ftm, r.shooting.fta,
      r.shotPct, r.astPct, r.orebPct, r.drebPct, r.trebPct, r.tovPct, effectiveFgPct(r.shooting.fgm, r.shooting.tpm, r.shooting.fga), trueShootingPct(r.totals.pts, r.shooting.fga, r.shooting.fta),
      r.stocks, r.astTov, r.defense.ptsAllowed,
      pct(r.defense.timesBeaten, r.defense.timesBeaten + r.defense.stops),
      r.defense.timesBeaten, r.defense.stops - (r.defense.beatMisses || 0), r.rate.pts.toFixed(1), r.offRatingPer25.toFixed(1),
      defensiveRating(r.rate, r.rateDefense).toFixed(1), r.twoWayPer25.toFixed(1),
      r.rebPerMiss, r.stlPerOppPlay, r.astPerMateFg
    ]);
  });
  download("leaderboard.csv", rows.map(r => r.map(csvEscape).join(",")).join("\n"), "text/csv");
} }, { id: "exportAssistSynergyCsvBtn", evt: "click", handler: () => {
  const rows = [["passer", "scorer", "assists"]];
  computeAssistConnections().forEach(r => {
    rows.push([r.passer.name, r.scorer.name, r.count]);
  });
  download("assist-connections.csv", rows.map(r => r.map(csvEscape).join(",")).join("\n"), "text/csv");
} }, { id: "exportTeammateSynergyCsvBtn", evt: "click", handler: () => {
  const rows = [["player", "teammate", "gp_with", "gp_without", "off_rating_per25_with", "off_rating_per25_without", "two_way_per25_with", "two_way_per25_without"]];
  state.players.forEach(p => {
    computeTeammateSynergy(p.id).forEach(r => {
      rows.push([
        p.name, r.teammate.name, r.with.gp, r.without.gp,
        r.with.gp > 0 ? r.with.offRatingPer25.toFixed(1) : "",
        r.without.gp > 0 ? r.without.offRatingPer25.toFixed(1) : "",
        r.with.gp > 0 ? r.with.twoWayPer25.toFixed(1) : "",
        r.without.gp > 0 ? r.without.twoWayPer25.toFixed(1) : ""
      ]);
    });
  });
  download("teammate-synergy.csv", rows.map(r => r.map(csvEscape).join(",")).join("\n"), "text/csv");
} }, { id: "exportOutOfBoundsCsvBtn", evt: "click", handler: () => {
  const rows = [["player", "misses", "out_of_bounds", "oob_pct"]];
  computeOutOfBoundsStats().forEach(r => {
    rows.push([r.player.name, r.misses, r.oob, pct(r.oob, r.misses) ?? ""]);
  });
  download("out-of-bounds.csv", rows.map(r => r.map(csvEscape).join(",")).join("\n"), "text/csv");
} }, { id: "exportReelCsvBtn", evt: "click", handler: () => {
  const rows = [["game_id", "date", "type", "start_seconds", "start_mmss", "end_seconds", "end_mmss", "player", "note"]];
  state.games.forEach(game => {
    (game.plays || []).forEach(play => {
      const player = play.playerId ? state.players.find(p => p.id === play.playerId) : null;
      rows.push([
        game.id, game.date, play.type,
        play.start.toFixed(1), formatTime(play.start),
        play.end.toFixed(1), formatTime(play.end),
        player ? player.name : "", play.note || ""
      ]);
    });
  });
  download("highlight-reel.csv", rows.map(r => r.map(csvEscape).join(",")).join("\n"), "text/csv");
} }] },
  { title: "Export a Single Game", hint: "", tag: null, open: true, section: "exportData", order: 1, html: "\r\n          <div class=\"inline-form\">\r\n            <select id=\"exportGameSelect\"></select>\r\n            <button id=\"exportGameJsonBtn\">Download Game JSON</button>\r\n          </div>\r\n        ", render: () => { renderExportGameSelect(); }, wires: [{ id: "exportGameJsonBtn", evt: "click", handler: () => {
  const gameId = document.getElementById("exportGameSelect").value;
  const game = state.games.find(g => g.id === gameId);
  if (!game) return;
  // A single-game export has no sibling `masterVideos` array to resolve `masterVideoId`
  // against (unlike the full "export all data" dump, where it's a top-level array) — without
  // this, fileName never actually reaches anyone reading just this one file.
  const masterVideo = game.masterVideoId ? (state.masterVideos.find(m => m.id === game.masterVideoId) || null) : null;
  download(`game-${gameId}.json`, JSON.stringify({ ...game, masterVideo }, null, 2), "application/json");
} }] },
  { title: "Backfill Shot Locations", hint: "Every field goal (2 or 3, not free throws) that's missing a shot chart location, across every game. Click a spot on the mini chart to set it, no need to reopen the game or its video. Each click saves immediately and the shot drops off this list.", tag: null, open: true, section: "review", order: 2, html: "\r\n          <div id=\"backfillShotLocations\"></div>\r\n        ", render: () => { renderBackfillShotLocations(); }, wires: [] },
  { title: "Review Possible Dunks", hint: "Close 2-point shots logged before dunks could be marked. Watch the film, then pick Dunk or Not a dunk.", tag: null, open: true, section: "review", order: 3, html: "\r\n          <div id=\"dunkReview\"></div>\r\n        ", render: () => { renderDunkReview(); }, wires: [] },
  { title: "Review Shot Types", hint: "Shots with no type yet, oldest first. Pick a player to start with, watch the clip, and pick the type. Skip hides one until you reload. The re-check views list tagged shots worth a second look.", tag: null, open: true, section: "review", order: 4, html: "\r\n          <div id=\"shotTypeReview\"></div>\r\n        ", render: () => { renderShotTypeReview(); }, wires: [] },
  { title: "Review Turnover Types", hint: "Turnovers with no type yet, oldest first: bad pass, lost handle, stripped, drive/finish error, possession/decision error, or other. Pick a player to start with, watch the clip, and pick the category. Skip hides one until you reload.", tag: null, open: true, section: "review", order: 5, html: "\r\n          <div id=\"turnoverTypeReview\"></div>\r\n        ", render: () => { renderTurnoverTypeReview(); }, wires: [] },
  { title: "Review Contests & Passers", hint: "Shots that need a contest level (light, medium, or heavy, for any shot that already has a defender tagged; no defender means no contest, so those never show up here), a passer (for misses, an assist only ever gets logged on a make, so this is the same idea for misses), or both. Pick a player to start with, watch the clip, and answer whichever's still showing. Skip sets a shot aside for now: Show skipped brings it back without reloading.", tag: null, open: true, section: "review", order: 6, html: "\r\n          <div id=\"shotReview\"></div>\r\n        ", render: () => { renderShotReview(); }, wires: [] },
  { title: "Review Shots at the Same Moment", hint: "Two shots at the exact same video time are usually a miss and its putback. Watch the film and give the putback its real time. Same moment is right hides the pair until you reload.", tag: null, open: true, section: "review", order: 7, html: "\r\n          <div id=\"sameMomentReview\"></div>\r\n        ", render: () => { renderSameMomentReview(); }, wires: [] },
  { title: "Check Against the Real Site", hint: "Each game here with a result (logged from film or scored live) is matched to the real site's game from the same night with the same teams. Games with a different winner, or with no matching real game, are listed so you can fix whichever side is wrong.", tag: "Old site data", open: true, section: "review", order: 8, html: "\r\n          <div id=\"realSiteCheck\"></div>\r\n        ", render: () => { renderRealSiteCheck(); }, wires: [] },
  { title: "Review Stopped-Early Games", hint: "Flag any game that was cut short, since a partial game throws off per-game panels like best games and power ranking comparisons. Season totals aren't affected.", tag: null, open: true, section: "review", order: 9, html: "\r\n          <div id=\"stoppedEarlyReview\"></div>\r\n        ", render: () => { renderStoppedEarlyReview(); }, wires: [] },
  { title: "Review Rebound Battles", hint: "Tag who was fighting for the rebound on each miss. One click tags one player; use Edit in the Shot Log for two. No contest means nobody was. Skip hides a row until you reload.", tag: null, open: true, section: "review", order: 10, html: "\r\n          <div id=\"reboundBattleReview\"></div>\r\n        ", render: () => { renderReboundBattleReview(); }, wires: [] },
  { title: "Flagged Shot Locations", hint: "Shots whose marked spot doesn't match their point value. Click the mini chart to move the spot. If the point value was the mistake, delete the shot and log it again in the Shot Log.", tag: null, open: true, section: "review", order: 11, html: "\r\n          <div id=\"flaggedShotMismatches\"></div>\r\n        ", render: () => { renderFlaggedShotMismatches(); }, wires: [] },
  { title: "Session Videos", hint: "Recordings uploaded once and shared across multiple games (see the Video panel in Stat Entry). Removing one here clears it from every game using it.", tag: null, open: true, section: "media", order: 12, html: "\r\n          <div class=\"table-scroll\">\r\n            <table class=\"matchup-table\">\r\n              <thead><tr><th>Name</th><th>Used by</th><th></th></tr></thead>\r\n              <tbody id=\"masterVideoListBody\"></tbody>\r\n            </table>\r\n          </div>\r\n        ", render: () => { renderMasterVideoList(); }, wires: [] },
  { title: "Broken Session Video Links", hint: "Games pointing at a session video that isn't in this browser anymore, so their video won't load. Exporting one of these games won't include its video.", tag: null, open: true, section: "media", order: 13, html: "\r\n          <div id=\"brokenVideoLinks\"></div>\r\n        ", render: () => { renderBrokenVideoLinks(); }, wires: [] },
  { title: "Shot Arc Hand-Labeling", hint: "Label the ball in shot clips to help train ball tracking. Click the ball's center on each frame (skipped frames are filled in), or No ball visible (Space). Mark Shot Start and End to trim the clip, or Not a valid shot for dunks and mixed plays. Download the labels when done.", tag: null, open: true, section: "media", order: 14, html: "\r\n          <div class=\"button-row\">\r\n            <select id=\"labelShotSelect\"><option value=\"\">Loading available shots…</option></select>\r\n            <label class=\"hint\" style=\"display:inline-flex;align-items:center;gap:4px;margin:0\">Step <input type=\"number\" id=\"labelStepSize\" value=\"3\" min=\"1\" max=\"20\" style=\"width:48px\"></label>\r\n            <button id=\"labelPrevFrameBtn\" class=\"secondary-btn\" disabled>◀ Prev</button>\r\n            <button id=\"labelNoballBtn\" class=\"secondary-btn\" disabled>No ball visible (space)</button>\r\n            <button id=\"labelNextFrameBtn\" class=\"secondary-btn\" disabled>Next ▶</button>\r\n          </div>\r\n          <div class=\"button-row\" style=\"margin-top:6px\">\r\n            <button id=\"labelMarkStartBtn\" class=\"secondary-btn\" disabled>Mark Shot Start</button>\r\n            <button id=\"labelMarkEndBtn\" class=\"secondary-btn\" disabled>Mark Shot End</button>\r\n            <button id=\"labelDownloadBtn\" class=\"secondary-btn\" disabled>Download Labels JSON</button>\r\n            <button id=\"labelExcludeBtn\" class=\"secondary-btn\" disabled>Not a valid shot (dunk, etc.)</button>\r\n          </div>\r\n          <p id=\"labelProgress\" class=\"hint\" style=\"margin:8px 0 0\"></p>\r\n          <div id=\"labelFrameWrap\" style=\"position:relative;display:inline-block;margin-top:8px\"></div>\r\n        ", render: () => {  }, wires: [{ id: "labelShotSelect", evt: "change", handler: e => {
  const manifest = typeof SHOT_ARC_LABEL_MANIFEST !== "undefined" ? SHOT_ARC_LABEL_MANIFEST : [];
  const entry = manifest.find(s => s.key === e.target.value);
  if (!entry) {
    labelFrameNames = [];
    renderLabelFrame();
    ["labelPrevFrameBtn", "labelNoballBtn", "labelNextFrameBtn", "labelDownloadBtn"].forEach(id => {
      document.getElementById(id).disabled = true;
    });
    return;
  }
  labelShotKey = entry.key;
  labelFrameNames = Array.from({ length: entry.frameCount }, (_, i) => `frame_${String(i + 1).padStart(4, "0")}.png`);
  labelResults = {};
  labelFrameIndex = 0;
  labelNaturalSize = null;
  labelShotStartIndex = null;
  labelShotEndIndex = null;

  ["labelPrevFrameBtn", "labelNoballBtn", "labelNextFrameBtn", "labelDownloadBtn", "labelMarkStartBtn", "labelMarkEndBtn", "labelExcludeBtn"].forEach(id => {
    document.getElementById(id).disabled = false;
  });
  renderLabelFrame();
} }, { id: "labelPrevFrameBtn", evt: "click", handler: () => advanceLabelFrame(-1) }, { id: "labelNextFrameBtn", evt: "click", handler: () => advanceLabelFrame(1) }, { id: "labelNoballBtn", evt: "click", handler: () => {
  if (labelFrameNames.length === 0) return;
  labelResults[labelFrameNames[labelFrameIndex]] = "no-ball";
  advanceLabelFrame(labelStepSize());
} }, { id: "labelMarkStartBtn", evt: "click", handler: () => {
  if (labelFrameNames.length === 0) return;
  labelShotStartIndex = labelFrameIndex;
  renderLabelFrame();
} }, { id: "labelMarkEndBtn", evt: "click", handler: () => {
  if (labelFrameNames.length === 0) return;
  labelShotEndIndex = labelFrameIndex;
  renderLabelFrame();
} }, { id: "labelExcludeBtn", evt: "click", handler: () => {
  if (!labelShotKey) return;
  const reason = prompt('Why exclude this shot? (e.g. "dunk", "multiple plays")', "dunk") || "unspecified";
  download(`${labelShotKey}-excluded.json`, JSON.stringify({ shotKey: labelShotKey, excluded: true, reason }, null, 2), "application/json");
} }, { id: "labelDownloadBtn", evt: "click", handler: () => {
  if (labelFrameNames.length === 0) return;
  const rangeStart = labelShotStartIndex ?? 0;
  const rangeEnd = labelShotEndIndex ?? (labelFrameNames.length - 1);
  const interpolated = interpolateLabelFrames(rangeStart, rangeEnd);
  const output = {
    shotKey: labelShotKey,
    frameWidth: labelNaturalSize ? labelNaturalSize.w : null,
    frameHeight: labelNaturalSize ? labelNaturalSize.h : null,
    shotStartFrame: rangeStart + 1, // 1-indexed to match frame_0001.png naming
    shotEndFrame: rangeEnd + 1,
    frames: labelFrameNames.map((name, i) => {
      const inRange = i >= rangeStart && i <= rangeEnd;
      if (!inRange) return { filename: name, status: "outside-shot" };
      const entry = labelEntryFor(name);
      if (entry === undefined) {
        return interpolated[name]
          ? { filename: name, status: "interpolated", x: interpolated[name].x, y: interpolated[name].y }
          : { filename: name, status: "unlabeled" };
      }
      if (entry === "no-ball") {
        return interpolated[name]
          ? { filename: name, status: "interpolated", x: interpolated[name].x, y: interpolated[name].y }
          : { filename: name, status: "no-ball" };
      }
      return { filename: name, status: "labeled", x: entry.x, y: entry.y };
    }),
  };
  download(`${labelShotKey}-labels.json`, JSON.stringify(output, null, 2), "application/json");
} }] },
  { title: "Data Management", hint: "", tag: null, open: true, section: "dataManagement", order: 15, html: "\r\n          <div class=\"button-row\">\r\n            <label class=\"secondary-btn file-label\">\r\n              Import JSON\r\n              <input type=\"file\" id=\"importFileInput\" accept=\"application/json\" hidden>\r\n            </label>\r\n            <button id=\"startNewSeasonBtn\" class=\"danger-btn\">Start New Season</button>\r\n            <button id=\"resetDataBtn\" class=\"danger-btn\">Reset All Data</button>\r\n          </div>\r\n          <p class=\"hint\" style=\"margin:8px 0 0\">Start New Season closes the current season: every game, player and recording is kept, and the season panels move on to the new one (see Include Past Seasons). Reset All Data deletes everything, roster included. Either one saves a backup file first.</p>\r\n        ", render: () => {  }, wires: [{ id: "importFileInput", evt: "change", handler: e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);
      if (!imported.players || !imported.games) throw new Error("Missing expected fields");
      if (!confirm("This will replace all current data with the imported file. Continue?")) return;
      state = imported;
      state.masterVideos = state.masterVideos || [];
      state.seasonHistory = state.seasonHistory || [];
      state.currentSeasonStartedAt = state.currentSeasonStartedAt || null;
      (state.games || []).forEach(normalizeGame);
      saveState();
      renderPlayers();
      renderGames();
      showTab("players");
    } catch (err) {
      alert("Could not import file: " + err.message);
    }
  };
  reader.readAsText(file);
  e.target.value = "";
} }, { id: "startNewSeasonBtn", evt: "click", handler: async () => {
  const today = new Date().toISOString().slice(0, 10);
  const label = prompt('Name the season that\'s ending (shown on player profiles and the "Include Past Seasons" toggle):', suggestSeasonName(state, today));
  if (label === null) return;
  if (!confirm("This starts a new season today. Every game, stat, player and recording is kept; the season panels move on to the new season, and records stay all-time. A backup file downloads first. Continue?")) return;
  downloadBackup();
  // Only the dates change (newSeason.ts). The recordings (masterVideos) are the shared videos every clip plays from, so they are never cleared.
  state = startNewSeason(state, today, label);
  saveState();
  currentGameId = null;
  currentPlayerId = null;
  renderPlayers();
  renderGames();
  showTab("games");
} }, { id: "resetDataBtn", evt: "click", handler: () => {
  if (!confirm("This will permanently delete all players, games, and stats. A backup file downloads first. Continue?")) return;
  downloadBackup();
  state = { players: [], games: [], masterVideos: [], seasonHistory: [], currentSeasonStartedAt: null, playerPhysicalOverrides: {}, rsvps: [] };
  saveState();
  renderPlayers();
  renderGames();
} }] }
];
export function getLegacyState() { return state; }


if (typeof POOLEAN_SEASONS !== "undefined") setPooleanSeason(pooleanSeasonList().slice(-1)[0]);
export { setStatsFrom };
export { STAT_LABELS, isQualifyingGame, OUTLIER_MIN_GAMES, qualifyingGamesForPlayer, buildJumpSearchIndex, normalizeGame, invalidateComputedCaches, buildGameShareText, PHYSICAL_ROLE_LABELS, BUILD_LABELS, EFFORT_LABELS, computePooleanReputation, computeBalanceQualityMap, computeChemistryLiftMap, computeTeamWinRateMap, REAL_AGAINST_WARNING_MIN_GP, REAL_AGAINST_WARNING_THRESHOLD, computeCrossTeamRivalryWarnings, REAL_MATCHUP_MIN_GAMES, REAL_MATCHUP_FACTOR_LABELS, predictRealMatchup, computeRealMatchupTrackRecord, predictTeamWinChances, computeCrossTeamMatchups, buildLiveHandoffCode, computeRealSiteCheck, computeHeatmapCells, recomputeDerivedStats, CALIBRATION_MIN_STAT, CALIBRATION_MIN_SIDE, SECOND_CHANCE_MIN_EXCESS, computeTovSplit, OTHER_EVENTS_COLUMNS, SHOT_LOG_COLUMNS, FOUL_OUT_THRESHOLD, GAME_STATS_COLUMNS, computeSuggestedPlays, REEL_COLUMNS, MATCHUP_TABLE_COLUMNS, DEFENSIVE_LOAD_MIN_SHARE, computeDefensiveLoad, computeLeagueAvgOppFg, computeLeaderboard, computeLeaderboardUncached, computeConsistencyStandings, computeAssistConnections, computeGameWinningBuckets, computeDefensiveLoadPanelRows, DEFENSIVE_LOAD_COLUMNS, CONTEST_ENGAGEMENT_COLUMNS, computeContestEngagementRows, SHOOTER_QUALITY_DEF_COLUMNS, computeShooterQualityDefRows, DEFENDER_QUALITY_OFF_COLUMNS, computeDefenderQualityOffRows, computeCloseGameShooting, CLOSE_GAME_SHOOTING_COLUMNS, computeCloseGameDefense, CLOSE_GAME_DEFENSE_COLUMNS, computeIndividualGamePerformances, AWARD_LABELS, computeAllAwardResults, computeAwardStandings, computePlayerAwardBadges, computePlayerAwardTier, computePlayerRealSeasons, computeSeasonRecap, computePlayerStreaks, RIVALRY_MIN_GP, computeRivalries, computeTeamSizeAdvantagePct, computeUpsets, computePartyRecap, AWARD_RACE_DUO_MIN_GP, computeRealTeammateLift, computeAwardRace, computeMilestones, computeTrophyCase, computePlayerAttendanceStreak, computeIronMan, computeComebacks, computeSeasonTimeline, REAL_PARTNER_MIN_GP, computePlayerRealPartners, computeAwardsVsStats, computePowerRankingSummary, computePowerRankingVsPerformance, computeQuadrantData, computeVolumeEfficiencyData, PLAY_STYLE_MIN_PLAYERS, PLAY_STYLE_MIN_GP, computePlayerStyleFeatures, computePlayerStyleClusters, computePlayerStrengths, computeTwoWayRankOverSeason, computePlayerOverallRank, computeNightClimber, computeMatchupGrid, computePassingChemistryPair, computePassingChemistryGrid, computeWideOpenShooting, WIDE_OPEN_COLUMNS, computeTeammateLiftMatrix, TEAMMATE_CONTEXT_COLUMNS, computeTeammateContext, SHOT_ZONE_COLUMNS, LEAGUE_DIRECTION_MIN_FGA, computeLeagueDirectionSplits, computeDefensiveShotZoneRows, DEFENSIVE_SHOT_ZONE_COLUMNS, computeLeagueTsOverTime, computeLeagueZonePointsPerAttempt, computeExpectedPoints, EXPECTED_POINTS_AGAINST_MIN_FGA, computeExpectedPointsAgainst, REAL_CONTESTED_MIN_FGA, computeRealContestedDefense, computeContestLevelFgSplit, CONTEST_ENGAGEMENT_MIN_TAGGED, computeContestLevelDistribution, computeShooterQualityBaseline, computeShooterQualityGateStatus, computeShooterQualityAdjustedDefense, computeDefenderQualityGateStatus, computeScorerRealContestedFg, computeDefenderQualityAdjustedOffense, XPTS_MIN_COMBO_FGA, computeXptsCombos, SHOT_MAKING_ADDED_MIN_FGA, computeShotMakingAdded, SHOT_MAKING_ADDED_COLUMNS, computeShotMakingAddedRows, computeShotMakingAddedOverSeason, SHOT_CREATION_MIN_FGA, computeTrueSelfCreationRate, computeRealPlaymakingVolume, PASS_QUALITY_MIN_VOLUME, computeWeightedPassQuality, computePointsOffTakeaways, POINTS_OFF_TAKEAWAYS_COLUMNS, TURNOVER_CREDIT_MIN_POOL, computeTurnoverCreditRate, computeShotAttemptDifferential, computeReboundDifferential, REBOUND_BATTLE_MIN_CONTESTS, computeReboundBattleRecord, computeReboundContestRate, computeReboundBattleGrid, REBOUND_BATTLE_RECORD_COLUMNS, computePaceAndPpp, predictMargin, computeR2, computeWinSharesWeights, computeWinSharesWeightsUncached, computeWinShares, computeLeagueTsByZone, computeSecondChanceConversions, SECOND_CHANCE_COLUMNS, computeSecondChancePointsAllowed, SECOND_CHANCE_ALLOWED_COLUMNS, computeOutOfBoundsStats, OUT_OF_BOUNDS_COLUMNS, computeRateSummaryForGames, computeSeasonHistoryForPlayer, computeLeagueSeasonStandings, computeFlakeStats, PLAYER_TIPS_MIN_GP, computePlayerTips, AREAS_TO_WORK_ON_MIN_GP, computeAreaCategory, AREA_CLIP_CATEGORY_LABELS, computeCategoryClipGroups, computePlayerContestQualityEngagement, computePlayerResistanceShotMaking, computePlayerSelfCreationPanel, computePlayerPassingPanel, computePlayerTurnoverMixPanel, computeAreasToWorkOn, computeTeammateSynergy, TEAMMATE_SYNERGY_COLUMNS, computeTwoWayTrend, TREND_MIN_POINTS, computePlayerStatTrend, computeTeammateQualityTrend, computeDefensiveMatchupDifficultyTrend, computeOffensiveMatchupDifficultyTrend, computeAssistedByBreakdown, LEADERBOARD_COLUMNS, COMPARISON_NEUTRAL_KEYS, COMPARISON_LOWER_IS_BETTER_KEYS, SHOOTING_BY_DIRECTION_MIN_FGA, computeShootingByDirection, PLAY_SEARCH_TYPES, computePlaySearchResults, computeLeagueHighlights, PLAYER_GAME_LOG_COLUMNS, NOTABLE_MATCHUP_MIN_FGA, NOTABLE_MATCHUP_MIN_DEVIATION, computeNotableMatchups, H2H_SCORER_COLUMNS, H2H_DEFENDER_COLUMNS, computeUnresolvedDunkCandidates, SHOT_TYPES, TAGGABLE_SHOT_TYPES, SHOT_TYPE_MIN_ATTEMPTS, TURNOVER_TYPES, TURNOVER_TYPE_MIN_TAGGED, SELF_INFLICTED_TURNOVER_TYPES, FORCED_TURNOVER_TYPES, computeTurnoverTypeBreakdown, computeTurnoverTypeTaggedSummary, TURNOVER_TYPE_BREAKDOWN_COLUMNS, computeTurnoverTypeBreakdownRows, TOV_RECOMPUTED_COLUMNS, computeTovRecomputedRows, TURNOVER_TYPE_MIX_COLUMNS, computeForcedTurnoverCredit, FORCED_TURNOVER_CREDIT_COLUMNS, computeForcedTurnoverCreditRows, computeTurnoverTypeVsSelfCreation, TURNOVER_VS_SHOT_TYPE_COLUMNS, computeTurnoverVsShotTypeRows, computeTurnoverTypeOverSeason, computeSelfCreationFullAccounting, SELF_CREATION_FULL_COLUMNS, computeSelfCreationFullRows, computeOpportunityAdjustedRebounding, OPP_ADJ_REBOUND_COLUMNS, computeOppAdjReboundRows, CONTEST_LEVELS, AVG_RESISTANCE_MIN_FGA, computeShotTypeStats, computeShotTypeCuts, LEAGUE_RANK_MIN_GP, computeLeagueRanks, computePlayerSectionTeasers, computeLeaderboardSectionTeasers, computeGamesSectionTeasers, computeExportSectionTeasers, computeShotTypeReviewRows, computeTurnoverTypeReviewRows, computeShotReviewRows, computeSameMomentGroups, computeReboundBattleCandidates, computeFlaggedShotMismatches, computePoolDataDigest, setPooleanSeason, pooleanSeasonList, formatPct, formatShootingSplit, playerLink, icon, escapeHtml, compareForSort, clutchMarginThreshold, pct, TURNOVER_TYPE_CSS_CLASS, SELF_CREATION_FULL_MIN, OPP_ADJ_REBOUND_MIN, downloadBackup, STAT_FIELDS, shootingStats, gameDefenseStats, effectiveFgPct, trueShootingPct, formatAstTov, offensiveRating, twoWayScore, download, csvEscape, sameTeam, shotBand, defenderNames, videoTimeCsv, TAGGED_STAT_CONFIG, defensiveRating, formatTime, renderExportGameSelect, renderBackfillShotLocations, renderDunkReview, renderShotTypeReview, renderTurnoverTypeReview, renderShotReview, renderSameMomentReview, renderRealSiteCheck, renderStoppedEarlyReview, renderReboundBattleReview, renderFlaggedShotMismatches, renderMasterVideoList, renderBrokenVideoLinks, labelFrameNames, renderLabelFrame, labelShotKey, labelResults, labelFrameIndex, labelNaturalSize, labelShotStartIndex, labelShotEndIndex, advanceLabelFrame, labelStepSize, interpolateLabelFrames, labelEntryFor, renderPlayers, renderGames, getAllStoredVideoIds, deleteVideoFile, currentGameId, currentPlayerId, renderPlayerLeagueRank, renderPlayerAwardBadges, renderPlayerPowerRanking, renderPlayerRealSeasons, renderPlayerMilestones, renderPlayerTips, renderAreasToWorkOn, renderPlayerStatTrend, renderPlayerResistanceShotMaking, renderPlayerSelfCreationPanel, renderPlayerShotTypes, renderPlayerShotArc, renderPlayerShotChart, renderPlayerHeatmap, renderShootingByDirection, renderAssistedByPanel, renderPlayerPassingPanel, renderPlayerTurnoverMixPanel, renderPlayerContestQualityEngagement, renderPlayerDefensiveHeatmap, renderPlayerDefensiveLoadPanel, renderNotableMatchups, renderHeadToHead, renderOffensiveMatchupDifficultyChart, renderDefensiveMatchupDifficultyChart, renderTeammateSynergy, renderTeammateQualityChart, renderTwoWayTrendChart, renderFlakeStatsPanel, renderSeasonHistoryPanel, togglePastSeasonsInclusion, renderPlayerRealRecord, renderPlayerRealPartners, renderPlayerStreaks, renderPlayerAttendanceStreak, renderPlayerGameLog, renderPlayerReel, downloadTradingCard, renderPlayerRankPill, renderPlayerComparisonSelects, renderPlayerComparison, renderAwardsVsStats, renderPowerRankingVsPerformance, renderQuadrantChart, renderVolumeEfficiencyChart, renderLeagueTsByZoneChart, renderLeagueTsChart, renderLeagueHeatmap, renderTwoWayRankChart, renderLeagueSeasonSelect, renderLeagueSeasonStandings, renderConsistencyStandings, renderShotZonePanel, renderDefensiveShotZonePanel, renderShotTypePanel, renderDeepShotCheckPanel, renderMoveCheckPanel, renderShotTypeContestPanel, renderCalibrationPanel, renderLeagueDirectionSplits, renderShotMakingAddedChart, renderRivalries, renderRealHeadToHead, renderRealRivalryMatrix, renderMatchupGrid, renderPassingChemistrySelects, renderPassingChemistryPair, renderPassingChemistryGrid, renderReboundBattleRecordPanel, renderReboundBattleGridPanel, renderTeammateLiftMatrix, renderAssistSynergy, renderComebackTracker, renderSelfInflictedVsForcedChart, renderTurnoverTypeOverSeasonChart, renderGameWinningBucketsPanel, renderPlayStyleClusters, renderWinSharesModelPanel, renderSeasonTimeline, renderSeasonRecap, renderAwardRace, renderTrophyCase, renderIronMan, renderUpsetTracker, renderPartyRecap, renderIndividualGamePerformances, renderPlaySearch, renderLeagueHighlights, exportLeagueVideo, leagueExportState, runClipExportFromGroups, leagueClipsByGameChronological, reelClipsChronological, pickRecorderMimeType, getGameVideoSrcForExport, formatDateDisplay, raceCancel, loadVideoSrc, waitForSeek, waitUntilTime, updateLeagueExportButton, pickRecorderExtension, leagueExportVideoSrcCache, getVideoFile, openVideoDB, VIDEO_STORE, VIDEO_DB_NAME, openGameAndSeek, currentVideoEl, PLAY_SEARCH_DETAIL_VERB, PLAY_SEARCH_LABEL_BY_KEY, INDIVIDUAL_GAMES_MODES, individualGamesMode, selectedPooleanSeason, downloadPartyRecapImage, copyPartyRecapText, poolPlayerLink, poolNameOf, partyRecapText, generatePartyRecapCanvas, showImagePreview, wrapCanvasText, renderPlayerAvatar, playerAvatarRingClass, PLAYER_PHOTO_FILES, avatarHueForPlayer, AWARD_TIER_COLOR, AWARD_TIER, awardIconSvg, AWARD_ICON_KEYS, ordinal, WIN_SHARES_FEATURES, turnoverTypeLabel, turnoverTypeTaggedSummaryText, renderSortableHeader, reboundBattleRecordSort, PASSING_CHEMISTRY_GRID_SCALE_MAX, PASSING_CHEMISTRY_ROWS, realMatchupPlayerPool, headToHeadPair, renderPctChart, playerNightlyPcts, PARTY_RANKINGS, realSeasonsInOrder, svgAvatarDot, directionLabel, getCalibrations, calibrationCache, calibrateShotBoundary, CLOSE_RANGE_DEFAULT, THREE_PT_DEEP_DEFAULT, calibrateClutchMargin, calibrateSecondChanceWindow, gamesByDate, SECOND_CHANCE_WINDOW_DEFAULT, SECOND_CHANCE_WINDOWS, nextCheckpoint, isBalancedGame, teamScore, CLUTCH_MARGIN_DEFAULT, shotDistanceFromHoop, findShotBreakpoint, binomialLogLik, shotTypeFgCell, MOVE_CHECK_EDGE_PTS, effShotType, SHOT_TYPE_DEEP_CHECK_MIN, shotTypeCellHtml, defensiveShotZoneSort, totalBandedAttempts, SHOT_ZONES, shotZoneSort, renderHeatmapInto, heatmapCellColor, expandedAwards, generateTradingCardCanvas, poolRealRecord, TRADING_CARD_TIER_COLORS, playerGameLogSort, getOrCreatePlayerStats, playerGameResult, turnoverTypeDetailForGame, foulCellHtml, includePastSeasons, INCLUDE_PAST_SEASONS_KEY, updatePastSeasonsBtnLabel, renderLeaderboard, renderPlayerDetail, shareOrCopy, renderPlayerSectionTeasers, updateAdvancedColsBtnLabel, updateImbalancedGamesBtnLabel, updateOutlierGamesBtnLabel, renderLeaderboardHighlights, renderLeaderboardHeader, appendShotTypeExclusionNote, renderWideOpenShootingPanel, renderShotMakingAddedPanel, renderOppAdjReboundPanel, renderTeammateContextPanel, renderOutOfBoundsPanel, renderSecondChancePanel, renderSecondChanceAllowedPanel, renderPointsOffTakeawaysPanel, renderTurnoverTypeBreakdownPanel, renderTovRecomputedPanel, renderTurnoverTypeMixPanel, renderForcedTurnoverCreditPanel, renderTurnoverVsShotTypePanel, renderSelfCreationFullPanel, renderDefensiveLoadPanel, renderContestEngagementPanel, renderShooterQualityDefPanel, renderDefenderQualityOffPanel, renderCloseGameShootingPanel, renderCloseGameDefensePanel, visibleLeaderboardColumns, leaderboardSort, renderLeaderboardSectionTeasers, showAdvancedCols, SHOW_ADVANCED_COLS_KEY, closeGameDefenseSort, closeGameShootingSort, DEFENDER_QUALITY_GATE_FGA, defenderQualityOffSort, SHOOTER_QUALITY_GATE_FGA, shooterQualityDefSort, contestLevelLabel, contestEngagementSort, defensiveLoadPanelSort, selfCreationFullSort, turnoverVsShotTypeSort, forcedTurnoverCreditSort, turnoverTypeMixSort, tovRecomputedSort, turnoverTypeBreakdownSort, pointsOffTakeawaysSort, secondChanceAllowedSort, secondChanceSort, outOfBoundsSort, teammateContextSort, oppAdjReboundSort, shotMakingAddedSort, wideOpenSort, includeOutlierGames, INCLUDE_OUTLIER_GAMES_KEY, includeImbalancedGames, INCLUDE_IMBALANCED_KEY, PAST_SEASONS_TOGGLE_BTN_IDS, leagueAvgOfPlayerTrend, teammateSynergySort, h2hScorerSort, headToHeadAsScorer, h2hDefenderSort, headToHeadAsDefender, accumulateHeadToHeadFg, gamesForMatchup, watchFilmLinksHtml, wireWatchFilmButtons, playInlineVideoAt, ensureInlineVideoPlayer, loadInlineVideo, formatVideoTime, masterVideoBlobUrls, localVideoBlobUrls, describeDefensiveLoad, DEFENSIVE_LOAD_LOW, DEFENSIVE_LOAD_HIGH, defensiveHeatmapCellColor, watchClipsButtonHtml, wireWatchClipsButtons, startAreaClipExport, shotChartVbX, shotChartVbY, shotTypeLabel, shotTypeShape, SHOT_CHART_VIEWBOX_W, SHOT_CHART_VIEWBOX_H, shotArcRowsByShooter, SHOT_ARC_MIN, shotArcMedian, shotArcPath, PLAYER_TREND_STATS, playerStatTrendKey, pctOrNull, shotPoints, RESISTANCE_LEVEL_SCORE, xptsForShot, ALL_AWARD_RESULTS, renderNeedsReviewSummary, renderBackupReminder, renderShotLocationGapSummary, renderRsvpRecentList, renderStandingsSidebar, renderGamesSidebarRecent, gameMatchesFilter, gamesFilterText, gameMatchesAdvancedFilters, isLiveScoreOnly, liveScoreOf, isCurrentSeasonGame, copyGameShareLink, markGamesWithLocalVideo, renderGamesSectionTeasers, gamesFilterPlayerIds, gamesFilterTeamMode, gamesFilterDateFrom, gamesFilterDateTo, gamesFilterStat, getGameStatValue, renderBalanceRsvpDateSelect, playerAttendedDate, readBackupMeta, BACKUP_NUDGE_DAYS, BACKUP_META_KEY, renderPlayersRoleFilter, playersRoleFilter, getPlayerPhysicalData, physicalProfileTags, editingPhysicalProfileId, renderPhysicalProfileEditor, PLAYER_PHYSICAL_DATA, STORAGE_KEY, noteEditForBackup, writeBackupMeta, LABEL_INTERP_MAX_GAP, labelFrameUrl, renderShotChartBaseSvg, setShotChartDot, showFlaggedUndoToast, loadBackfillVideo, flaggedUndoTimer, sameMomentDismissed, parseVideoTimeInput, shotReviewLimit, shotReviewNeeds, shotReviewShowSkipped, shotReviewSkipped, shotReviewPlayer, countSkippedShotReviewRows, shotReviewNeedsHtml, SHOT_REVIEW_PAGE, gameTeammatesOf, contestLevelButtonsHtml, turnoverTypeReviewLimit, turnoverTypeSkipped, turnoverTypeReviewPlayer, turnoverTypeButtonsHtml, TURNOVER_TYPE_REVIEW_PAGE, SHOT_TYPE_REVIEW_MODES, shotTypeReviewMode, shotTypeReviewLimit, shotTypeReviewMatches, shotTypeSkipped, shotTypeReviewPlayer, shotTypeButtonsHtml, SHOT_TYPE_REVIEW_PAGE, DRIVE_FAR_UNITS, backfillShowMarked, showBackfillUndoToast, backfillUndoTimer, threePtDeepThreshold, closeRangeThreshold, ICONS, AWARD_RESULTS, POOL_DATA_SNAPSHOT_KEY, LEAGUE_RANK_STATS, gameTotalPoints, turnoverPct, padJumpTime, JUMP_LEAD_SECONDS, playerShotDirection, REAL_PLAYMAKING_MIN, gamesForZoneShots, median, seasonVsRecentRate, trendNote, CLIP_CURATION_PAD_SECONDS, shotTypeTipCandidates, gamesForShotType, secondChanceWindowSeconds, LEAGUE_TS_ZONES, playerMarginContribution, winSharesRegressionRows, WIN_SHARES_ALPHA_GRID, leaveOneOutDiagnostics, alphaVectorFor, WIN_SHARES_AST_ALPHA_GRID, fitSignConstrainedRidge, standardizeColumns, projectedRidge, largestEigenvalue, matVec, dotProduct, pearsonCorrelation, winSharesWeightsCache, TAKEAWAY_WINDOW_SECONDS, PASS_OPENNESS_WEIGHT, defensiveShootingStats, pooleanRankAfter, pooleanMinParties, standardizePlayStyleFeatures, kMeans, euclideanDist, describePlayStyleCluster, PLAY_STYLE_FEATURES, PLAY_STYLE_DESCRIPTORS, seededRandom, kMeansPlusPlusInit, AWARD_NOT_FOUND_TEXT, milestoneCache, byPlayOrder, MILESTONE_GAMES, MILESTONE_WINS, MILESTONE_STREAKS, MILESTONE_ATTENDANCE, MILESTONE_CROWNS, poolKnownSlug, AWARD_ICONS, AWARD_PLACEMENT_LABEL, AWARD_STAT_KEYS, AWARD_IS_DUO, MANUAL_AWARD_RESULTS, gameWinningShot, leaderboardCache, HEATMAP_COLS, HEATMAP_ROW_BOUNDARIES, heatmapRowForY, localGameResult, LIVE_HANDOFF_PREFIX, getRealMatchupModel, sigmoid, UNKNOWN_PLAYER_PCT, shrunkEdge, estimatedQualityFromReputation, CLEAN_SWEEP_BONUS, PLAYER_REPUTATION_BY_ID, TIMESTAMP_LEAD_SECONDS, JUMP_SECTION_ID_PREFIX, quantile, PLAYER_REPUTATION_DATA };
