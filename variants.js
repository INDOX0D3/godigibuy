export const games = [
  "Top up game",
  "Voucher game",
  "Akun game",
  "Item game",
  "Lainnya",
];
export const categoryId = (p) =>
  p.c === 6 ? 6 : [2, 3, 4, 7].includes(p.c) ? 7 : 1;
export const gameType = (p) => p.game || games[p.c - 2] || games[4];
export function warrantyFields(enabled, days) {
  if (enabled === false) return { warrantyEnabled:false, warrantyDays:null, warranty:"Tanpa garansi" };
  if (enabled !== true || !Number.isSafeInteger(days) || days <= 0) return null;
  return { warrantyEnabled:true, warrantyDays:days, warranty:days + " hari" };
}

// Only convert legacy descriptions that have an unambiguous meaning.
export function readWarranty(item, inherit = false) {
  if (Object.hasOwn(item, "warrantyEnabled") || Object.hasOwn(item, "warrantyDays"))
    return warrantyFields(item.warrantyEnabled, item.warrantyDays);
  if (item.warranty != null && typeof item.warranty !== "string") return null;
  const text = item.warranty?.trim();
  if (!text) return inherit ? {} : warrantyFields(false);
  if (/^(?:tanpa garansi|tidak ada garansi|0(?: hari)?|[-–—])$/i.test(text)) return warrantyFields(false);
  const match = text.match(/^(?:garansi\s+)?(\d+)\s*hari$/i);
  if (match) return warrantyFields(true, Number(match[1]));
  return { warranty:text };
}

export function selectedDetails(p, option) {
  const override = readWarranty(option, true);
  const warranty = override?.warranty ? override : readWarranty(p);
  const intro = p.name + " • " + p.v + ".";
  const desc =
    option.desc ||
    (p.desc?.startsWith(intro)
      ? p.name + " • " + option.v + "." + p.desc.slice(intro.length)
      : p.desc);
  return {
    ...p,
    desc,
    v: option.v,
    price: option.price,
    duration: option.duration || option.v,
    ...warranty,
    stock: option.stock ?? p.stock,
  };
}
export function productOptions(product) {
  if (product.variants?.length) return product.variants;
  const options = [{ v: product.v || "", price: product.price ?? "" }];
  // Older listings only stored a second label for a three-month plan.
  if (product.extra)
    options.push({ v: product.extra, price: product.price * 3 });
  return options;
}

export function validateOptions(options) {
  if (!Array.isArray(options) || !options.length)
    return "Isi setidaknya satu variasi.";
  const names = new Set();
  for (const option of options) {
    const name =
      typeof option?.v === "string" ? option.v.trim().toLowerCase() : "";
    if (!name || name.length > 150)
      return "Nama variasi harus berisi 1–150 karakter.";
    if (names.has(name)) return "Nama setiap variasi harus berbeda.";
    names.add(name);
    if (
      option.stock != null &&
      (!Number.isSafeInteger(option.stock) ||
        option.stock < 0 ||
        option.stock > 1e12)
    )
      return "Stok variasi harus berupa bilangan bulat nonnegatif.";
    for (const [key, limit] of [
      ["desc", 2000],
      ["warranty", 500],
      ["duration", 100],
    ]) {
      const value = option[key];
      if (value != null && (typeof value !== "string" || value.length > limit))
        return "Periksa detail variasi.";
    }
    if (
      !Number.isSafeInteger(option.price) ||
      option.price < 1 ||
      option.price > 1e12
    )
      return "Harga tiap variasi harus berupa rupiah bulat di atas nol, maksimal Rp1 triliun.";
  }
  if (
    options.some((o) => o.stock != null) &&
    options.some((o) => o.stock == null)
  )
    return "Isi stok setiap variasi atau kosongkan semuanya untuk stok bersama.";
}

export function minimumPrice(p) {
  return productOptions(p).reduce(
    (min, item) => Math.min(min, item.price),
    Infinity,
  );
}
