class XianPolaroid extends HTMLElement {
  static get observedAttributes() {
    return ['timestamp'];
  }

  constructor() {
    super();
    this._timestampElement = null;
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

    if (time?.parentElement !== this) {
      time = null;
      this._timestampElement = null;
    }

    if (formattedTimestamp) {
      if (!time) {
        time = document.createElement('time');
        time.setAttribute('slot', 'timestamp');
        this.appendChild(time);
        this._timestampElement = time;
      }

      time.setAttribute('datetime', formattedTimestamp.date);
      time.setAttribute('title', formattedTimestamp.title);
      time.textContent = formattedTimestamp.display;
    } else if (time) {
      this.removeChild(time);
      this._timestampElement = null;
    }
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

        xian-polaroid > [slot="timestamp"] {
          color: hsl(32, 100%, 56%);
          font-family: var(--monolisa), monospace;
          font-size: .75em;
          left: 1.5em;
          line-height: 1;
          position: absolute;
          text-shadow: 0 0 .35em hsla(32, 100%, 56%, .8);
          top: 50%;
          transform: translateY(-50%) rotate(180deg);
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
}

if ('customElements' in window) {
  customElements.define('xian-polaroid', XianPolaroid);
}
