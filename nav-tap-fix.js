(function () {
  const style = document.createElement('style');
  style.textContent = '.bottom-nav{left:0!important;right:0!important;margin-left:auto!important;margin-right:auto!important;transform:none!important;touch-action:manipulation;z-index:40!important}.bottom-nav .nav-item{touch-action:manipulation;-webkit-tap-highlight-color:transparent;min-height:48px}';
  document.head.appendChild(style);
  let lastNavAt = 0;
  function go(button, event) {
    const next = button && button.getAttribute('data-tab');
    if (!next || typeof tab === 'undefined' || typeof render !== 'function') return;
    const now = Date.now();
    if (now - lastNavAt < 400 && tab === next && !window.__petPickerRoute) {
      if (event) { event.preventDefault(); event.stopPropagation(); }
      return;
    }
    lastNavAt = now;
    const active = document.activeElement;
    if (active && active !== button && typeof active.blur === 'function') active.blur();
    window.__petPickerRoute = false;
    document.body.classList.remove('pet-picker-route');
    const modal = document.getElementById('modal');
    if (modal && modal.open) modal.close();
    tab = next;
    render();
    if (event && event.cancelable) { event.preventDefault(); event.stopPropagation(); }
  }
  document.addEventListener('pointerdown', function (event) {
    const button = event.target.closest && event.target.closest('.bottom-nav [data-tab]');
    if (!button || (event.pointerType === 'mouse' && event.button !== 0)) return;
    go(button, event);
  }, true);
})();
