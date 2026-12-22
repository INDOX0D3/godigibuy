import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

process.env.AUTOGOPAY_API_KEY = "offline";
const { setup, previewCode, visible } = await import("./local-qris.mjs");

test("Status without amount needs an exact merchant match and credits only once", async t => {
  const ref = randomUUID();
  let market = { blocked:[], logs:[], products:[], topups:[], rooms:[], qris:[{
    ref, id:"test-id", action:"topup", status:"review", name:"buyer_test",
    code:478, amount:10578, invoice:{base:10000,fee:100},
    x:{amount:10000,total:10100,fee:100,requestId:randomUUID()},
  }] };
  const payments = setup({
    transaction:run => run(), load:() => structuredClone(market), persist:d => {market=d;},
    accounts:() => [], mail:{account:()=>({role:"buyer"}),alert(){}}, background:false,
  });
  const transactions = [{id:"another",amount:10578,status:"settlement",currency:"IDR",payment_type:"qris"}];
  t.mock.method(globalThis, "fetch", async url => Response.json({success:true,
    data:url.endsWith("/transactions") ? {transactions} :
      {transaction_id:"test-id",transaction_status:"settlement"}}));
  await assert.rejects(payments.sync(ref));
  assert.equal(market.topups.length,0);
  transactions.push({...transactions[0],id:"test-id"});
  await Promise.all([payments.sync(ref),payments.sync(ref)]);
  assert.equal(market.topups.length,1);
  assert.equal(market.topups[0].amount,10000);
  assert.equal(market.qris[0].status,"settlement");
});

test("Expired QRIS only unlocks after a matching terminal response", async t => {
  const user = { role: "buyer", name: "buyer_test" };
  let market = { version: 1, blocked: [], rooms: [], products: [], topups: [], logs: [], qris: [] };
  const payments = setup({
    transaction: run => run(), load: () => structuredClone(market),
    persist: next => { next.version++; market = next; },
    accounts: () => [user],
  });
  market.qris.push({
    name: user.name, ref: randomUUID(), id: "expired-id", status: "pending",
    time: Date.now() - 41 * 60000, amount: 5050, action: "topup", x: { amount: 5000 },
  });
  let generated = 0;
  let reply;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const body = JSON.parse(options.body);
    if (url.endsWith("/generate")) {
      generated++;
      return Response.json({ success: true, data: {
        transaction_id: "new-id", order_id: "new-order", transaction_status: "pending",
        amount: body.amount, qr_string: "offline-test",
      } });
    }
    assert.equal(body.transaction_id, "expired-id");
    if (url.endsWith("/cancel")) return Response.json({ success: true });
    assert.ok(url.endsWith("/status"));
    return Response.json({ success: false, data: reply });
  });
  const code = previewCode(market, user.name);
  const payload = { requestId: randomUUID(), amount: 5000, fee: 50, total: 5050,
    qrisCode: code, qrisTotal: 5050 + code };
  const create = () => payments.create(user, market.version, "topup", payload);
  for (reply of [
    { transaction_id: "unrelated", transaction_status: "cancel" },
    { transaction_id: "expired-id", transaction_status: "settlement" },
  ]) {
    await assert.rejects(create, { status: 409 });
    assert.equal(generated, 0);
  }
  reply = { transaction_id: "expired-id", transaction_status: "cancel" };
  await create();
  assert.equal(visible(market, user.name).qr, "offline-test");
  assert.equal(market.qris[1].status, "expire");
  assert.equal(market.topups.length, 0);
  await assert.rejects(create, { status: 409 });
  assert.equal(generated, 1);
});
