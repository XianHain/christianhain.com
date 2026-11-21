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
      let previousScrollLeftMax = 0;

      function isDesktopGallery() {
        return window.matchMedia('(min-width: 769px)').matches;
      }

      function getCurrentIndex() {
        const desktop = isDesktopGallery();
        const galleryBounds = gallery.getBoundingClientRect();
        const viewportCenter = desktop
          ? galleryBounds.left + gallery.clientWidth / 2
          : window.innerHeight / 2;

        return items.reduce((nearestIndex, item, index) => {
          const bounds = item.getBoundingClientRect();
          const nearestBounds = items[nearestIndex].getBoundingClientRect();
          const itemCenter = desktop ? bounds.left + bounds.width / 2 : bounds.top + bounds.height / 2;
          const nearestCenter = desktop
            ? nearestBounds.left + nearestBounds.width / 2
            : nearestBounds.top + nearestBounds.height / 2;
          const distance = Math.abs(itemCenter - viewportCenter);
          const nearestDistance = Math.abs(nearestCenter - viewportCenter);

          return distance < nearestDistance ? index : nearestIndex;
        }, 0);
      }

      function getScrollLeftMax() {
        return Math.max(0, gallery.scrollWidth - gallery.clientWidth);
      }

      function updateEndpointPadding() {
        if (!isDesktopGallery()) {
          gallery.style.removeProperty('--now-gallery-padding-start');
          gallery.style.removeProperty('--now-gallery-padding-end');
          previousScrollLeftMax = 0;
          return;
        }

        const scrollLeftMax = getScrollLeftMax();

        if (items.length === 0) {
          previousScrollLeftMax = scrollLeftMax;
          return;
        }

        const atStart = gallery.scrollLeft <= 1;
        const atEnd = gallery.scrollLeft >= previousScrollLeftMax - 1
          || gallery.scrollLeft >= scrollLeftMax - 1;
        const firstItemWidth = items[0].offsetWidth;
        const lastItemWidth = items[items.length - 1].offsetWidth;
        const startPadding = Math.max(0, (gallery.clientWidth - firstItemWidth) / 2);
        const endPadding = Math.max(0, (gallery.clientWidth - lastItemWidth) / 2);

        gallery.style.setProperty('--now-gallery-padding-start', `${startPadding}px`);
        gallery.style.setProperty('--now-gallery-padding-end', `${endPadding}px`);

        if (atStart) {
          gallery.scrollLeft = 0;
        } else if (atEnd) {
          gallery.scrollLeft = getScrollLeftMax();
        }

        previousScrollLeftMax = getScrollLeftMax();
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
          if (controls) {
            controls.hidden = !isDesktopGallery();
          }
          previousButton.hidden = gallery.scrollLeft <= 0;
          nextButton.hidden = gallery.scrollLeft >= getScrollLeftMax();
        } else if (controls) {
          controls.hidden = true;
        }
      }

      function scrollToAdjacentItem(direction) {
        if (!isDesktopGallery()) {
          return;
        }
        const currentIndex = getCurrentIndex();
        const targetIndex = currentIndex + direction;
        const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';

        if (direction < 0 && currentIndex === 0 && gallery.scrollLeft > 0) {
          gallery.scrollTo({ left: 0, behavior });
        } else if (direction > 0 && currentIndex === items.length - 1 && gallery.scrollLeft < getScrollLeftMax()) {
          gallery.scrollTo({ left: getScrollLeftMax(), behavior });
        } else if (targetIndex >= 0 && targetIndex < items.length) {
          preloadItemsAround(targetIndex);
          items[targetIndex].scrollIntoView({
            block: 'nearest',
            inline: 'center',
            behavior,
          });
        }
      }

      updateEndpointPadding();
      updateCarouselState();
      gallery.addEventListener('scroll', updateCarouselState);
      window.addEventListener('scroll', updateCarouselState, { passive: true });
      window.addEventListener('resize', () => {
        updateEndpointPadding();
        updateCarouselState();
      });

      if (items.length > 0 && typeof ResizeObserver !== 'undefined') {
        const endpointObserver = new ResizeObserver(() => {
          updateEndpointPadding();
          updateCarouselState();
        });
        endpointObserver.observe(items[0]);

        if (items.length > 1) {
          endpointObserver.observe(items[items.length - 1]);
        }
      }

      if (items.length >= 2 && controls && previousButton && nextButton) {
        controls.hidden = !isDesktopGallery();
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
    if (firstItem) {
      firstItem.scrollIntoView({
        block: 'nearest',
        inline: window.matchMedia('(min-width: 769px)').matches ? 'center' : 'nearest',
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