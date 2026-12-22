import { readWarranty } from "./variants.js";

export function warrantyPeriod(order) {
  if (!order.warranty && !order.warrantyEnabled) return null;
  const terms = readWarranty(order);
  if (!terms?.warrantyEnabled || ["Dibatalkan", "Dana dikembalikan"].includes(order.status)) return null;
  const start = order.confirmedAt ?? (order.status === "Selesai" ? order.completedAt : null);
  if (!Number.isFinite(start)) return { pending: true };
  const end = start + terms.warrantyDays * 86400000;
  return Number.isFinite(new Date(end).getTime()) ? { start, end } : null;
}

export const awaitingSeller = (r) =>
  !!r.price && ["Menunggu", "Dibayar", "Dana ditahan"].includes(r.status);
export const orderStatus = (r) =>
  awaitingSeller(r) ? "Menunggu konfirmasi" : r.status;
export const disputeOpensAt = (order) =>
  Number.isFinite(order.delivery?.t)
    ? order.delivery.t + 30 * 60 * 1000
    : Infinity;
export const reportDeadline = (r) =>
  Number.isFinite(r.delivery?.t)
    ? r.delivery.t + (r.esc ? 30 : 7) * 86400000
    : 0;
export const activeReport = (r) =>
  r.status === "Dispute" || (!!r.report && !r.report.closedAt);

export const releaseAt = (r) =>
  Number.isFinite(r.delivery?.t) ? r.delivery.t + 72 * 3600000 : Infinity;
export const due = (r, now) =>
  r.status === "Dikirim" && r.price > 0 && releaseAt(r) <= now && !r.esc;
export function settleDeliveries(data, now) {
  let changed = false;
  for (const r of data.rooms) {
    if (!due(r, now)) continue;
    r.status = "Selesai";
    r.completedAt = releaseAt(r);
    r.autoCompleted = true;
    data.logs.unshift({
      t: now,
      action: "Sistem - Pesanan #" + r.id + " selesai otomatis setelah 72 jam",
    });
    changed = true;
  }
  return changed;
}
export const releasable = (r) =>
  !!(
    r.esc &&
    r.price > 0 &&
    r.delivery &&
    ["Dikirim", "Menunggu rilis admin"].includes(r.status) &&
    !activeReport(r)
  );
