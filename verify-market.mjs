// Read-only inspection. Projections exist only in RAM, including when auditing a backup.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { availableFunds } from "./transactions.js";
import { sellerFunds } from "./payout.js";
const input=process.argv[2];
assert(input,"Supply a detached SQLite backup");
const source=new DatabaseSync(input,{readOnly:true});
const shadow=new DatabaseSync(":memory:");
try {
  source.exec("BEGIN");
  assert.equal(source.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
  const d=JSON.parse(source.prepare("SELECT data FROM market WHERE id=1").get().data);
  const users=source.prepare("SELECT name,role FROM users").all();
  const issues={};
  const count=key=>issues[key]=(issues[key]||0)+1;
  const restored={...d};
  shadow.exec(`CREATE TABLE messages(room_pos INTEGER REFERENCES rooms(pos), seq INTEGER, payload TEXT NOT NULL, PRIMARY KEY(room_pos,seq));`);
  for (const table of ["rooms","products","qris","topups","withdraw","adjustments","logs"]){
    if(!Array.isArray(d[table]))continue;
    shadow.exec("CREATE TABLE "+table+"(pos INTEGER PRIMARY KEY, payload TEXT NOT NULL CHECK(json_valid(payload)))");
    const put=shadow.prepare("INSERT INTO "+table+" VALUES(?,?)");
    const message=shadow.prepare("INSERT INTO messages VALUES(?,?,?)");
    d[table].forEach((entry,pos)=>{
      const item=table==="rooms" && Array.isArray(entry.messages)?{...entry,messages:[]}:entry;
      put.run(pos,JSON.stringify(item));
      if(table==="rooms" && Array.isArray(entry.messages)){
        entry.messages.forEach((m,i)=>message.run(pos,i,JSON.stringify(m)));
      }
    });
    restored[table]=shadow.prepare("SELECT payload FROM "+table+" ORDER BY pos").all().map(x=>JSON.parse(x.payload));
  }
  for (const m of shadow.prepare("SELECT * FROM messages ORDER BY room_pos,seq").iterate())
    restored.rooms[m.room_pos].messages.push(JSON.parse(m.payload));
  assert(JSON.stringify(restored)===JSON.stringify(d),"Roundtrip mismatch");
  assert.equal(shadow.prepare("PRAGMA foreign_key_check").all().length,0);
  for(const u of users.filter(x=>["buyer","seller"].includes(x.role))){
    const value=availableFunds(d,u);
    assert(value===availableFunds(restored,u),"Balance mismatch");
    if(!Number.isSafeInteger(value)||value<0)count("invalidBalance");
    if(u.role==="seller"){
      const funds=sellerFunds(d,u.name);
      if(funds.balance<funds.held) count("sellerDeficit");
    }
  }
  const postings=new Map();
  for(const entry of [...d.rooms,...d.topups]){
    if(!entry.paymentRef)continue;
    if(postings.has(entry.paymentRef))count("duplicatePosting");
    postings.set(entry.paymentRef,entry);
  }
  const ids=new Set();
  for(const p of d.qris||[]){
    if(p.id && ids.has(p.id)) count("duplicateProviderId");
    if(p.id)ids.add(p.id);
    const entry=postings.get(p.ref);
    if(p.status==="settlement"){
      if(!entry || entry.total!==p.amount || entry.buyer!==p.name)count("settlementMismatch");
    } else if(entry)count("unexpectedPosting");
    if(p.status==="review")count("reviewRequired");
    postings.delete(p.ref);
  }
  if(postings.size)issues.unmatchedPostings=postings.size;
  for(const w of d.withdraw)if(w.netAmount!=null && w.netAmount+w.fee!==w.amount)count("withdrawalMismatch");
  for(const r of d.rooms)if(r.price && r.platformFee!=null &&
    r.price+r.platformFee+(r.escFee||0)+(r.paymentCode||0)!==r.total)count("orderMismatch");
  const used=new Set();
  const collect=value=>{
    if(typeof value==="string" && value.startsWith("/api/file/"))used.add(value.slice(10));
    else if(value && typeof value==="object")Object.values(value).forEach(collect);
  };
  collect(d);
  for(const r of source.prepare("SELECT data FROM discussion").iterate())collect(JSON.parse(r.data));
  for(const f of source.prepare("SELECT id FROM files").iterate())
    if(!used.delete(f.id))count("unreferencedFileCandidates");
  if(used.size)issues.unresolvedFileReferences=used.size;
  console.log("Roundtrip, balances, integrity OK. Follow-up counts:",issues);
  if(Object.keys(issues).length)process.exitCode=2;
} finally {shadow.close();source.close()}
