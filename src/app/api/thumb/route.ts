const PALETTES = [
  ["#1e3a8a", "#0ea5e9"],
  ["#7c2d12", "#f59e0b"],
  ["#312e81", "#a855f7"],
  ["#064e3b", "#22c55e"],
  ["#4c0519", "#f43f5e"],
  ["#1f2937", "#64748b"],
];

function hash(input: string) {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function escapeXml(value: string) {
  return value.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);
}

function wrap(text: string, perLine: number, maxLines: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current.length) current = word;
    else if (current.length + word.length + 1 <= perLine) current += ` ${word}`;
    else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines && current) lines.push(current);
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, perLine - 1)}…`;
  }
  return lines;
}

/** Deterministic placeholder art so demo videos render without real thumbnails. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const seed = url.searchParams.get("seed") ?? "video";
  const title = url.searchParams.get("title") ?? "Video";
  const [from, to] = PALETTES[hash(seed) % PALETTES.length];
  const lines = wrap(title, 26, 3);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270" role="img" aria-label="${escapeXml(title)}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${from}"/>
      <stop offset="100%" stop-color="${to}"/>
    </linearGradient>
  </defs>
  <rect width="480" height="270" fill="url(#g)"/>
  <circle cx="404" cy="60" r="96" fill="#ffffff" opacity="0.08"/>
  <circle cx="60" cy="228" r="72" fill="#000000" opacity="0.12"/>
  <g font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" fill="#ffffff">
    ${lines
      .map(
        (line, i) =>
          `<text x="32" y="${118 + i * 30}" font-size="22" font-weight="600" opacity="0.96">${escapeXml(line)}</text>`,
      )
      .join("\n    ")}
  </g>
</svg>`;

  return new Response(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "public, max-age=86400, immutable",
    },
  });
}
