'use strict';
const compact='prior_verified,current_verified,prior_usd,current_usd';
const full='schema,origin,period_hours,'+compact+',prior_credits_usd,current_credits_usd,rush_limit_ms,rush_p95_ms,missing,duplicates,errors,change_cost_usd';
const example='v1,example,720,1000000,1300000,10000,11700,0,0,350,180,0,0,0,2000';
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:0,maximumFractionDigits:7});
const money=n=>n>0&&n<.0000001?'<$0.0000001':usd.format(n);
const num=n=>n.toLocaleString('en-US');
function parseAssessment(text){
  if(typeof text!=='string'||text.length>4096)throw Error('Use a summary CSV of at most 4 KB.');
  const rows=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
  if(rows.length!==2)throw Error('Use just the header and one row of totals for a single workload.');
  const [header,row]=rows.map(r=>r.split(',').map(s=>s.trim().replace(/^"([^"]*)"$/,'$1')));
  const simple=header.join(',')===compact;
  if((!simple&&header.join(',')!==full)||row.length!==header.length)
    throw Error('Use the template columns in order, with one plain number per cell. Remove commas inside numbers.');
  const d={};
  header.forEach((key,i)=>{
    const s=row[i];
    if(key==='schema'||key==='origin'){
      if(key==='schema'?s!=='v1':!['example','lab','review'].includes(s))throw Error('Use v1 and mark the origin review, lab or example.');
      d[key]=s;
      return;
    }
    const required=compact.split(',').includes(key)||key==='period_hours';
    if(!required&&s==='')return;
    const n=Number(s);
    if(!/^\d+(?:\.\d{1,9})?$/.test(s)||!Number.isFinite(n)||n>1e10||
      (/verified$|^(missing|duplicates|errors)$/.test(key)&&!Number.isSafeInteger(n))||
      ((key.endsWith('verified')||key==='rush_limit_ms'||key==='period_hours')&&n===0)||
      (key==='period_hours'&&n>8784))throw Error('Check '+key+'. Enter plain numbers, with at least one verified order per period.');
    d[key]=n;
  });
  for(const key of ['prior','current'])if(d[key+'_credits_usd']>d[key+'_usd'])
    throw Error('Credits exceed charges. Check the same workload and period with Finance.');
  return d;
}
function assess(d){
  const a=d.prior_usd/d.prior_verified,b=d.current_usd/d.current_verified;
  const ratio=d.current_verified/d.prior_verified;
  const gross=d.prior_usd*ratio-d.current_usd;
  const credits=d.prior_credits_usd!=null&&d.current_credits_usd!=null;
  const net=credits?(d.prior_usd-d.prior_credits_usd)*ratio-(d.current_usd-d.current_credits_usd):null;
  const missing=['rush_limit_ms','rush_p95_ms','missing','duplicates','errors'].filter(k=>d[k]==null);
  const slow=d.rush_p95_ms>d.rush_limit_ms;
  const issues=[['missing','missing orders'],['duplicates','duplicate orders'],['errors','request errors']].filter(([k])=>d[k]>0).map(([k,v])=>num(d[k])+' '+v);
  const failed=slow||issues.length>0;
  const service=failed?'Hold':missing.length?'Evidence needed':'Checks passed';
  const latency=d.rush_p95_ms!=null&&d.rush_limit_ms!=null?'Rush p95 '+d.rush_p95_ms+' ms vs. '+d.rush_limit_ms+' ms target. ':'';
  const quality=latency+(issues.length?issues.join(' · '):missing.length?
    'Check '+[missing.some(k=>k.startsWith('rush'))?'rush latency and target':'',missing.some(k=>!k.startsWith('rush'))?'order integrity and errors':''].filter(Boolean).join(', ')+'.':
    'No errors, missing or duplicate orders reported.');
  const change=d.current_usd-d.prior_usd;
  const diff=net??gross;
  const changeText=Math.abs(change)<1e-8?'Charges stayed flat.':'Charges '+(change>0?'rose ':'fell ')+money(Math.abs(change))+'.';
  const percent=a>0?Math.abs((a-b)/a*100):null;
  const unitText=Math.abs(gross)<1e-8?'Unit cost stayed flat.':(percent==null?'Unit cost increased from zero.':
    'Each order cost '+(percent<.1?'<0.1':num(+percent.toFixed(1)))+'% '+(gross>0?'less.':'more.'));
  let headline=changeText+' '+unitText;
  let explanation='The two periods had different order volumes. Compare both at the current volume to see the unit cost effect.';
  if(d.current_verified===d.prior_verified)explanation='Both periods have the same number of verified orders. Check what else changed before assigning the difference to this release.';
  let gap='The free check compares your totals. The paid review examines whether the change caused the difference and whether the work will pay back.';
  if(!credits)gap='Your totals show the change in gross unit cost. We check billing records, discounts and credits to see whether that change reaches the invoice.';
  if(net!==null&&net<=0&&gross>0){
    headline='Lower unit cost, no gain after credits.';
    explanation='Changes in credits offset the lower gross cost at equal volume.';
    gap='We trace which credits changed and whether the benefit is likely to persist.';
  }else if(net!=null&&net>0&&d.change_cost_usd>net){
    headline=changeText+' '+unitText;
    explanation='At equal volume, the '+money(net)+' benefit falls '+money(d.change_cost_usd-net)+' short of the '+money(d.change_cost_usd)+' one-time cost in this period.';
  }
  if(failed){
    headline='Hold the change. A service check failed.';
    explanation=changeText+' '+unitText+' Keep the healthy version while you investigate.';
    gap='We identify the failed check, propose a safer alternative and define the test and rollback conditions your team would need.';
  }else if(!missing.length&&net>0&&d.change_cost_usd!=null&&d.change_cost_usd<=net){
    explanation='At the same order volume, '+money(net-d.change_cost_usd)+' remains after '+money(d.change_cost_usd)+' in one-time costs. Confirm the cause before claiming savings.';
  }
  let revisit='Re-run after one full traffic cycle, including quiet hours, before you count this as a saving.';
  if(failed)revisit='After the failed check is fixed and a retest passes. Keep the healthy version until then.';
  else if(missing.length)revisit='Once the missing service evidence is added. Until then, treat the result as unconfirmed.';
  else if(net!=null&&net>0&&d.change_cost_usd>net){
    const orders=d.change_cost_usd/net*d.current_verified;
    const p=Math.pow(10,Math.floor(Math.log10(orders))-1);
    revisit='If volume per period reaches about '+num(Math.ceil(orders/p)*p)+' verified orders, the benefit would cover the one-time cost.';
  }
  return {headline,explanation,service,quality,gap,revisit,
    source:(d.origin==='example'?'Fictional sample':d.origin==='lab'?'Synthetic lab data':'Your CSV · Self-reported')+(d.period_hours?' · '+num(d.period_hours)+' hours per period':''),
    unit:money(a*1000)+' → '+money(b*1000),
    volume:num(d.prior_verified)+' → '+num(d.current_verified)+' verified orders. Before credits.',
    delta:Math.abs(diff)<1e-8?'No difference':money(Math.abs(diff))+(diff>0?' less':' more'),
    basis:(credits?'After credits':'Before credits')+' at '+num(d.current_verified)+' orders, before implementation costs.',
    scope:'Assumes comparable periods and traffic. '+(missing.length?'Service evidence is incomplete. ':'')+(credits?'':'Credits unconfirmed. ')+ 'This is an estimate, not a verified saving.'};
}
function icsText(t){return String(t).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n')}
function icsFold(line){const out=[];let rest=line;while(rest.length>73){out.push(rest.slice(0,73));rest=' '+rest.slice(73)}out.push(rest);return out.join('\r\n')}
function icsReminder(date,headline,revisit,now){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Choose a valid date.');
  const start=date.replace(/-/g,'');
  const end=new Date(Date.UTC(+date.slice(0,4),+date.slice(5,7)-1,+date.slice(8,10)+1)).toISOString().slice(0,10).replace(/-/g,'');
  const stamp=(now||new Date()).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Verispan//Assessment//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT',
    'UID:reassess-'+start+'-'+stamp+'@verispan','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+start,'DTEND;VALUE=DATE:'+end,
    'SUMMARY:'+icsText('Reassess your cloud change'),
    'DESCRIPTION:'+icsText('Result then: '+headline+'\nReassess when: '+revisit+'\nThis was a self-check estimate, not a verified saving. Check your own billing before counting it.'),
    'END:VEVENT','END:VCALENDAR'];
  return lines.map(icsFold).join('\r\n')+'\r\n';
}
if(typeof module!=='undefined')module.exports={assess,parseAssessment,full,compact,example,icsReminder};
if(typeof document!=='undefined'){
  const el=k=>document.getElementById(k);
  let version=0;
  function show(d,mode){
    version++;
    const values=assess(d);
    for(const [k,v] of Object.entries(values)){const n=el(k);if(n)n.textContent=v}
    for(const k of ['sample','slow','open'])el(k).setAttribute('aria-pressed',String(mode===k));
    el('service').classList.toggle('warn',values.service!=='Checks passed');
    el('error').hidden=true;
    el('report').hidden=false;
  }
  function clear(){
    version++;
    for(const k of ['sample','slow','open'])el(k).setAttribute('aria-pressed','false');
    el('report').hidden=true;
    for(const node of el('report').querySelectorAll('[id]'))if(node.tagName!=='BUTTON')node.textContent='';
    el('gap').textContent='A quick comparison can flag a difference. A full review investigates what caused it.';
    el('error').hidden=true;
    el('file').value='';
  }
  function demo(slow){
    const d=parseAssessment(full+'\n'+example);
    if(slow)d.rush_p95_ms=532;
    show(d,slow?'slow':'sample');
  }
  el('sample').onclick=()=>demo(false);
  el('slow').onclick=()=>demo(true);
  el('open').onclick=()=>el('file').click();
  el('reset').onclick=()=>{clear();el('sample').focus()};
  function defaultDate(){const d=new Date();d.setDate(d.getDate()+30);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
  el('remind').value=defaultDate();
  el('remindbtn').onclick=()=>{
    try{
      const text=icsReminder(el('remind').value,el('headline').textContent,el('revisit').textContent);
      const url=URL.createObjectURL(new Blob([text],{type:'text/calendar'}));
      const a=document.createElement('a');a.href=url;a.download='verispan-reassess.ics';document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      el('remindnote').textContent='Saved to your downloads. The file never left this tab.';
    }catch(err){el('remindnote').textContent=err.message}
  };
  el('print').onclick=()=>window.print();
  const qForm=el('quick-form');
  if(qForm)qForm.onsubmit=e=>{
    e.preventDefault();
    const row=[el('q-prior-n').value,el('q-curr-n').value,el('q-prior-usd').value,el('q-curr-usd').value].map(v=>v.trim()).join(',');
    try{show(parseAssessment(compact+'\n'+row),'open');el('report').scrollIntoView({behavior:'smooth',block:'nearest'});}
    catch(err){el('error').textContent=err.message;el('error').hidden=false;}
  };
  const copyBq=el('copy-bq');
  if(copyBq)copyBq.onclick=async()=>{
    try{await navigator.clipboard.writeText(el('bq-cmd').textContent.trim());el('copy-bq-note').textContent='Copied to clipboard.';}
    catch{el('copy-bq-note').textContent='Select the command above and copy manually.';}
  };
  el('file').onchange=async e=>{
    const file=e.target.files[0];
    if(!file)return;
    clear();
    const ticket=version;
    try{
      if(file.size>4096)throw Error('Choose a summary CSV up to 4 KB. Keep raw billing exports private.');
      const text=await file.text();
      if(ticket!==version)return;
      show(parseAssessment(text),'open');
    }catch(err){
      if(ticket!==version)return;
      el('error').textContent=err.name==='Error'?err.message:'Could not read the file. Try the CSV template.';
      el('error').hidden=false;
    }
  };
  demo(false);
}
