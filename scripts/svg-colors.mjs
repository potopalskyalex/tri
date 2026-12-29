export const artworkColor = "#e8c468";

// Any colour whose channels are all at or below this value is unreadable on the
// dark site background, so it is treated as black.
const nearBlackLimit = 40;
const colorPattern =
  /(\b(?:fill|stroke)\s*[=:]\s*["']?\s*)(black\b|currentcolor\b|#(?:[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])|rgb\([^)]*\))/gi;

function isNearBlack(color) {
  const value = color.toLowerCase();
  // Inside an <img>, currentColor always resolves to black.
  if (value === "black" || value === "currentcolor") return true;

  let channels;
  if (value.startsWith("#")) {
    const hex = value.length === 4 ? value.slice(1).replace(/./g, "$&$&") : value.slice(1);
    channels = hex.match(/../g).map((pair) => Number.parseInt(pair, 16));
  } else {
    channels = value.slice(4, -1).split(/[\s,]+/).filter(Boolean).slice(0, 3)
      .map((part) => (part.endsWith("%") ? Number.parseFloat(part) * 2.55 : Number(part)));
  }
  return channels.length === 3 && channels.every((channel) => channel <= nearBlackLimit);
}

export function recolorBlackArtwork(svg) {
  return svg
    .replace(colorPattern, (match, prefix, color) =>
      (isNearBlack(color) ? `${prefix}${artworkColor}` : match))
    // Shapes without any fill are painted black by default; let them inherit gold.
    .replace(/<svg\b[^>]*>/i, (tag) =>
      (/\sfill\s*=/i.test(tag) ? tag : tag.replace(/^<svg\b/i, `$& fill="${artworkColor}"`)));
}
