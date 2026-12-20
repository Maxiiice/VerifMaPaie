/** pdf-lib (polices standard WinAnsi) ne connaît pas certains caractères typographiques. */
const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
export const winAnsi = (s: string) =>
  s
    .replace(/[\u202f\u00a0]/g, " ")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[−]/g, "-")
    .replace(/→/g, "->")
    .replace(/…/g, "...")
    .replace(/[^\n\u0020-\u00ff]/gu, (c) => (WIN_ANSI_EXTRA.has(c) ? c : "?"));
