import assert from "node:assert/strict";
import { applyAction, availableFunds } from "./transactions.js";
import { settleDeliveries, warrantyPeriod } from "./orders.js";
import { sellerFunds, withdrawalQuote, transferAmount } from "./payout.js";
import { initial } from "./seed.js";
import { productOptions, selectedDetails } from "./variants.js";
import { shopStatus, warnShops, reputation } from "./shopHours.js";
import { transactionCost, topUpCost } from "./limits.js";
import { randomUUID } from "node:crypto";

{
  assert.equal(withdrawalQuote(14999), null);
  assert.equal(transferAmount({amount:12000}), 12000);
  const request = { ...withdrawalQuote(15000), s:"store", status:"Menunggu" };
  const ledger = { rooms:[{s:"store",price:20000,status:"Selesai"}], withdraw:[request] };
  assert.equal(transferAmount(request),10000);
  assert.equal(sellerFunds(ledger,"store").withdrawable,5000);
  request.status = "Disetujui";
  assert.equal(sellerFunds(ledger,"store").withdrawable,5000);
  request.status = "Ditolak";
  assert.equal(sellerFunds(ledger,"store").withdrawable,20000);
}
import { newestFirst, productLink, relatedProducts } from "./catalog.js";

const buyer = { name: "buyer", role: "buyer" };
const admin = { name: "admin", role: "admin" };
{
  const item = {id:1, c:7, game:"Top up game", name:"Valorant Points", status:"Approved", stock:1, s:"a"};
  const earlier = {...item, id:3, s:"b", publishedAt:10};
  const later = {...item, id:2, s:"c", name:"Roblox", publishedAt:20};
  assert.deepEqual([earlier,later].sort(newestFirst),[later,earlier]);
  const catalog = [
    item, later, earlier, {...item,s:"d",id:4,stock:0}, {...item,s:"e",id:5,status:"Pending"},
    {...item,s:"f",id:6}, {...item,s:"g",id:7,c:6}, {...item,id:8},
  ];
  assert.deepEqual(relatedProducts(catalog,[item],{f:"suspended"}),[earlier,later]);
  assert.equal(productLink({...item,variants:[{price:3000},{price:2000}]}),"#product/1/1");
}
const seller = { name: "seller", role: "seller" };
const sent = Date.now() - 3600000;
const deadline = sent + 72 * 3600000;
function fixture(esc) {
  const room = {
    id: 1,
    name: "test",
    s: seller.name,
    buyer: buyer.name,
    status: "Dikirim",
    esc,
    price: 50000,
    total: 56500,
    delivery: { t: sent },
    messages: [],
  };
  const data = { rooms: [room], withdraw: [], products: [], logs: [] };
  return {
    room,
    data,
    change: (user, patch) =>
      applyAction(data, user, "room", { id: 1, ...patch }, []),
    available: () => sellerFunds(data, seller.name).withdrawable,
  };
}
const confirm = { status: "Selesai" },
  release = { releaseFunds: true };
{
  const { data, room, change, available } = fixture(true);
  Object.assign(room, {
    custom: true,
    status: "Menunggu",
    delivery: undefined,
  });
  assert.equal(sellerFunds(data, seller.name).held, room.price);
  assert.equal(available(), 0);
  change(seller, { status: "Dibatalkan" });
  assert.equal(sellerFunds(data, seller.name).held, 0);
  assert.equal(available(), 0);
}
{
  const { data, available } = fixture(true);
  const adjust = (user, overrides = {}) =>
    applyAction(
      data,
      user,
      "adjustBalance",
      {
        account: seller.name,
        mode: "add",
        value: 20000,
        expected: 0,
        reason: "Koreksi uji",
        ...overrides,
      },
      [seller, buyer, admin],
    );
  assert.throws(() => adjust(buyer));
  assert.throws(() => adjust(seller));
  assert.throws(() => adjust(admin, { account: admin.name }));
  assert.throws(() => adjust(admin, { reason: "  " }));
  assert.throws(() => adjust(admin, { mode: "set", value: -1 }));
  adjust(admin);
  assert.throws(() => adjust(admin));
  assert.equal(available(), 20000);
  data.withdraw.push({ s: seller.name, amount: 5000, status: "Menunggu" });
  adjust(admin, { mode: "set", value: 0, expected: 15000 });
  assert.equal(available(), 0);
  assert.equal(sellerFunds(data, seller.name).held, 50000);
  assert.equal(data.withdraw[0].status, "Menunggu");
  assert.deepEqual(
    data.adjustments.map((x) => x.amount),
    [-15000, 20000],
  );
}
{
  const { data, available, change } = fixture(false);
  assert.equal(available(), 0);
  assert.throws(() => change(admin, release));
  assert.equal(settleDeliveries(data, deadline - 1), false);
  assert.equal(available(), 0);
  data.rooms[0].warranty = "7 hari";
  assert.equal(warrantyPeriod(data.rooms[0]).pending, true);
  assert.equal(settleDeliveries(data, deadline), true);
  assert.deepEqual(warrantyPeriod(data.rooms[0]), { start:deadline, end:deadline + 7 * 86400000 });
  assert.equal(available(), 50000);
  assert.equal(settleDeliveries(data, deadline + 1), false);
  assert.equal(data.logs.length, 1);
}
{
  const { available, change } = fixture(false);
  change(buyer, confirm);
  assert.equal(available(), 50000);
}
{
  const { data, available, change, room } = fixture(true);
  assert.equal(settleDeliveries(data, deadline + 1), false);
  change(buyer, confirm);
  assert.equal(room.status, "Menunggu rilis admin");
  Object.assign(room, {warrantyEnabled:true, warrantyDays:30});
  const period = warrantyPeriod(room);
  assert.deepEqual(period, {start:room.confirmedAt, end:room.confirmedAt + 30 * 86400000});
  assert.equal(settleDeliveries(data, deadline + 1), false);
  assert.equal(available(), 0);
  assert.throws(() => change(buyer, release));
  assert.throws(() => change(seller, release));
  assert.throws(() => change(buyer, confirm));
  change(admin, release);
  assert.deepEqual(warrantyPeriod(room), period);
  assert.equal(available(), 50000);
  assert.throws(() => change(admin, release));
  data.withdraw.push({ s: seller.name, status: "Menunggu", amount: 10000 });
  assert.equal(available(), 40000);
}
{
  const { data, available, change } = fixture(true);
  change(buyer, confirm);
  change(buyer, { status: "Dispute", reason: "Produk salah" });
  assert.throws(() => change(admin, release));
  assert.equal(settleDeliveries(data, deadline + 1), false);
  assert.equal(available(), 0);
  change(admin, { status: "Dana dikembalikan" });
  assert.equal(available(), 0);
}
{
  const { data, change, room } = fixture(true);
  data.topups = [{ buyer: buyer.name, amount: room.total }];
  room.method = "Saldo";
  room.pid = 25;
  data.products.push({ id: room.pid, stock: 0 });
  assert.equal(availableFunds(data, buyer), 0);
  change(buyer, { status: "Dispute", reason: "Pengiriman salah" });
  change(admin, { status: "Dana dikembalikan" });
  assert.throws(() => change(admin, { status: "Dana dikembalikan" }));
  assert.equal(availableFunds(data, buyer), room.total);
  assert.equal(data.products[0].stock, 1);
}
{
  const { data } = fixture(false);
  const item = {
    id: 3,
    s: seller.name,
    c: 1,
    name: "Uji stok",
    stock: 4,
    revision: 1,
    price: 1000,
    v: "A",
    desc: "Pengujian",
    warranty: "7 hari",
    photo: "test",
  };
  data.products.push(item);
  const save = (patch) =>
    applyAction(
      data,
      seller,
      "product",
      { ...item, stock: 10, expectedStock: 4, expectedRevision: 1, ...patch },
      [],
    );
  assert.throws(() => save({ expectedStock: 5 }), /Stok berubah/);
  assert.equal(item.stock, 4);
  save({});
  assert.throws(() => save({ expectedStock: 10 }), /sudah diedit/);
}
console.log("Settlement, refund and concurrent product edit tests passed");

