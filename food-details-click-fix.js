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

  window.openFoodDetails = (event, foodId) => {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    const showDetails = typeof window.foodDetails === 'function'
      ? window.foodDetails
      : (typeof foodDetails === 'function' ? foodDetails : null);
    if (!foodId || !showDetails) return false;

    const dialog = document.getElementById('modal');
    const content = document.getElementById('modalContent');
    try {
      showDetails.call(window, foodId);
      if (!content?.querySelector('.food-detail')) throw new Error('Карточка корма не сформирована');
      reveal(dialog);
      return true;
    } catch (error) {
      console.error('Не удалось открыть карточку корма', error);
      if (dialog && content) {
        content.innerHTML = '<p role="alert">Не удалось открыть карточку корма. Закройте это сообщение и попробуйте ещё раз.</p><button class="soft-button full" type="button" onclick="document.getElementById(\'modal\').close()">Закрыть</button>';
        reveal(dialog);
      }
      return false;
    }
  };

  document.addEventListener('click', (event) => {
    const button = event.target?.closest?.('#appMain button[data-food]');
    if (!button) return;
    event.stopImmediatePropagation();
    window.openFoodDetails(event, button.dataset.food);
  }, true);
})();
