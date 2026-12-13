const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {compact,full,example,parseAssessment,assess,icsReminder}=require('../assessment.js');
const sample=parseAssessment(full+'\n'+example);
test('public templates match the parser and preloaded scenario',()=>{
  assert.equal(fs.readFileSync(__dirname+'/../verispan-template.csv','utf8').trim(),compact);
  assert.deepEqual(parseAssessment(fs.readFileSync(__dirname+'/../verispan-example.csv','utf8')),sample);
  const x=assess(sample);
  assert.match(x.headline,/rose \$1,700.*10% less/);
  assert.match(x.explanation,/\$700 short/);
  assert.equal(x.delta,'$1,300 less');
  assert.equal(x.service,'Checks passed');
});
test('minimal file can never certify safety or after-credit results',()=>{
  const x=assess(parseAssessment('\ufeff'+compact+'\r\n"10",20,5,8\r\n'));
  assert.equal(x.service,'Evidence needed');
  assert.equal(x.delta,'$2 less');
  assert.match(x.scope,/Credits unconfirmed/);
});
test('service breaches outrank financial benefit',()=>{
  for(const patch of [{missing:1},{errors:1},{duplicates:1},{rush_p95_ms:351}]){
    const x=assess({...sample,...patch});assert.equal(x.service,'Hold');assert.match(x.headline,/Hold/);
  }
});
test('lost credits can reverse a gross saving',()=>{
  const x=assess({...sample,prior_credits_usd:2000});
  assert.equal(x.delta,'$1,300 more');
  assert.match(x.headline,/no gain after credits/);
});
test('invalid, extra and untrusted fields fail closed',()=>{
  for(const row of ['1,0,1,2','1,1.5,3,4','1,2,=1,2','1,2,2,-1','1,2,2,Infinity','1,2,2,2,extra','2,3,4,5\n2,3,4,5','3'.repeat(4100)])
    assert.throws(()=>parseAssessment(compact+'\n'+row));
  assert.throws(()=>parseAssessment(full+'\n'+example.replace('11700,0','11700,10001')));
  assert.throws(()=>parseAssessment(full+'\n'+example.replace('v1,','v3,')));
});
test('no network APIs, storage or raw HTML injection in assessment code',()=>{
  assert.doesNotMatch(fs.readFileSync(__dirname+'/../assessment.js','utf8'),/fetch\(|localStorage|sessionStorage|sendBeacon|XMLHttpRequest|\.innerHTML/);
  assert.match(fs.readFileSync(__dirname+'/../assessment.html','utf8'),/connect-src 'none'/);
});

test('every result says when to reassess',()=>{
  const x=assess(sample);
  assert.match(x.revisit,/volume per period reaches about 2,000,000 verified orders/);
  assert.match(assess({...sample,rush_p95_ms:351}).revisit,/failed check is fixed/);
  assert.match(assess(parseAssessment(compact+'\n"10",20,5,8\n')).revisit,/missing service evidence/);
  assert.match(assess({...sample,change_cost_usd:100}).revisit,/full traffic cycle/);
});

test('calendar reminder is a valid, escaped, local-only file',()=>{
  const x=icsReminder('2027-01-31','Charges rose $1,700; each order cost 10% less.','If volume reaches 2,000,000, re-run.',new Date('2026-12-13T10:00:00Z'));
  assert.match(x,/^BEGIN:VCALENDAR\r\n/);assert.match(x,/END:VCALENDAR\r\n$/);
  assert.match(x,/DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201/);
  assert.match(x.replace(/\r\n /g,''),/rose \$1\\,700\\; each/);
  for(const line of x.split('\r\n'))assert.ok(line.length<=75);
  assert.throws(()=>icsReminder('31/01/2027','a','b'),/valid date/);
  assert.doesNotMatch(x,/https?:/);
});
