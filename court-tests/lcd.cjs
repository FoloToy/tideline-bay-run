const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const frame=require('../site/dist/badminton/court-lcd.js');
const source=fs.readFileSync(path.join(__dirname,'../firmware/main/pad_font.c'),'utf8');
const nonAscii=new Set(source.match(/--symbols (\S+)/u)[1]);
function verify(lines){
 assert.equal(lines.length,3);
 for(const line of lines){
   assert.equal(typeof line,'string');assert(Buffer.byteLength(line,'utf8')<=18,'18-byte MTU field: '+line);
   assert([...line].every(c=>c>=' '&&c<='~'||nonAscii.has(c)||/[一-鿿　-〿＀-￯·]/u.test(c)),'supported GB2312/ASCII glyphs: '+line);
 }
}
const actions=['home','next','connect','test','finishTest','play','resume','restart','again'];
const states=['bridge','idle','pair','ready','test','reserve','pause','over','point','net','serve','flight'];
if(require.main===module){
 let n=0;
 for(let id=0;id<4;id++)for(const state of states)for(const action of actions)
 for(const reason of ['net','out','in'])for(let mask=0;mask<16;mask++){
   verify(frame({state,id,next:(id+1)%4,action,reason,hits:100000,ready:mask&1,me:mask&2,won:mask&4,
     teammate:mask&8,outgoing:mask&1,canHit:mask&4,score:'6 : 7'}));n++;
 }
 console.log(n+' combinations fit the 3 original 18-byte LCD fields, printable ASCII and the original pad_font Chinese glyph coverage.');
}
module.exports=verify;
