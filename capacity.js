(function () {
  var root = document.querySelector('[data-cap]');
  if (!root) return;
  var tabs = root.querySelector('.cap-tabs');
  var cases = [].slice.call(root.querySelectorAll('.cap-case'));
  if (!tabs || !cases.length) return;
  root.classList.add('js');
  tabs.hidden = false;
  var buttons = cases.map(function (c, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = c.getAttribute('data-label');
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-controls', c.id);
    b.addEventListener('click', function () { show(i); });
    tabs.appendChild(b);
    return b;
  });
  function show(i) {
    cases.forEach(function (c, j) {
      c.classList.toggle('on', i === j);
      buttons[j].setAttribute('aria-pressed', i === j ? 'true' : 'false');
    });
  }
  show(0);
})();
