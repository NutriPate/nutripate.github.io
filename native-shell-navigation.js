(() => {
  if (!window.NUTRIPATE_NATIVE_SHELL) return;

  // Embedded app links stay in the app's single WebView. This is especially
  // important for product pages, legal PDFs, and the payment return path.
  document.addEventListener('click', event => {
    const link = event.target?.closest?.('a[target="_blank"]');
    if (link) link.target = '_self';
  }, true);

  const nativeOpen = window.open.bind(window);
  window.open = (url, name, features) => {
    const destination = typeof url === 'string' ? url.trim() : '';
    // Keep blank popup documents for print/report flows. Route real URLs
    // through this WebView so the installed app never launches a browser tab.
    if (!destination || destination === 'about:blank') {
      return nativeOpen(url, name, features);
    }
    window.location.assign(destination);
    return window;
  };
})();
