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

test("Review retry verifies evidence, requires admin and credits once after recovery", async t => {
  const ref=randomUUID(), admin={role:"admin",name:"operator"};
  let d={rooms:[],products:[],logs:[],blocked:["buyer_test"],topups:[],qris:[{
    ref,id:"retry-id",action:"topup",status:"pending",name:"buyer_test",code:478,
    amount:10578,invoice:{base:10000,fee:100},x:{amount:10000,total:10100,fee:100,requestId:randomUUID()}
  }]};
  const payments=setup({transaction:fn=>fn(),load:()=>structuredClone(d),persist:v=>{d=v},
    accounts:()=>[],mail:{account:()=>({role:"buyer"}),alert(){}},background:false});
  t.mock.method(globalThis,"fetch",async()=>Response.json({success:true,data:{
    transaction_id:"retry-id",amount:10578,transaction_status:"settlement"}}));
  await assert.rejects(payments.sync(ref));
  assert.equal(d.qris[0].status,"review");
  assert.equal(d.topups.length,0);
  await assert.rejects(payments.retry({role:"seller"},ref),{status:403});
  d.blocked=[];
  const results=await Promise.allSettled([payments.retry(admin,ref),payments.retry(admin,ref)]);
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
  assert.equal(d.qris[0].status,"settlement");
  assert.equal(d.qris[0].reason,undefined);
  await assert.rejects(payments.retry(admin,ref));
  assert.equal(d.topups.length,1);
  assert.equal(d.topups[0].amount,10000);
});

import { initial } from "./seed.js";
test("Order keeps invoice warranty after restart, rejects changed price and settles once",async t=>{
  const user={name:"buyer_test",role:"buyer"}, seller={name:"seller_test",role:"seller"};
  let market={...structuredClone(initial),version:1,qris:[],rooms:[],sellerActivity:{seller_test:Date.now()},
    products:[{id:11,name:"Fixture",s:seller.name,stock:2,status:"Approved",v:"A",price:10000,warranty:"7 hari"}]};
  const start=()=>setup({transaction:fn=>fn(),load:()=>structuredClone(market),
    persist:d=>{market=d;market.version++},accounts:()=>[user,seller],mail:{account:()=>user,alert(){}},background:false});
  const code=previewCode(market,user.name,10300);
  t.mock.method(globalThis,"fetch",async url=>Response.json({success:true,data:{
    transaction_id:"test-order",order_id:"invoice",amount:10300+code,qr_string:"fixture",
    transaction_status:url.endsWith("/generate")?"pending":"settlement"}}));
  await start().create(user,1,"order",{pid:11,id:Date.now(),v:"A",price:10000,method:"QRIS",
    total:10300,qrisCode:code,qrisTotal:10300+code,esc:false});
  market.products[0].warranty="30 hari";
  market.products[0].price=15000;
  const ref=market.qris[0].ref;
  await start().manage(user,ref,"check");
  assert.equal(market.qris[0].status,"review");
  assert.equal(market.products[0].stock,2);
  market.products[0].price=10000;
  await start().retry({role:"admin",name:"operator"},ref);
  assert.equal(market.rooms.length,1);
  assert.equal(market.rooms[0].warrantyDays,7);
  assert.equal(market.rooms[0].total,10300+code);
  assert.equal(market.products[0].stock,1);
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
