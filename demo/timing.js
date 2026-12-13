'use strict';
// USD, whole dollars. Both choices use the same 12 months starting today.
function timing(monthly, now, later, months) {
  const amounts = [monthly,now,later];
  if (!amounts.every(n=>Number.isInteger(n)&&n>=0&&n<=10000000) ||
      !Number.isInteger(months)||months<1||months>11) return null;
  const missed = monthly * months;
  const cheaper = now - later;
  const immediate = 12 * monthly - now;
  const delayed = immediate - missed + cheaper;
  const gap = immediate - delayed;
  const choice = Math.max(immediate,delayed)<=0 ? 'hold' : gap===0 ? 'tie' : gap>0 ? 'now' : 'wait';
  return {missed,cheaper,immediate,delayed,gap,choice};
}
if(typeof module!=='undefined') module.exports = timing;
if(typeof document!=='undefined') {
 const byId = id=>document.getElementById(id);
 const inputs = ['monthly','now','later','months'].map(byId);
 const usd = n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
 function renderTiming() {
  const vals=inputs.map(e=>e.valueAsNumber);
  const x=timing(...vals);
  byId('timing-values').hidden=!x;
  byId('print-brief').disabled=!x;
  for(const field of inputs) field.setAttribute('aria-invalid',String(!field.validity.valid));
  const title=byId('timing-title');
  if(!x){title.textContent='Enter whole dollars from $0 to $10 million and a delay of 1 to 11 months.';return;}
  const [monthly,now,later,months]=vals;
  const lead=usd(Math.abs(x.gap));
  title.textContent=({hold:'Neither plan earns a positive return in year one.',tie:'Both plans have the same first-year return.',now:'Acting now is ahead by '+lead+'.',wait:'Waiting is ahead by '+lead+'.'})[x.choice];
  byId('missed').textContent=usd(x.missed);
  byId('offset').textContent=usd(Math.abs(x.cheaper));
  byId('offset-label').textContent=x.cheaper<0?'Extra work cost if delayed':'Lower work cost if delayed';
  byId('immediate').textContent=usd(x.immediate);
  byId('delayed').textContent=usd(x.delayed);
  byId('delay-label').textContent='Wait '+months+(months===1?' month':' months');
  byId('timing-note').textContent=x.choice==='hold'?'Revisit the scope or cost of the work before committing.':x.choice==='tie'?'Choose the safer release window.':x.choice==='wait'?'Confirm the later work cost and reserve the maintenance window.':'Check service limits and get approval before moving the work forward.';
  byId('assumptions').textContent='Assumes '+usd(monthly)+' monthly benefit, '+usd(now)+' work now or '+usd(later)+' after '+months+(months===1?' month.':' months.');
 }
 inputs.forEach(e=>e.addEventListener('input',renderTiming));
 byId('reset-timing').onclick=()=>{inputs.forEach(e=>e.value=e.defaultValue);renderTiming()};
 byId('print-brief').onclick=()=>window.print();
 renderTiming();
 byId('cost-of-inaction').hidden=false;
}
