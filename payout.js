export const minimumWithdrawal = 15000;
export const withdrawalFee = 5000;

export function withdrawalQuote(amount) {
  if (!Number.isSafeInteger(amount) || amount < minimumWithdrawal) return null;
  return { amount, fee: withdrawalFee, netAmount: amount - withdrawalFee };
}

// Requests made before withdrawal fees were introduced keep their original amount.
export const transferAmount = w => w.netAmount ?? w.amount;

export function payoutError({ bank, number, holder }) {
  if (typeof bank !== "string" || !bank.trim())
    return "Pilih nama bank dari daftar.";
  if (typeof number !== "string" || !/^\d{5,30}$/.test(number))
    return "Nomor rekening harus terdiri dari 5–30 digit.";
  if (typeof holder !== "string" || !holder.trim() || holder.length > 100)
    return "Isi nama pemilik rekening.";
}

export function adjustments(data, name) {
  return (data.adjustments || []).reduce(
    (sum, entry) => entry.account === name ? sum + entry.amount : sum, 0,
  );
}

export function sellerFunds(data, seller) {
  const sales = data.rooms.filter(
    (r) =>
      r.s === seller &&
      r.price &&
      [
        "Dibayar",
        "Menunggu",
        "Dana ditahan",
        "Disetujui",
        "Dikirim",
        "Menunggu rilis admin",
        "Dispute",
        "Selesai",
      ].includes(r.status),
  );
  const paid = data.withdraw
    .filter((w) => w.s === seller && w.status !== "Ditolak")
    .reduce((sum, w) => sum + w.amount, 0);
  const earned = sales
    .filter((r) => r.status === "Selesai")
    .reduce((sum, r) => sum + r.price, 0);
  const held = sales
    .filter((r) => r.status !== "Selesai")
    .reduce((sum, r) => sum + r.price, 0);
  const available = earned - paid + adjustments(data, seller);
  return {
    sales,
    balance: available + held,
    held,
    withdrawable: Math.max(0, available),
  };
}
