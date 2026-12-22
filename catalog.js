import {
  categoryId,
  gameType,
  minimumPrice,
  productOptions,
} from "./variants.js";

export const publishedTime = (p) => p.publishedAt ?? p.createdAt ?? p.id;
export const newestFirst = (a, b) =>
  publishedTime(b) - publishedTime(a) || b.id - a.id;

export function productLink(p) {
  const price = minimumPrice(p);
  const i = productOptions(p).findIndex((o) => o.price === price);
  return "#product/" + p.id + (i > 0 ? "/" + i : "");
}

const keywords = (name) =>
  new Set(name.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);

// Input is the public catalog, already filtered for suspension and moderation.
export function relatedProducts(catalog, references, status) {
  if (!references.length) return [];
  const seller = references[0].s;
  const groups = new Map();
  for (const p of references) {
    const category = categoryId(p);
    if (!groups.has(category))
      groups.set(category, { words: new Set(), games: new Set() });
    const group = groups.get(category);
    for (const word of keywords(p.name)) group.words.add(word);
    if (category === 7) group.games.add(gameType(p));
  }
  const ranked = [];
  for (const p of catalog) {
    if (
      p.s === seller ||
      p.stock <= 0 ||
      p.status !== "Approved" ||
      status[p.s] === "suspended"
    )
      continue;
    const group = groups.get(categoryId(p));
    if (!group) continue;
    let score = group.games.has(gameType(p)) ? 2 : 0;
    for (const word of keywords(p.name)) if (group.words.has(word)) score += 3;
    ranked.push({ p, score, open: status[p.s] === "open" });
  }
  ranked.sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.open) - Number(a.open) ||
      newestFirst(a.p, b.p),
  );
  const seen = new Set(),
    first = [],
    rest = [];
  for (const { p } of ranked) {
    (seen.has(p.s) ? rest : first).push(p);
    seen.add(p.s);
    if (first.length === 5) break;
  }
  return first.concat(rest).slice(0, 5);
}
