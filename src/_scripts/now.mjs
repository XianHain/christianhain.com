window.xian = window.xian || {};
xian.now = xian.now || (function now() {
  let initialized = false;

  function resetScroll() {
    window.scrollTo(0, 0);

    const firstItem = document.querySelector('.now-gallery__item');
    if (firstItem && window.matchMedia('(min-width: 769px)').matches) {
      firstItem.scrollIntoView({
        block: 'nearest',
        inline: 'center',
        behavior: 'instant'
      });
    }
  }

  function init() {
    if (initialized || document.body.dataset.pagename !== 'now') {
      return;
    }

    initialized = true;
    window.history.scrollRestoration = 'manual';
    window.addEventListener('pageshow', resetScroll);

    if (document.readyState === 'complete') {
      resetScroll();
    }
  }

  return {
    init: init,
  };
})();
xian.now.init();