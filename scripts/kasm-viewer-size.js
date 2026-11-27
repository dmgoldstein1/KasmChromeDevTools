// Viewer-side helpers injected into the Kasm page:
//  1. A fading "viewer WxH" badge (click to copy) for aspect matching.
//  2. Replace the Kasm control-bar "Displays" entry with
//     "Fit browser to this window", wired to POST /fit on the same origin.
//     Kasm's control bar is the collapsible panel on the left.
(() => {
  const BADGE_ID = 'kasm-viewer-size-hint';
  const LABEL = 'Fit browser to this window';

  function mountStyle() {
    if (document.getElementById('kasm-fit-style')) return;
    const style = document.createElement('style');
    style.id = 'kasm-fit-style';
    // Kasm rotates the whole :after tab (background, border, rounded corners)
    // on open/close. Keep the tab upright and rotate only a triangle inside it.
    style.textContent = `
      /* The tab is draggable; its initial position is set to centered by JS.
         No grip dots. */
      #noVNC_control_bar_handle {
        background-image: none !important;
      }
      #noVNC_control_bar_handle:after {
        background-image: none !important;
        transform: none !important;
        transition: none !important;
        /* 60px tab centered on the 50px handle: -5px top. Shift right so the
           tab's left border lands on the menu's right border. */
        top: -5px !important;
        right: -3px !important;
      }
      #noVNC_control_bar_handle:before {
        content: "";
        position: absolute;
        top: 50%;
        right: 2px;
        width: 0;
        height: 0;
        border-top: 3px solid transparent;
        border-bottom: 3px solid transparent;
        border-left: 5px solid #fff;
        transform: translateY(-50%);
        transform-origin: center;
        transition: transform .5s ease-in-out;
        z-index: 1;
        pointer-events: none;
      }
      #noVNC_control_bar.noVNC_open #noVNC_control_bar_handle:before {
        transform: translateY(-50%) rotate(180deg);
      }
      .noVNC_right #noVNC_control_bar_handle:after {
        left: -3px !important;
        right: auto !important;
      }
      .noVNC_right #noVNC_control_bar_handle:before {
        right: auto;
        left: 2px;
        border-left: 0;
        border-right: 5px solid #fff;
        transform: translateY(-50%) rotate(180deg);
      }
      .noVNC_right #noVNC_control_bar.noVNC_open #noVNC_control_bar_handle:before {
        transform: translateY(-50%);
      }
    `;
    document.head.appendChild(style);
  }

  function mountBadge() {
    if (document.getElementById(BADGE_ID)) return;
    const el = document.createElement('div');
    el.id = BADGE_ID;
    el.title = 'Click to copy viewer size';
    Object.assign(el.style, {
      position: 'fixed', left: '8px', bottom: '8px', zIndex: '2147483647',
      background: 'rgba(0,0,0,0.72)', color: '#fff',
      font: '12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace',
      padding: '4px 8px', borderRadius: '4px', cursor: 'pointer',
      opacity: '0', transition: 'opacity .3s',
    });
    let timer;
    const text = () => `${innerWidth}x${innerHeight}`;
    const hide = () => { el.style.opacity = '0'; };
    const show = () => {
      el.textContent = `viewer ${text()}`;
      el.style.opacity = '1';
      clearTimeout(timer);
      timer = setTimeout(hide, 6000);
    };
    el.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(text()); } catch { /* blocked */ }
      el.textContent = `copied ${text()}`;
      clearTimeout(timer);
      timer = setTimeout(hide, 1500);
    });
    document.body.appendChild(el);
    addEventListener('resize', show);
    show();
  }

  function menuLabelNode(div) {
    return [...div.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
  }

  function closeControlBar() {
    const bar = document.getElementById('noVNC_control_bar');
    if (!bar || !bar.classList.contains('noVNC_open')) return;
    const handle = document.getElementById('noVNC_control_bar_handle');
    if (!handle) return;
    // Kasm toggles the bar on mousedown+mouseup, not on click().
    const r = handle.getBoundingClientRect();
    const opts = { bubbles: true, button: 0, clientX: r.left + 5, clientY: r.top + 5 };
    handle.dispatchEvent(new MouseEvent('mousedown', opts));
    handle.dispatchEvent(new MouseEvent('mouseup', opts));
  }

  async function fit(div, btn, labelNode) {
    if (btn.dataset.busy === '1') return;
    btn.dataset.busy = '1';
    const original = labelNode.textContent;
    labelNode.textContent = 'Resizing…';
    try {
      const res = await fetch('/fit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ width: innerWidth, height: innerHeight }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.ok) throw new Error(body.error || `HTTP ${res.status}`);
      labelNode.textContent = 'Resized';
      setTimeout(() => { labelNode.textContent = original; btn.dataset.busy = '0'; }, 1200);
      closeControlBar();
    } catch (error) {
      labelNode.textContent = 'Resize failed';
      setTimeout(() => { labelNode.textContent = original; btn.dataset.busy = '0'; }, 2000);
    }
  }

  function mountControlItem() {
    const displays = document.getElementById('noVNC_displays_button');
    if (!displays) return;
    const div = displays.closest('.noVNC_button_div');
    if (!div) return;

    // Kasm's addClickHandle() listens on the parent .noVNC_button_div, so
    // cloning the input is not enough: clicking the label would still open the
    // "Arrange Displays" card. Keep Kasm's ids/layout (so its connect code does
    // not break), relabel the row, and intercept clicks in the capture phase
    // before Kasm's bubble listener.
    const labelNode = menuLabelNode(div);
    if (labelNode) labelNode.textContent = LABEL;
    displays.alt = LABEL;
    displays.title = LABEL;

    if (div.dataset.kasmFit === '1') return;
    div.dataset.kasmFit = '1';
    div.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      fit(div, displays, labelNode);
    }, true);
  }

  function centerControlTab() {
    const bar = document.getElementById('noVNC_control_bar');
    const handle = document.getElementById('noVNC_control_bar_handle');
    if (!bar || !handle) return;
    // Once the human drags it, never snap it back.
    if (handle.dataset.kasmUserMoved === '1') return;
    const handleHeight = handle.getBoundingClientRect().height || 50;
    const barHeight = bar.clientHeight;
    if (!barHeight) return;
    const y = Math.max(0, (barHeight - handleHeight) / 2);
    handle.style.transform = `translateY(${y}px)`;
  }

  function watchControlTab() {
    const handle = document.getElementById('noVNC_control_bar_handle');
    if (!handle || handle.dataset.kasmCenterWatch === '1') return;
    handle.dataset.kasmCenterWatch = '1';
    const markMoved = () => { handle.dataset.kasmUserMoved = '1'; };
    // Capture so this runs before Kasm's own mousedown/touchstart drag setup.
    handle.addEventListener('mousedown', markMoved, true);
    handle.addEventListener('touchstart', markMoved, true);
  }

  function mount() {
    mountStyle();
    mountBadge();
    mountControlItem();
    watchControlTab();
    centerControlTab();
    setTimeout(centerControlTab, 300);
    setTimeout(centerControlTab, 1000);
    addEventListener('resize', centerControlTab);
    // Kasm may rebuild the control bar after connect/reconnect; reapply.
    setInterval(() => {
      mountControlItem();
      watchControlTab();
      centerControlTab();
    }, 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
