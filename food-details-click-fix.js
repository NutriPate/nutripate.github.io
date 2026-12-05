(() => {
  if (window.__nutripateFoodDetailsClickFix) return;
  window.__nutripateFoodDetailsClickFix = true;

  document.addEventListener('click', (event) => {
    const button = event.target?.closest?.('#appMain button[data-food]');
    if (!button) return;

    const foodId = button.dataset.food;
    if (!foodId || typeof window.foodDetails !== 'function') return;

    event.preventDefault();
    event.stopImmediatePropagation();
    window.foodDetails(foodId);
  }, true);
})();
