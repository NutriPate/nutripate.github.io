(() => {
  if (window.__nutripateFoodDetailsClickFix) return;
  window.__nutripateFoodDetailsClickFix = true;

  function reveal(dialog) {
    if (!dialog || dialog.open) return;
    try {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } catch {
      dialog.setAttribute('open', '');
    }
  }

  document.addEventListener('click', (event) => {
    const button = event.target?.closest?.('#appMain button[data-food]');
    if (!button) return;

    const foodId = button.dataset.food;
    const showDetails = typeof window.foodDetails === 'function'
      ? window.foodDetails
      : (typeof foodDetails === 'function' ? foodDetails : null);
    if (!foodId || !showDetails) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    try {
      showDetails.call(window, foodId);
      reveal(document.getElementById('modal'));
    } catch (error) {
      console.error('Не удалось открыть карточку корма', error);
      const dialog = document.getElementById('modal');
      const content = document.getElementById('modalContent');
      if (dialog && content) {
        content.innerHTML = '<p role="alert">Не удалось открыть карточку корма. Закройте это сообщение и попробуйте ещё раз.</p><button class="soft-button full" type="button" onclick="document.getElementById(\'modal\').close()">Закрыть</button>';
        reveal(dialog);
      }
    }
  }, true);
})();
