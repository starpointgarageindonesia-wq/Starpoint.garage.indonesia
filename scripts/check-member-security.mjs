import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {strict as assert} from "node:assert";
import vm from "node:vm";

const source=await readFile(resolve("public/assets/member-security.js"),"utf8");
new vm.Script(source,{filename:"member-security.js"});
let calls=0,release;
const paymentOriginal=async function(){calls++;await new Promise(res=>{release=res;});return {ok:true};};
const context={
  window:{
    uploadPaymentProof:async()=>({ok:true}),
    rpc:paymentOriginal,
    clearSession(){context.state.session=null;},
    saveSession(d){context.state.session=d.session;},
    addEventListener(type,fn){if(type==="storage")context.onStorage=fn;},
    location:{reload(){context.reloadCount=(context.reloadCount||0)+1;}}
  },
  document:{readyState:"complete",addEventListener(){}},
  state:{
    session:{access_token:"dummy-test-jwt"},
    bookings:[{id:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",status:"pending",deposit_amount:50000,confirmed_dp:0,pending_dp:0}],
    history:[{id:"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",final_total:200000,amount_paid:50000,pending_payment:50000}],
    home:{}
  },
  Set,Date,Number,String,Array,Promise,Uint8Array,Error,
};
vm.runInNewContext(source,context);
const {magicMatches,validAmount,validatePayment}=context.window.SPGMemberSecurity;
assert.equal(magicMatches("image/jpeg",Uint8Array.from([255,216,255,224,1,2,3,4,5,6,7,8])),true);
assert.equal(magicMatches("image/jpeg",Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0])),false);
assert.equal(magicMatches("image/png",Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0])),true);
assert.equal(magicMatches("image/webp",Uint8Array.from([82,73,70,70,0,0,0,0,87,69,66,80])),true);
assert.equal(magicMatches("image/webp",Uint8Array.from([82,73,70,70,0,0,0,0,88,69,66,80])),false);
for(const amount of [-10,0,NaN,Infinity,100.5,1000000001,"50000"])assert.equal(validAmount(amount),false);
assert.equal(validAmount(50000),true);
const b={p_booking_id:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",p_method:"bank_transfer",p_amount:50000,
 p_proof_path:"cccccccc-cccc-cccc-cccc-cccccccccccc/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/1780000000000-abcdef12.jpg"};
const job={p_transaction_id:"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",p_method:"qris_manual",p_amount:100000};
assert.equal(validatePayment("member_submit_booking_payment",b,context.state).ok,true);
assert.equal(validatePayment("member_submit_booking_payment",{...b,p_amount:50001},context.state).ok,false);
assert.equal(validatePayment("member_submit_booking_payment",{...b,p_proof_path:"someother/path.jpg"},context.state).ok,false);
assert.equal(validatePayment("member_submit_job_payment",job,context.state).ok,true);
assert.equal(validatePayment("member_submit_job_payment",{...job,p_amount:100001},context.state).ok,false);
assert.equal(validatePayment("member_submit_job_payment",{...job,p_method:"cash"},context.state).ok,false);
assert.equal(validatePayment("member_submit_job_payment",{...job,p_transaction_id:"other-member-job"},context.state).ok,false);
assert.equal(validatePayment("member_submit_job_payment",job,{...context.state,session:null}).ok,false);
assert.equal(validatePayment("member_booking_quote",{},null).ok,true);
assert.ok(context.window.rpc.__spgSecure);
assert.ok(context.window.uploadPaymentProof.__spgSecure);
assert.ok(context.window.clearSession.__spgSecure);
assert.ok(context.window.saveSession.__spgSecure);
const first=context.window.rpc("member_submit_job_payment",job);
await assert.rejects(context.window.rpc("member_submit_job_payment",job),/sedang diproses/i);
release();
await first;
assert.equal(calls,1,"Duplicate payment RPC was invoked");
const ordinary=context.window.rpc("member_home",{});
release();await ordinary;
assert.equal(calls,2);
context.state.member={id:"member-old"};
context.state.history=[{id:"previous-user-history"}];
context.state.vouchers=[{code:"PRIVATE"}];
context.state.notifications=[{body:"PRIVATE"}];
context.state.home={active_job:{id:"private-job"}};
context.state.points={balance:99999};
context.window.clearSession();
assert.equal(context.state.session,null);
assert.equal(context.state.member,null);
assert.equal(context.state.history.length,0);
assert.equal(context.state.vouchers.length,0);
assert.equal(context.state.notifications.length,0);
assert.equal(context.state.home.active_job,undefined);
assert.equal(context.state.points.balance,0);
context.state.member={id:"previous-user"};
context.state.bookings=[{id:"secret-booking"}];
context.window.saveSession({session:{access_token:"new-user-session"}});
assert.equal(context.state.bookings.length,0,"Old user's booking must not survive account switch");
assert.equal(context.state.member,null,"Old user profile must be cleared before another user logs in");
assert.equal(context.state.session.access_token,"new-user-session");
context.state.history=[{id:"secret-history"}];
context.onStorage({key:"spg_member_session",oldValue:"old",newValue:"new"});
assert.equal(context.state.history.length,0,"Other-tab account switch must clear current Member data");
assert.equal(context.reloadCount,1,"Other-tab auth change triggers an identity-safe reload");
const head=await readFile(resolve("public/_headers"),"utf8");
for(const path of ["/member.html","/member-backup.html","/reset-password.html"])
 assert.ok(head.includes(path),"Missing security headers for "+path);
for(const h of ["Cache-Control: no-store","X-Frame-Options: DENY",
               "Content-Security-Policy: base-uri 'self'; frame-ancestors 'none'; object-src 'none'"])
 assert.ok(head.includes(h));
console.log("PASS: Payments, proof image safeguards, duplicate RPC guard, session logout, cross-account data isolation, and Member security headers.");
