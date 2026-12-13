'use strict';
const el = id => document.getElementById(id);
function compare(flat) {
  el('growth').setAttribute('aria-pressed', String(!flat));
  el('flat').setAttribute('aria-pressed', String(flat));
  el('before').closest('.bill-chart').classList.toggle('flat', flat);
  const volume = flat ? '1M' : '1.3M';
  el('old').textContent = volume + ' orders at $10 per 1,000';
  el('new').textContent = volume + ' orders at $9 per 1,000';
  el('before').textContent = flat ? '$10,000' : '$13,000';
  el('after').textContent = flat ? '$9,000' : '$11,700';
  el('takeaway').textContent = flat ? 'With flat orders the bill would fall $1,000. The record below keeps the film’s 1.3M orders.' : '$1,300 less than the old rate. The bill rose $1,700.';
}
el('growth').onclick = () => compare(false);
el('flat').onclick = () => compare(true);
el('flat').parentElement.hidden = false;
const brief = 'Northstar Commerce · Fictional Verispan demo · 30% order growth\nEngineering — Keep the smaller setup. All 1.3M orders recorded once. 95% finished within 132.1 ms against a 350 ms limit.\nFinance — Extra demand added $3,000 and lower cost per order offset $1,300. The bill rose $1,700. The benefit was $300 below the $1,600 forecast.\nNext review — Check the next bill for the remaining $700 of the $2,000 implementation cost.';
el('copy').hidden = false;
el('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(brief);
    el('copied').textContent = 'Copied the fictional 1.3M-order summary.';
  } catch {
    el('copied').textContent = brief;
  }
};
