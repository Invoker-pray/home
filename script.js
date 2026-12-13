// Add a site here once it publishes an Atom feed.
const SOURCES = [
  { name: "Blog", feed: "https://blog.jiao.moe/atom.xml" },
  // { name: "Tech", feed: "https://tech.jiao.moe/atom.xml" },
  // { name: "Photo", feed: "https://photo.jiao.moe/atom.xml" },
  // { name: "Video", feed: "https://video.jiao.moe/atom.xml" },
];
const LIMIT = 4;

const list = document.getElementById("recent-list");
const since = document.getElementById("since");
const dateFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" });
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

document.querySelectorAll('a[href="#"]').forEach((a) => {
  a.addEventListener("click", (e) => e.preventDefault());
});

async function loadFeed(source) {
  const res = await fetch(source.feed);
  if (!res.ok) throw new Error(`${source.feed} returned ${res.status}`);
  const xml = new DOMParser().parseFromString(await res.text(), "application/xml");

  return [...xml.querySelectorAll("entry")].flatMap((entry) => {
    const title = entry.querySelector("title")?.textContent.trim();
    const href = entry.querySelector("link")?.getAttribute("href");
    const stamp = (entry.querySelector("published") ?? entry.querySelector("updated"))?.textContent;
    const date = new Date(stamp);

    let url;
    try {
      url = new URL(href, source.feed);
    } catch {
      return [];
    }
    if (!title || Number.isNaN(date.getTime()) || !/^https?:$/.test(url.protocol)) return [];
    return [{ source: source.name, title, url: url.href, date }];
  });
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function renderList(items) {
  list.replaceChildren(
    ...items.map((item) => {
      const a = document.createElement("a");
      a.href = item.url;
      a.append(
        el("span", "tag", item.source),
        el("span", "title", item.title),
        el("span", "date", dateFormat.format(item.date)),
      );
      const li = document.createElement("li");
      li.append(a);
      return li;
    }),
  );
}

function renderSince(latest) {
  const days = Math.max(0, Math.floor((Date.now() - latest.getTime()) / 864e5));
  if (days === 0) {
    since.textContent = "今天刚更新";
    return;
  }

  const number = document.createElement("strong");
  number.textContent = reduceMotion ? String(days) : "0";
  since.replaceChildren("距上次更新 ", number, " 天");
  if (reduceMotion) return;

  const start = performance.now();
  const duration = 900;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    number.textContent = String(Math.round(days * (1 - (1 - t) ** 3)));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function renderError() {
  list.replaceChildren(el("li", "note", "暂时无法加载，稍后再来看看"));
  since.textContent = "";
}

Promise.allSettled(SOURCES.map(loadFeed)).then((results) => {
  const items = results
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .sort((a, b) => b.date - a.date);

  if (items.length === 0) {
    renderError();
    return;
  }
  renderList(items.slice(0, LIMIT));
  renderSince(items[0].date);
});
