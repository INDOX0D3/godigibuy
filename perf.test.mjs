// Isolated synthetic benchmark. Never attach to a running SilkPort instance.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
const dir = mkdtempSync(join(tmpdir(),"silk-perf-")), port=48000+Math.floor(Math.random()*8000);
const child=spawn(process.execPath,["--max-old-space-size=512","--input-type=module","-e",
  'await import("./server.mjs");process.on("message",()=>process.send(process.resourceUsage()))'],{
  windowsHide:true,stdio:["ignore","pipe","inherit","ipc"],
  env:{...process.env,SILKPORT_DATA:dir,SILKPORT_EMPTY:"1",NODE_ENV:"test",PORT:String(port),
    SILKPORT_ADMIN_PASSWORD:randomUUID(),SILKPORT_ADMIN_NAME:"operator",SILKPORT_LOCAL_QRIS:"0",
    AUTOGOPAY_API_KEY:"",SILKPORT_SMTP_URL:"",SILKPORT_SITE_URL:"",SILKPORT_MAIL_FROM:"",HOST:"127.0.0.1"}});
const exit=once(child,"exit");
let db;
try {
  await once(child.stdout,"data",{signal:AbortSignal.timeout(15000)});
  db=new DatabaseSync(join(dir,"market.sqlite"));
  const obj=JSON.parse(db.prepare("SELECT data FROM market").get().data);
  const url="http://127.0.0.1:"+port+"/api";
  let stamp="initial";
  for (const count of [100,1000,5000]) {
    const t=Date.now();
    obj.rooms=Array.from({length:count},(_,i)=>({id:t-i,price:10000,status:"Selesai",
      completedAt:t-i,pid:1,s:obj.products[0].s,buyer:"fixture",name:"Test",v:"A",
      messages:Array(10).fill({who:"fixture",t,text:"x".repeat(100)})}));
    obj.version++;
    db.prepare("UPDATE market SET data=? WHERE id=1").run(JSON.stringify(obj));
    const first=await fetch(url,{headers:{"X-SilkPort-State":stamp}});
    stamp=first.headers.get("X-SilkPort-State");
    assert.equal((await first.json()).completed.length,count);
    for (const conditional of [false,true]){
      const samples=[];
      let bytes=0;
      await Promise.all(Array.from({length:8},async()=>{
        for(let i=0;i<10;i++){
          const start=performance.now();
          const res=await fetch(url,{headers:conditional?{"X-SilkPort-State":stamp}:{}});
          assert.equal(res.status,conditional?204:200);
          bytes+=(await res.arrayBuffer()).byteLength;
          samples.push(performance.now()-start);
        }
      }));
      samples.sort((a,b)=>a-b);
      const msg=once(child,"message");child.send("usage");
      const [usage]=await msg;
      console.log(JSON.stringify({count,conditional,n:samples.length,bytesPerResponse:bytes/80,
        p95:+samples[75].toFixed(1),p99:+samples[79].toFixed(1),peakMiB:Math.round(usage.maxRSS/1024)}));
    }
  }
} finally {
  db?.close();
  if(child.exitCode===null)child.kill();
  await exit;
  rmSync(dir,{recursive:true,force:true});
}
