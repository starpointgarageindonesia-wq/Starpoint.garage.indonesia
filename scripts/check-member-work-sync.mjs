import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {strict as assert} from "node:assert";
import vm from "node:vm";

const source=await readFile(resolve("public/assets/member-work-sync.js"),"utf8");
new vm.Script(source,{filename:"member-work-sync.js"});
const appState={
  session:{access_token:"dummy-test-only"},
  page:"booking",
  bookings:[{id:"booking-1",status:"pending",scheduled_at:"2026-12-24T10:00:00Z"}],
  history:[{id:"transaction-1",work_status:"pending",payment_status:"unpaid",amount_paid:0,final_total:120000}],
  notifications:[]
};
const elements={};
const doc={
  readyState:"loading",
  hidden:false,
  addEventListener(){},
  getElementById(id){return elements[id]||null}
};
const sandbox={
  window:{},
  document:doc,
  navigator:{onLine:true},
  state:appState,
  setInterval(){return 1;},
  clearInterval(){},
  Date,Number,String,Array,Promise,JSON,Intl
};
vm.runInNewContext(source,sandbox);
const {workDigest,canRefreshPage,applyResults}=sandbox.window.SPGWorkSync;
assert.equal(canRefreshPage("home"),true);
assert.equal(canRefreshPage("booking"),true);
assert.equal(canRefreshPage("history"),true);
assert.equal(canRefreshPage("reward"),false);
assert.equal(canRefreshPage("account"),false);
const before=workDigest(appState.bookings,appState.history);
assert.equal(before,workDigest([...appState.bookings], [...appState.history]));
assert.notEqual(before,workDigest(appState.bookings,[{...appState.history[0],work_status:"in_progress"}]));
assert.notEqual(before,workDigest([{...appState.bookings[0],status:"confirmed"}],appState.history));
assert.notEqual(before,workDigest(appState.bookings,[{...appState.history[0],payment_status:"paid"}]));
assert.equal(before,workDigest(appState.bookings.map(x=>({...x,note:"ignored"})),appState.history));
let result=applyResults(before,[
  {status:"fulfilled",value:[{...appState.bookings[0],status:"confirmed"}]},
  {status:"fulfilled",value:[{...appState.history[0],work_status:"in_progress"}]},
  {status:"fulfilled",value:[{id:"notification-1",read_at:null}]}
]);
assert.equal(result.ok,true);assert.equal(result.changed,true);assert.equal(result.partial,false);
assert.equal(appState.bookings[0].status,"confirmed");
assert.equal(appState.history[0].work_status,"in_progress");
const after=workDigest(appState.bookings,appState.history);
result=applyResults(after,[
  {status:"rejected",reason:Error("network unavailable")},
  {status:"fulfilled",value:[{...appState.history[0],work_status:"completed",payment_status:"paid"}]},
  {status:"rejected",reason:Error("notifications unavailable")}
]);
assert.equal(result.ok,false);assert.equal(result.partial,true);assert.equal(result.changed,true);
assert.equal(appState.bookings[0].status,"confirmed","Do not erase booking data on an RPC failure");
assert.equal(appState.history[0].work_status,"completed");
result=applyResults(workDigest(appState.bookings,appState.history),[
  {status:"fulfilled",value:{error:"not array"}},
  {status:"fulfilled",value:null},
  {status:"fulfilled",value:[]}
]);
assert.equal(result.ok,false);
assert.equal(appState.history[0].work_status,"completed","Invalid RPC payload must not overwrite last known-good status");
for(const needle of ["document.addEventListener(\"visibilitychange\"","window.addEventListener(\"online\"","document.getElementById(\"sheetRoot\")","currentModalOpen()","member_bookings","member_history","member_notifications"])assert.ok(source.includes(needle),needle+" integration missing");
console.log("PASS: Member work sync reacts to booking and technician status, payment changes, partial RPC failures, tab resume, and modal-safe UI updates.");
