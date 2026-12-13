'use strict';
// Fictional second month. Hold demand steady to isolate the change in cost.
function monthlyReview(scenario) {
  const unit = {held:9, faded:9.8, pending:null}[scenario];
  if (!['held','faded','pending'].includes(scenario)) throw new RangeError('Unknown example');
  const baseline = 13000, priorBenefit = 1300, implementation = 2000;
  const billed = unit === null ? null : Math.round(unit * 1300);
  const benefit = billed === null ? null : baseline - billed;
  const net = benefit === null ? null : priorBenefit + benefit - implementation;
  return {billed, benefit, net};
}
if(typeof module!=='undefined') module.exports=monthlyReview;
if(typeof document!=='undefined'){
  const get=id=>document.getElementById(id);
  const buttons=document.querySelectorAll('[data-case]');
  const money=n=>n===null?'Pending':'$'+n.toLocaleString('en-US');
  function show(mode){
    const {billed,benefit,net}=monthlyReview(mode);
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.case===mode)));
    get('headline').textContent=net===null?'Payback is still open.':net>=0?'The change paid back. '+money(net)+' ahead.':money(-net)+' left to break even.';
    get('case-name').textContent={held:'Savings held',faded:'Savings faded',pending:'Bill pending'}[mode];
    get('bill').textContent=money(billed);
    get('benefit').textContent=money(benefit);
    get('net').textContent=net===null?'Pending':(net<0?'−':'+')+money(Math.abs(net));
    get('result').textContent={
      held:'Cost stayed at $9 per 1,000 orders. December covered the $700 still outstanding and added $600 in net benefit.',
      faded:'Cost rose from $9 to $9.80 per 1,000 orders. Only $260 of benefit remained in December, down 80% from November.',
      pending:'The December bill is incomplete. November ended $700 short of payback. Leave the December result open until charges settle.'
    }[mode];
    get('finance').textContent={held:'Record $600 net benefit over two months. Check the next bill before projecting further.',faded:'Keep payback open. Update the forecast after the team explains the higher unit cost.',pending:'Wait for the full billing period. Keep the November result and exclude December from the total.'}[mode];
    get('engineering').textContent={held:'Keep the smaller setup. Repeat the rush test if demand changes.',faded:'Compare the latest configuration and rates with November before making another change.',pending:'Retain the order counts and service checks so finance can match them to the final bill.'}[mode];
  }
  buttons.forEach(b=>b.onclick=()=>show(b.dataset.case));
  get('cases').hidden=false;
  get('save-report').hidden=false;
  get('save-report').onclick=()=>window.print();
  show('held');
}
