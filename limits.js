// Maximum single numeric input accepted by the local transaction service.
export const maxUploadBytes = 5_000_000;
export const maxAmount = 1_000_000_000_000;
export const defaults = { platformPercent: 3, esc: 5000 };
export const minTopUp = 5000;
export const topUpPercent = 1;
export function transactionCost(price, settings, protectedPayment) {
  const platformFee = Math.round((price * settings.platformPercent) / 100);
  const escFee = protectedPayment ? settings.esc : 0;
  return { platformFee, escFee, total: price + platformFee + escFee };
}
export function topUpCost(amount) {
  if (!Number.isSafeInteger(amount) || amount < minTopUp || amount > maxAmount)
    return null;
  const fee = Math.round((amount * topUpPercent) / 100);
  return { fee, total: amount + fee };
}
