// Only multi-colour artwork shows this colour: one-colour files are drawn as a mask
// in the theme colour. Terracotta stays visible on both the light and the dark theme.
export const artworkColor = "#e07a5f";

// Any colour whose channels are all at or below this value is unreadable on the
// dark theme background, so it is treated as black.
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
    // Shapes without any fill are painted black by default; let them inherit it.
    .replace(/<svg\b[^>]*>/i, (tag) =>
      (/\sfill\s*=/i.test(tag) ? tag : tag.replace(/^<svg\b/i, `$& fill="${artworkColor}"`)));
}

// True when every painted shape uses artworkColor, so a mask loses nothing.
export function isSingleColor(svg) {
  if (/<(?:image|style|linearGradient|radialGradient|pattern|foreignObject)\b/i.test(svg)) return false;
  const paints = [...svg.matchAll(/\b(?:fill|stroke|stop-color)\s*[=:]\s*["']?\s*([^"';>]+)/gi)]
    .map((match) => match[1].trim().toLowerCase())
    .filter((paint) => paint !== "none" && paint !== "transparent" && paint !== "inherit");
  return paints.length > 0 && paints.every((paint) => paint === artworkColor);
}
