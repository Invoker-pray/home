// Add a site here once it publishes a feed (Atom or RSS 2.0).
// `binding` is the service binding in wrangler.toml for that site's Worker.
const SOURCES = [
  { name: "Blog", binding: "BLOG", feed: "https://blog.jiao.moe/atom.xml" },
  { name: "Tech", binding: "TECH", feed: "https://tech.jiao.moe/rss.xml" },
  // { name: "Photo", binding: "PHOTO", feed: "https://photo.jiao.moe/atom.xml" },
  // { name: "Video", binding: "VIDEO", feed: "https://video.jiao.moe/atom.xml" },
];
const MAX_ITEMS = 20;
const CACHE_SECONDS = 600;

const decode = (s) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();

const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]) : undefined;
};

function parseFeed(xml, source) {
  // Drop article bodies first: they can contain markup that looks like feed tags.
  const slim = xml
    .replace(/<content(?::encoded)?[\s\S]*?<\/content(?::encoded)?>/g, "")
    .replace(/<(summary|description)[\s\S]*?<\/\1>/g, "");
  const blocks = slim.match(/<(entry|item)[\s>][\s\S]*?<\/\1>/g) ?? [];

  return blocks.flatMap((block) => {
    const title = tag(block, "title");
    const href =
      block.match(/<link[^>]*\shref="([^"]+)"/)?.[1] ?? tag(block, "link");
    const stamp = tag(block, "published") ?? tag(block, "updated") ?? tag(block, "pubDate");
    const date = new Date(stamp);
    let url;
    try {
      url = new URL(decode(href ?? ""), source.feed);
    } catch {
      return [];
    }
    if (!title || Number.isNaN(date.getTime()) || !/^https?:$/.test(url.protocol)) return [];
    return [{ source: source.name, title, url: url.href, date: date.toISOString() }];
  });
}

async function loadFeed(source, env) {
  const res = await env[source.binding].fetch(source.feed, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`${source.feed} returned ${res.status}`);
  return parseFeed(await res.text(), source);
}

async function recent(env) {
  const results = await Promise.allSettled(SOURCES.map((s) => loadFeed(s, env)));
  const items = results
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_ITEMS);
  const errors = results.filter((r) => r.status === "rejected").map((r) => String(r.reason));
  return { items, failed: errors.length, errors };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/recent") return env.ASSETS.fetch(request);

    const cache = caches.default;
    const key = new Request(url.origin + url.pathname);
    const hit = await cache.match(key);
    if (hit) return hit;

    const { items, failed, errors } = await recent(env);
    // Do not cache an empty or partial result for long.
    const ttl = items.length === 0 ? 0 : failed > 0 ? 60 : CACHE_SECONDS;
    const res = new Response(JSON.stringify({ items, errors: url.searchParams.has("debug") ? errors : undefined }), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": `public, max-age=${ttl}`,
      },
    });
    if (ttl > 0) ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  },
};
