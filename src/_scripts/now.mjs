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

  function initCarouselNavigation() {
    const gallery = document.querySelector('.now-gallery');

    if (gallery) {
      const items = Array.from(gallery.querySelectorAll('.now-gallery__item'));
      const controls = document.querySelector('.now-gallery__controls');
      const previousButton = controls?.querySelector('[data-now-previous]');
      const nextButton = controls?.querySelector('[data-now-next]');

      function getCurrentIndex() {
        const desktop = window.matchMedia('(min-width: 769px)').matches;
        const galleryBounds = gallery.getBoundingClientRect();
        const viewportCenter = desktop
          ? galleryBounds.left + gallery.clientWidth / 2
          : window.innerHeight / 2;

        return items.reduce((nearestIndex, item, index) => {
          const bounds = item.getBoundingClientRect();
          const nearestBounds = items[nearestIndex].getBoundingClientRect();
          const distance = desktop
            ? Math.abs(bounds.left + bounds.width / 2 - viewportCenter)
            : Math.abs(bounds.top + bounds.height / 2 - viewportCenter);
          const nearestDistance = desktop
            ? Math.abs(nearestBounds.left + nearestBounds.width / 2 - viewportCenter)
            : Math.abs(nearestBounds.top + nearestBounds.height / 2 - viewportCenter);

          return distance < nearestDistance ? index : nearestIndex;
        }, 0);
      }

      function preloadItemsAround(index) {
        [index - 1, index, index + 1].forEach(itemIndex => {
          const image = items[itemIndex]?.querySelector('.now-gallery__polaroid img');

          if (image && image.loading !== 'eager') {
            image.loading = 'eager';
          }
        });
      }

      function updateCarouselState() {
        const currentIndex = getCurrentIndex();
        preloadItemsAround(currentIndex);

        if (previousButton && nextButton) {
          previousButton.hidden = currentIndex === 0;
          nextButton.hidden = currentIndex === items.length - 1;
        }
      }

      function scrollToAdjacentItem(direction) {
        const currentIndex = getCurrentIndex();
        const targetIndex = currentIndex + direction;

        if (targetIndex >= 0 && targetIndex < items.length) {
          preloadItemsAround(targetIndex);
          items[targetIndex].scrollIntoView({
            block: 'nearest',
            inline: 'center',
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          });
        }
      }

      updateCarouselState();
      gallery.addEventListener('scroll', updateCarouselState);
      window.addEventListener('scroll', updateCarouselState, { passive: true });
      window.addEventListener('resize', updateCarouselState);

      if (items.length >= 2 && controls && previousButton && nextButton) {
        controls.hidden = false;
        previousButton.addEventListener('click', () => scrollToAdjacentItem(-1));
        nextButton.addEventListener('click', () => scrollToAdjacentItem(1));
      } else if (controls) {
        controls.hidden = true;
      }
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
    if (typeof IntersectionObserver !== 'undefined') {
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
  }

  function init() {
    if (!initialized && document.body.dataset.pagename === 'now') {
      initialized = true;
      initCarouselScroll();
      initCarouselNavigation();
      initAnalytics();
    }

  }

  return {
    init: init,
  };
})();
xian.now.init();