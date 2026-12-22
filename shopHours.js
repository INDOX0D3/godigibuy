export const days = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
];
export function validInfo(info) {
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  return (
    info &&
    typeof info.bio === "string" &&
    info.bio.length <= 600 &&
    Array.isArray(info.hours) &&
    [0, 7].includes(info.hours.length) &&
    info.hours.every(
      (day) =>
        day &&
        ["closed", "all", "range"].includes(day.mode) &&
        typeof day.start === "string" &&
        typeof day.end === "string" &&
        time.test(day.start) &&
        time.test(day.end) &&
        (day.mode !== "range" || day.start < day.end),
    )
  );
}
const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function shopClock(hours, date = new Date()) {
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((x) => [x.type, x.value]),
  );
  const index = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(
    parts.weekday,
  );
  const today = hours?.[index],
    now = parts.hour + ":" + parts.minute;
  return {
    index,
    open:
      today?.mode === "all" ||
      (today?.mode === "range" && today.start <= now && now < today.end),
  };
}

export function shopStatus(data, name, now = Date.now()) {
  if (data.blocked?.includes(name)) return "suspended";
  if (data.shopPaused?.[name] === true) return "manual";
  const last = data.sellerActivity?.[name];
  if (!Number.isFinite(last) || now - last >= 86400000) return "inactive";
  const hours = data.shopInfo?.[name]?.hours;
  if (hours?.length && !shopClock(hours, new Date(now)).open) return "schedule";
  return "open";
}

export function warnShops(d, mail, now = Date.now()) {
  let changed = false;
  for (const [seller, last] of Object.entries(d.sellerActivity)) {
    if (
      now - last < 23 * 3600000 ||
      now - last >= 86400000 ||
      d.shopPaused?.[seller] ||
      d.blocked.includes(seller) ||
      d.warned?.[seller] === last
    )
      continue;
    (d.warned ??= {})[seller] = last;
    mail.alert(
      seller,
      "Toko akan tutup otomatis",
      "Aktif kembali di dashboard sebelum 24 jam sejak aktivitas terakhir agar toko tetap buka.",
      "seller",
    );
    changed = true;
  }
  return changed;
}

export function reputation(d, stores) {
  const stats = new Map();
  for (const r of d.rooms) {
    if (!stores.has(r.s)) continue;
    if (!stats.has(r.s))
      stats.set(r.s, { success: 0, finished: 0, minutes: 0, replies: 0 });
    const item = stats.get(r.s);
    if (
      r.price > 0 &&
      ["Selesai", "Dibatalkan", "Dana dikembalikan"].includes(r.status)
    ) {
      item.finished++;
      if (r.status === "Selesai") item.success++;
    }
    const start = r.messages.find((m) => m.who === r.buyer)?.t;
    if (!start) continue;
    const end = r.messages.find((m) => m.who === r.s && m.t >= start && m.t !== r.delivery?.t)?.t;
    if (end) {
      item.minutes += (end - start) / 60000;
      item.replies++;
    }
  }
  return Object.fromEntries(stats);
}
