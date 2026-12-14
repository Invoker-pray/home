const LIMIT = 4;

const list = document.getElementById("recent-list");
const since = document.getElementById("since");
const dateFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" });
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

document.querySelectorAll('a[href="#"]').forEach((a) => {
  a.addEventListener("click", (e) => e.preventDefault());
});

async function loadRecent() {
  const res = await fetch("/api/recent");
  if (!res.ok) throw new Error(`/api/recent returned ${res.status}`);
  const { items } = await res.json();
  return items.map((item) => ({ ...item, date: new Date(item.date) }));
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

loadRecent()
  .then((items) => {
    if (items.length === 0) {
      renderError();
      return;
    }
    renderList(items.slice(0, LIMIT));
    renderSince(items[0].date);
  })
  .catch(renderError);
