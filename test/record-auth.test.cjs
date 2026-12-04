const fs=require('fs'),vm=require('vm'),assert=require('assert');
const data=new Map([['codingharu-session',JSON.stringify({role:'student',sid:'fake-student'})],['codingharu-auth',JSON.stringify({t:'fake-teacher'})]]);
const storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
const ctx={URL,JSON,Date,localStorage:{getItem:()=>null,setItem(){},removeItem(){}},sessionStorage:storage,document:{currentScript:{src:'https://example.test/record.js'},addEventListener(){}},location:{href:'https://example.test/'},setTimeout(){},addEventListener(){}};ctx.window=ctx;vm.runInNewContext(fs.readFileSync('record.js','utf8'),ctx);
assert.equal(data.has('codingharu-auth'),false);assert.equal(ctx.CHRecord.auth(),null);
ctx.CHRecord.setSession('teacher');ctx.CHRecord.setAuth({t:'fake-teacher'});assert.equal(ctx.CHRecord.auth().t,'fake-teacher');
ctx.CHRecord.setSession('student',{sid:'fake-student'});assert.equal(ctx.CHRecord.auth(),null);assert.equal(data.has('codingharu-auth'),false);
ctx.CHRecord.setSession('teacher');assert.equal(ctx.CHRecord.auth(),null);
console.log('PASS: stale teacher auth cleared on load/student login; student cannot reuse role/auth changes.');
