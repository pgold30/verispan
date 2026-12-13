const {test}=require('node:test');
const assert=require('node:assert/strict');
const timing=require('../demo/timing.js');
test('monthly benefits missed are offset by cheaper work',()=>{
 assert.deepEqual(timing(500,2000,800,3),{missed:1500,cheaper:1200,immediate:4000,delayed:3700,gap:300,choice:'now'});
 assert.equal(timing(500,2000,800,1).gap,-700);
 assert.equal(timing(500,2000,800,1).choice,'wait');
});
test('tie, hold and increased costs',()=>{
 assert.equal(timing(400,2000,800,3).choice,'tie');
 assert.equal(timing(100,2000,1800,3).choice,'hold');
 assert.equal(timing(500,2000,2500,3).gap,2000);
 assert.equal(timing(0,0,0,1).choice,'hold');
});
test('reject invalid or out-of-horizon inputs',()=>{
 for(const m of [0,12,1.2,NaN])assert.equal(timing(1,1,1,m),null);
 for(const n of [-1,0.1,NaN,Infinity,10000001])assert.equal(timing(n,1,1,1),null);
});
