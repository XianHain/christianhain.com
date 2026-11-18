window.xian = window.xian || {};
xian.now = xian.now || (function now() {
  let initialized = false;

  function initCarouselScroll() {
    window.history.scrollRestoration = 'manual';
    window.addEventListener('pageshow', resetScroll);

    if (document.readyState === 'complete') {
      resetScroll();
    }
  }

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

  function initAnalytics() {
    if (typeof IntersectionObserver === 'undefined') {
      return;
    }

    const imageDurations = new Map();
    const viewedImages = new Set();

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        const id = entry.target.getAttribute('data-now-image-id');
        const alt = entry.target.getAttribute('data-now-image-alt');

        if (id) {
          if (entry.isIntersecting) {
            imageDurations.set(id, {
              startTime: performance.now(),
              alt: alt
            });

            if (!viewedImages.has(id)) {
              viewedImages.add(id);
              trackEvent('Now Image Viewed', {
                image_id: id,
                image_alt: alt
              });
            }
          } else {
            const data = imageDurations.get(id);
            if (data && data.startTime) {
              const duration = (performance.now() - data.startTime) / 1000;

              if (duration > 0.5) {
                trackEvent('Now Image View Duration', {
                  image_id: id,
                  image_alt: data.alt,
                  duration_seconds: parseFloat(duration.toFixed(2))
                });
              }

              imageDurations.delete(id);
            }
          }
        }
      });
    }, {
      threshold: .5
    });

    function trackEvent(name, properties) {
      if (window.posthog) {
        window.posthog.capture(name, properties);
      }

      if (window.gtag) {
        window.gtag('event', name, properties);
      }
    }

    function flushDurations() {
      imageDurations.forEach((data, id) => {
        const duration = (performance.now() - data.startTime) / 1000;
        if (duration > 0.5) {
          trackEvent('Now Image View Duration', {
            image_id: id,
            image_alt: data.alt,
            duration_seconds: parseFloat(duration.toFixed(2))
          });
        }
      });
      imageDurations.clear();
    }

    function observeImages() {
      const images = document.querySelectorAll('[data-now-image-id]');
      images.forEach(img => observer.observe(img));
    }

    window.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushDurations();
      }
    });

    window.addEventListener('pagehide', flushDurations);

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', observeImages);
    } else {
      observeImages();
    }
  }

  function init() {
    if (initialized || document.body.dataset.pagename !== 'now') {
      return;
    }

    initialized = true;
    initCarouselScroll();
    initAnalytics();
  }

  return {
    init: init,
  };
})();
xian.now.init();