{
  const d = structuredClone(initial);
  const netflix = d.products.find((p) => p.art === "netflix");
  const plan = selectedDetails(netflix, productOptions(netflix)[1]);
  assert.equal(plan.price, 105000);
  assert.match(plan.desc, /3 bulan/);
  assert.doesNotMatch(plan.desc, /1 bulan/);
  assert.equal(transactionCost(plan.price, d, true).total, 113150);
  assert.equal(transactionCost(plan.price, d, false).total, 108150);
  assert.equal(topUpCost(4999), null);
  assert.deepEqual(topUpCost(5000), { fee: 50, total: 5050 });
  const users = [buyer, seller, admin];
  const call = (u, action, x) =>
    applyAction(d, u, action, x, users, () => "/api/file/test");
  d.sellerActivity = { seller: Date.now() - 23 * 3600000 };
  const notices = [];
  const mail = { alert: (...args) => notices.push(args) };
  warnShops(d, mail);
  warnShops(d, mail);
  assert.equal(notices.length, 1);
  assert.equal(shopStatus(d, "seller"), "open");
  d.blocked.push("seller");
  assert.equal(shopStatus(d, "seller"), "suspended");
  d.blocked = [];
  d.topups = [];
  const deposit = { amount: 20000, requestId: randomUUID() };
  assert.throws(() => call(buyer, "topup", { ...deposit, fee: 1 }));
  call(buyer, "topup", deposit);
  assert.throws(() => call(buyer, "topup", deposit));
  assert.throws(() => call(seller, "topup", deposit));
  assert.equal(availableFunds(d, buyer), 20000);
  const variants = [
    { v: "A", price: 1000, stock: 0 },
    {
      v: "B",
      price: 10000,
      stock: 1,
      desc: "Uji",
      warranty: "30 hari",
      duration: "3 bulan",
    },
  ];
  const item = {
    variants,
    stock: 1,
    game: "Item game",
    c: 7,
    name: "Paket",
    desc: "Umum",
    warranty: "7 hari",
    eta: "10 menit",
  };
  for (const warrantyDays of [0, -1, 1.5, "7", null]) {
    assert.throws(() => call(seller, "product", { ...item, warrantyEnabled: true, warrantyDays }), /Durasi garansi/);
  }
  call(seller, "product", item);
  const p = d.products[0];
  assert.equal(p.warrantyDays, 7);
  assert.equal(p.variants[1].warrantyDays, 30);
  assert.equal(selectedDetails(p, { ...p.variants[1], warrantyEnabled: false }).warranty, "Tanpa garansi");
  assert.equal(p.status, "Pending");
  assert.equal(selectedDetails(p, p.variants[1]).warranty, "30 hari");
  assert.throws(() =>
    call(seller, "moderate", { id: p.id, status: "Approved" }),
  );
  call(admin, "moderate", { id: p.id, status: "Approved" });
  const order = {
    id: Date.now() + 1,
    pid: p.id,
    v: "B",
    method: "Saldo",
    esc: true,
    total: 15300,
  };
  for (const invalid of [
    { total: 1 },
    { platformFee: 0 },
    { price: 1 },
    { v: "A" },
    { method: "other" },
  ])
    assert.throws(() => call(buyer, "order", { ...order, ...invalid }));
  assert.equal(p.stock, 1);
  call(buyer, "order", order);
  assert.throws(() => call(buyer, "order", order));
  assert.throws(() => call(buyer, "order", { ...order, id: order.id + 1 }));
  assert.equal(p.variants[1].stock, 0);
  const original = p.variants[1];
  p.variants[1] = {...original, warrantyDays:5, warranty:"5 hari"};
  assert.equal(d.rooms[0].warrantyDays, 30);
  assert.equal(d.rooms[0].warranty, "30 hari");
  p.variants[1] = original;
  assert.equal(availableFunds(d, buyer), 4700);
  d.shopPaused = { seller: true };
  const change = (u, x) => call(u, "room", { id: order.id, ...x });
  assert.throws(() =>
    change({ role: "buyer", name: "other" }, { message: { text: "test" } }),
  );
  assert.throws(() => change(buyer, { status: "Disetujui" }));
  change(seller, { status: "Disetujui" });
  change(seller, { status: "Dikirim", delivery: { text: "detail" } });
  assert.throws(() => change(buyer, { status: "Dispute", reason: "test" }));
  d.rooms[0].delivery.t -= 1800001;
  change(buyer, { status: "Dispute", reason: "test" });
  change(admin, { status: "Dana dikembalikan" });
  assert.throws(() => change(admin, { status: "Dana dikembalikan" }));
  assert.equal(p.variants[1].stock, 1);
  assert.equal(availableFunds(d, buyer), 20000);
  assert.equal(reputation(d, new Set(["seller"])).seller.success, 0);
  const recipient = { name: "other", role: "buyer" };
  users.push(recipient);
  const deal = {
    id: order.id + 2,
    custom: true,
    name: "Jasa",
    note: "Hasil",
    price: 10000,
    s: "other",
    method: "QRIS",
    total: 15300,
  };
  assert.throws(() => call(buyer, "order", deal));
  call(buyer, "order", { ...deal, agreed: true });
  assert.throws(() =>
    call(recipient, "room", { id: deal.id, status: "Disetujui" }),
  );
  call(recipient, "room", { id: deal.id, status: "Disetujui", agreed: true });
  assert.equal(reputation(d, new Set(["seller"])).other, undefined);
  console.log(
    "Variant stock, fees, activity warnings, consent, replay, roles and dispute refund OK",
  );
}
