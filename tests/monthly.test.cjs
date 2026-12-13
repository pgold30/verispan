const {test}=require('node:test');
const assert=require('node:assert/strict');
const monthlyReview=require('../demo/monthly.js');
test('two months of benefit recover the implementation cost only once',()=>{
 assert.deepEqual(monthlyReview('held'),{billed:11700,benefit:1300,net:600});
});
test('a partial regression leaves a payback gap',()=>{
 assert.deepEqual(monthlyReview('faded'),{billed:12740,benefit:260,net:-440});
});
test('incomplete bills stay pending and unknown scenarios fail',()=>{
 assert.deepEqual(monthlyReview('pending'),{billed:null,benefit:null,net:null});
 assert.throws(()=>monthlyReview('other'),RangeError);
});
