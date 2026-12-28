/**
 * Sites a link can be embedded from (D124), turned into their player URL on
 * this device: no lookup. `ratio` is width / height for a box that scales with
 * the page; `height` is a fixed height in px (X grows to fit its post).
 */
export type Embed = {
  provider: string;
  src: string;
  ratio?: number;
  height?: number;
};

const host = (url: URL) => url.hostname.replace(/^(www|m)\./, "");

function seconds(value: string | null): number {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value);
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  if (!match) return 0;
  return (
    Number(match[1] ?? 0) * 3600 +
    Number(match[2] ?? 0) * 60 +
    Number(match[3] ?? 0)
  );
}

function youtube(url: URL): Embed | null {
  const name = host(url);
  let id: string | null = null;
  let short = false;
  if (name === "youtu.be") id = url.pathname.slice(1).split("/")[0] ?? null;
  else if (name === "youtube.com" || name === "music.youtube.com") {
    const [kind, value] = url.pathname.split("/").filter(Boolean);
    if (kind === "watch") id = url.searchParams.get("v");
    else if (kind === "shorts" || kind === "embed" || kind === "live") {
      id = value ?? null;
      short = kind === "shorts";
    }
  }
  if (!id || !/^[\w-]{6,}$/.test(id)) return null;
  const start = seconds(
    url.searchParams.get("t") ?? url.searchParams.get("start"),
  );
  return {
    provider: "YouTube",
    src: `https://www.youtube-nocookie.com/embed/${id}${start ? `?start=${start}` : ""}`,
    ratio: short ? 9 / 16 : 16 / 9,
  };
}

function x(url: URL): Embed | null {
  if (!["x.com", "twitter.com", "mobile.twitter.com"].includes(host(url))) {
    return null;
  }
  const id = /^\/[^/]+\/status\/(\d+)/.exec(url.pathname)?.[1];
  if (!id) return null;
  return {
    provider: "X",
    src: `https://platform.twitter.com/embed/Tweet.html?id=${id}&dnt=true`,
    height: 400,
  };
}

function vimeo(url: URL): Embed | null {
  if (host(url) !== "vimeo.com") return null;
  const id = /^\/(?:video\/)?(\d+)/.exec(url.pathname)?.[1];
  return id
    ? {
        provider: "Vimeo",
        src: `https://player.vimeo.com/video/${id}?dnt=1`,
        ratio: 16 / 9,
      }
    : null;
}

function loom(url: URL): Embed | null {
  if (host(url) !== "loom.com") return null;
  const id = /^\/(?:share|embed)\/([\w-]+)/.exec(url.pathname)?.[1];
  return id
    ? {
        provider: "Loom",
        src: `https://www.loom.com/embed/${id}`,
        ratio: 16 / 9,
      }
    : null;
}

function spotify(url: URL): Embed | null {
  if (host(url) !== "open.spotify.com") return null;
  const match =
    /^\/(?:intl-[\w-]+\/)?(track|album|playlist|episode|show|artist)\/(\w+)/.exec(
      url.pathname,
    );
  if (!match) return null;
  const single = match[1] === "track" || match[1] === "episode";
  return {
    provider: "Spotify",
    src: `https://open.spotify.com/embed/${match[1]}/${match[2]}`,
    height: single ? 152 : 352,
  };
}

function soundcloud(url: URL): Embed | null {
  if (host(url) !== "soundcloud.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const list = parts[1] === "sets";
  return {
    provider: "SoundCloud",
    src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(
      `https://soundcloud.com${url.pathname}`,
    )}&visual=false&show_comments=false`,
    height: list ? 300 : 166,
  };
}

function googleMaps(url: URL): Embed | null {
  const name = host(url);
  const isMaps =
    (/^google\.[a-z.]+$/.test(name) && url.pathname.startsWith("/maps")) ||
    /^maps\.google\.[a-z.]+$/.test(name);
  if (!isMaps) return null;
  if (url.pathname.startsWith("/maps/embed")) {
    return { provider: "Google Maps", src: url.href, ratio: 16 / 9 };
  }
  const at = /@(-?\d+\.\d+),(-?\d+\.\d+),(\d+(?:\.\d+)?)z/.exec(url.pathname);
  const place = /\/maps\/(?:place|search)\/([^/@]+)/.exec(url.pathname)?.[1];
  const query =
    url.searchParams.get("q") ??
    url.searchParams.get("query") ??
    (place ? decodeURIComponent(place.replace(/\+/g, " ")) : null) ??
    (at ? `${at[1]},${at[2]}` : null);
  if (!query) return null;
  const zoom = at ? `&z=${Math.round(Number(at[3]))}` : "";
  return {
    provider: "Google Maps",
    src: `https://maps.google.com/maps?q=${encodeURIComponent(query)}${zoom}&output=embed`,
    ratio: 16 / 9,
  };
}

function figma(url: URL): Embed | null {
  if (host(url) !== "figma.com") return null;
  if (!/^\/(file|design|proto|board|slides)\//.test(url.pathname)) return null;
  return {
    provider: "Figma",
    src: `https://www.figma.com/embed?embed_host=minotely&url=${encodeURIComponent(url.href)}`,
    ratio: 16 / 9,
  };
}

function codepen(url: URL): Embed | null {
  if (host(url) !== "codepen.io") return null;
  const match = /^\/([\w-]+)\/(?:pen|embed|full|details)\/(\w+)/.exec(
    url.pathname,
  );
  return match
    ? {
        provider: "CodePen",
        src: `https://codepen.io/${match[1]}/embed/${match[2]}?default-tab=result`,
        height: 400,
      }
    : null;
}

const PROVIDERS = [
  youtube,
  x,
  vimeo,
  loom,
  spotify,
  soundcloud,
  googleMaps,
  figma,
  codepen,
];

/** The player for a link, or null when its site cannot be embedded. */
export function embedFor(href: string): Embed | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  for (const provider of PROVIDERS) {
    const embed = provider(url);
    if (embed) return embed;
  }
  return null;
}
