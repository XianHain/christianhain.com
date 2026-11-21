class XianPolaroid extends HTMLElement {
  static get observedAttributes() {
    return ['timestamp'];
  }

  constructor() {
    super();
    this._timestampElement = null;
    this._imageElement = null;
    this._imageWrapper = null;
    this._handleImageLoad = () => this._updateImageOrientation();
  }

  attributeChangedCallback(name) {
    if (name === 'timestamp') {
      this._syncTimestamp();
    }
  }

  _formatTimestamp(timestamp) {
    const match = timestamp?.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T.+)$/);
    let formattedTimestamp = null;

    if (match) {
      const [, yearString, monthString, dayString] = match;
      const year = Number(yearString);
      const month = Number(monthString);
      const day = Number(dayString);
      const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
      const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

      if (month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth[month - 1]) {
        const date = new Date(`${yearString}-${monthString}-${dayString}T00:00:00Z`);
        const weekdayName = date.toLocaleString('en-US', { weekday: 'long', timeZone: 'UTC' });
        const monthName = date.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
        formattedTimestamp = {
          date: `${yearString}-${monthString}-${dayString}`,
          display: `${monthNames[month - 1]} ${dayString} '${yearString.slice(-2)}`,
          title: `${weekdayName}, ${monthName} ${day}, ${yearString}`,
        };
      }
    }

    return formattedTimestamp;
  }

  _syncTimestamp() {
    const timestamp = this.getAttribute('timestamp');
    const formattedTimestamp = this._formatTimestamp(timestamp);
    let time = this._timestampElement;

    let parent = time?.parentElement;
    while (parent && parent !== this) {
      parent = parent.parentElement;
    }

    if (time && parent !== this) {
      time = null;
      this._timestampElement = null;
    }

    if (formattedTimestamp) {
      if (!time) {
        time = document.createElement('time');
        time.setAttribute('slot', 'timestamp');
        this._timestampElement = time;
      }

      const container = this._imageWrapper ?? this;
      if (time.parentElement !== container) {
        container.appendChild(time);
      }
      time.setAttribute('datetime', formattedTimestamp.date);
      time.setAttribute('title', formattedTimestamp.title);
      time.textContent = formattedTimestamp.display;
    } else if (time) {
      time.parentElement.removeChild(time);
      this._timestampElement = null;
    }
  }

  _syncImage() {
    const image = this.querySelector('figure img');

    if (this._imageElement !== image) {
      this._imageElement?.removeEventListener('load', this._handleImageLoad);
      this._imageElement = image;
      this._imageElement?.addEventListener('load', this._handleImageLoad);
    }

    if (!image) {
      this._imageWrapper = null;
      if (this._timestampElement && this._timestampElement.parentElement !== this) {
        this.appendChild(this._timestampElement);
      }
      return;
    }

    const photo = image.parentElement?.tagName === 'picture' ? image.parentElement : image;
    let wrapper = photo.parentElement;

    if (wrapper?.getAttribute('class') !== 'xian-polaroid__image-wrapper') {
      wrapper = document.createElement('div');
      wrapper.setAttribute('class', 'xian-polaroid__image-wrapper');
      photo.parentElement.insertBefore(wrapper, photo);
      wrapper.appendChild(photo);
    }

    this._imageWrapper = wrapper;
    if (this._timestampElement && this._timestampElement.parentElement !== wrapper) {
      wrapper.appendChild(this._timestampElement);
    }
    this._updateImageOrientation();
  }

  _updateImageOrientation() {
    if (!this._imageElement || !this._imageWrapper) {
      return;
    }

    const { naturalHeight, naturalWidth } = this._imageElement;
    if (naturalWidth <= 0 || naturalHeight <= 0) {
      this._imageWrapper.removeAttribute('data-orientation');
      return;
    }

    this._imageWrapper.setAttribute('data-orientation', naturalWidth >= naturalHeight ? 'landscape' : 'portrait');
  }

  _injectStyles() {
    const styleId = 'xian-polaroid-styles';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `
        xian-polaroid {
          background: var(--white-shadow);
          border-bottom-color: hsl(0, 0%, 80%);
          border-radius: .25em;
          border-top-color: hsl(0, 0%, 100%);
          border: .0625em solid hsl(0, 0%, 90%);
          box-shadow: 0 .125em .125em hsla(0, 0%, 0%, .05);
          display: block;
          inline-size: fit-content;
          max-inline-size: 100%;
          margin: 1em auto;
          padding: .5em;
          position: relative;
          rotate: var(--xian-polaroid-print-rotate, var(--xian-polaroid-rotation, 0deg));
          transition: var(--xian-polaroid-print-transition, rotate .5s ease-out);
        }
        xian-polaroid:hover {
          rotate: 0deg;
        }

        .xian-polaroid__image-wrapper {
          display: inline-block;
          max-inline-size: 100%;
          position: relative;
          vertical-align: top;
        }

        xian-polaroid > [slot="timestamp"],
        .xian-polaroid__image-wrapper > [slot="timestamp"] {
          color: hsl(32, 100%, 56%);
          font-family: var(--monolisa), monospace;
          font-size: .75em;
          display: none;
          line-height: 1;
          position: absolute;
          text-shadow: 0 0 .35em hsla(32, 100%, 56%, .8);
          white-space: nowrap;
        }

        .xian-polaroid__image-wrapper[data-orientation="landscape"] > [slot="timestamp"] {
          bottom: 1em;
          display: block;
          right: 2em;
          writing-mode: horizontal-tb;
        }

        .xian-polaroid__image-wrapper[data-orientation="portrait"] > [slot="timestamp"] {
          bottom: 2em;
          display: block;
          left: 1em;
          writing-mode: vertical-rl;
        }
        
        xian-polaroid figure {
          margin: 0;
        }
        
        xian-polaroid figure > iframe {
          background: hsl(0, 0%, 0%);
          border: 0;
          display: block;
          width: 100%;
        }

        xian-polaroid figcaption {
          color: hsla(0, 0%, 0%, .7);
          font-family: var(--monolisa), monospace;
          font-size: .75em;
          margin: .5em 0 0;
          text-align: center;
        }
        
        xian-polaroid a {
          color: var(--blue-ink);
        }
        
        xian-polaroid a:focus,
        xian-polaroid a:hover {
          color: var(--pink-bright);
        }

        @media print {
          xian-polaroid {
            --xian-polaroid-print-rotate: 0deg;
            --xian-polaroid-print-transition: none;
          }
        }
      `;
      document.head.appendChild(style);
    }
  }

  _setRandomRotation() {
    const rotation = (Math.random() * 4 - 2).toFixed(2);
    this.style.setProperty('--xian-polaroid-rotation', `${rotation}deg`);
  }

  connectedCallback() {
    if (!this.querySelector('figure')) {
      console.warn(
        'xian-polaroid: No child <figure> element found. This component requires a <figure> to apply polaroid styling correctly.',
        this
      );
    }

    this._injectStyles();
    this._syncTimestamp();
    this._syncImage();
    this.style.setProperty('--xian-polaroid-rotation', '0deg');

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                this._setRandomRotation();
              });
            });
            observer.unobserve(this);
          }
        });
      },
      { threshold: 0.5 }
    );

    observer.observe(this);
  }

  disconnectedCallback() {
    this._imageElement?.removeEventListener('load', this._handleImageLoad);
    this._imageElement = null;
  }
}

if ('customElements' in window) {
  customElements.define('xian-polaroid', XianPolaroid);
}
