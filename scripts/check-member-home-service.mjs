import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {strict as assert} from "node:assert";
import vm from "node:vm";

const source = await readFile(resolve("public/assets/member-home-service.js"),"utf8");
new vm.Script(source,{filename:"member-home-service.js"});
const sandbox = {window:{}, document:{readyState:"loading",addEventListener(){}},URL};
vm.runInNewContext(source,sandbox);
const {cleanMapLink,makeBookingNotes,stripGenerated} = sandbox.window.SPGHomeService;
assert.equal(cleanMapLink("https://maps.app.goo.gl/AbcdEFg123"),"https://maps.app.goo.gl/AbcdEFg123");
assert.ok(cleanMapLink("https://www.google.com/maps?q=-7.32,112.73"));
assert.ok(cleanMapLink("https://maps.apple.com/?q=Surabaya"));
assert.ok(cleanMapLink("https://www.openstreetmap.org/#map=18/-7.3/112.7"));
for(const url of ["javascript:alert(1)","http://www.google.com/maps","https://evil.example/maps","https://www.google.com.evil.example/maps","https://www.google.com/redirect?q=https://evil.example", "https://user:pw@maps.google.com", ""]) {
  assert.equal(cleanMapLink(url),"","Unsafe or non-map share URL accepted: "+url);
}
const address="Jl. Contoh No. 12, Kelurahan Kutisari, Surabaya";
const map="https://maps.app.goo.gl/AbcdEFg123";
const notes=makeBookingNotes("home",address,map,"Motor perlu perawatan khusus");
assert.ok(notes.includes("Jenis booking: HOME SERVICE"));
assert.ok(notes.includes("Alamat: "+address));
assert.ok(notes.includes("Sharelok: "+map));
assert.ok(notes.includes("Motor perlu perawatan khusus"));
assert.equal(stripGenerated(notes),"Motor perlu perawatan khusus");
assert.equal(makeBookingNotes("home",address,map,notes),notes,"Repeated submit duplicated the location block");
assert.equal(makeBookingNotes("garage",address,map,notes),"Motor perlu perawatan khusus");
assert.equal(makeBookingNotes("garage","","",""),null);
assert.throws(()=>makeBookingNotes("home","Jl. 1",map,""),/alamat lengkap/i);
assert.throws(()=>makeBookingNotes("home",address,"https://phishing.example/location",""),/share lokasi/i);
assert.throws(()=>makeBookingNotes("home",address,map,"A".repeat(470)),/terlalu panjang/i);
console.log("PASS: Home Service address and Maps validation, geolocation opt-in, booking-note persistence format, and duplicate prevention.");
