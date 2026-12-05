// Viewer-side helpers injected into the Kasm page:
//  1. A fading "viewer WxH" badge (click to copy) for aspect matching.
//  2. Replace the Kasm control-bar "Displays" entry with
//     "Fit browser to this window", wired to POST /fit on the same origin.
//     Kasm's control bar is the collapsible panel on the left.
//  3. Add a pinned, always-visible "Collapse" option to the control bar and
//     keep subpanels clear of the control bar and tab.
(() => {
  const BADGE_ID = 'kasm-viewer-size-hint';
  const LABEL = 'Fit browser to this window';
  const COLLAPSE_ID = 'kasm_collapse_button';
  const COLLAPSE_LABEL = 'Collapse';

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
        top: 0;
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
      /* Keep the Collapse row pinned above the scrollable list without creating
         a new stacking context on #noVNC_control_bar (so the handle's z-index:-1
         still stacks behind the bar background). */
      #noVNC_control_bar {
        display: flex;
        flex-direction: column;
        max-height: 100vh;
        box-sizing: border-box;
      }
      #noVNC_control_bar .noVNC_scroll {
        flex: 1 1 auto;
        min-height: 0;
        max-height: none;
      }
      .kasm-collapse-button {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        box-sizing: border-box;
        flex: 0 0 auto;
        position: relative;
        z-index: 20;
        margin: 0;
        padding: 10px 12px;
        border: 0;
        border-bottom: 1px solid rgba(255, 255, 255, 0.22);
        border-radius: 0 7px 0 0;
        background: rgba(20, 22, 26, 0.94);
        color: #fff;
        font: 600 13px/1.2 inherit;
        letter-spacing: inherit;
        text-align: left;
        cursor: pointer;
      }
      .noVNC_right .kasm-collapse-button {
        flex-direction: row-reverse;
        justify-content: flex-start;
        border-radius: 7px 0 0 0;
      }
      .kasm-collapse-button:hover,
      .kasm-collapse-button:focus-visible {
        background: rgba(58, 64, 74, 0.96);
      }
      .kasm-collapse-button:focus-visible {
        outline: 2px solid #4a90d9;
        outline-offset: -2px;
      }
      .kasm-collapse-button:active {
        background: rgba(78, 86, 98, 0.98);
      }
      .kasm-collapse-icon {
        width: 16px;
        height: 16px;
        flex: 0 0 auto;
        display: block;
      }
      .noVNC_right .kasm-collapse-icon {
        transform: scaleX(-1);
      }
      /* Hide Collapse while disconnected, matching #noVNC_control_bar_handle,
         so the user cannot collapse the bar when no reopen tab is shown. */
      :root:not(.noVNC_connected) #kasm_collapse_button {
        display: none;
      }
      /* Keep subpanels (Clipboard, Settings, Keys, Power) clear of the control
         bar and its tab rather than overlapping from upstream's hardcoded 75px. */
      #noVNC_control_bar .noVNC_vcenter {
        left: 100%;
        right: auto;
        z-index: 1;
      }
      #noVNC_control_bar .noVNC_panel {
        box-sizing: border-box;
        width: 330px;
        max-width: var(--kasm-panel-max-width, calc(100vw - 260px));
        max-height: calc(100vh - 16px);
        transform: translateX(0);
      }
      #noVNC_control_bar .noVNC_panel:not(.noVNC_open) {
        pointer-events: none;
      }
      #noVNC_control_bar .noVNC_panel.noVNC_open {
        transform: translateX(var(--kasm-panel-shift, 28px));
      }
      .noVNC_right #noVNC_control_bar .noVNC_vcenter {
        left: auto;
        right: 100%;
      }
      .noVNC_right #noVNC_control_bar .noVNC_panel {
        transform: translateX(0);
      }
      .noVNC_right #noVNC_control_bar .noVNC_panel.noVNC_open {
        transform: translateX(calc(-1 * var(--kasm-panel-shift, 28px)));
      }
      #noVNC_clipboard_text {
        box-sizing: border-box;
      }
    `;
    document.head.appendChild(style);
  }

  function viewerSizeText() {
    return `${innerWidth}x${innerHeight}`;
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
    const hide = () => { el.style.opacity = '0'; };
    const show = () => {
      el.textContent = `viewer ${viewerSizeText()}`;
      el.style.opacity = '1';
      clearTimeout(timer);
      timer = setTimeout(hide, 6000);
    };
    el.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(viewerSizeText()); } catch { /* blocked */ }
      el.textContent = `copied ${viewerSizeText()}`;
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
    if (handle && getComputedStyle(handle).display !== 'none') {
      // Kasm toggles the bar on mousedown+mouseup and registers a window
      // mouseup capture handler via #noVNC_mouse_capture_elem; dispatch the
      // closing mouseup on window when that capture overlay is active so Kasm
      // tears it down instead of leaving a full-screen overlay behind.
      const r = handle.getBoundingClientRect();
      const opts = { bubbles: true, cancelable: true, button: 0, clientX: r.left + 5, clientY: r.top + 5 };
      handle.dispatchEvent(new MouseEvent('mousedown', opts));
      const capture = document.getElementById('noVNC_mouse_capture_elem');
      if (capture && capture.style.display !== 'none') {
        window.dispatchEvent(new MouseEvent('mouseup', opts));
      } else {
        handle.dispatchEvent(new MouseEvent('mouseup', opts));
        if (typeof document.releaseCapture === 'function') {
          document.releaseCapture();
        }
      }
    }
    if (bar.classList.contains('noVNC_open')) {
      bar.classList.remove('noVNC_open');
      bar.querySelectorAll('.noVNC_panel.noVNC_open').forEach(p => p.classList.remove('noVNC_open'));
      bar.querySelectorAll('.noVNC_button.noVNC_selected').forEach(b => b.classList.remove('noVNC_selected'));
      const hint = document.getElementById('noVNC_control_bar_hint');
      if (hint) hint.classList.remove('noVNC_active');
    }
  }

  function mountCollapseButton() {
    const bar = document.getElementById('noVNC_control_bar');
    if (!bar) return;
    const scroll = bar.querySelector('.noVNC_scroll');
    if (!scroll) return;
    const existing = document.getElementById(COLLAPSE_ID);
    if (existing) {
      if (existing.parentNode !== bar || existing.nextElementSibling !== scroll) {
        bar.insertBefore(existing, scroll);
      }
      return;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = COLLAPSE_ID;
    btn.className = 'kasm-collapse-button noVNC_hide_on_disconnect';
    btn.title = 'Collapse menu';
    btn.setAttribute('aria-label', 'Collapse menu');

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'kasm-collapse-icon');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of ['M11 5L6 10l5 5', 'M16 5l-5 5 5 5']) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    }

    const text = document.createElement('span');
    text.textContent = COLLAPSE_LABEL;
    btn.append(svg, text);

    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      btn.blur();
      closeControlBar();
    });

    bar.insertBefore(btn, scroll);
  }

  function updatePanelLayout() {
    const anchor = document.getElementById('noVNC_control_bar_anchor');
    const bar = document.getElementById('noVNC_control_bar');
    if (!anchor || !bar) return;
    const barWidth = Math.ceil(bar.getBoundingClientRect().width);
    if (!barWidth) return;

    const tabGap = 28;
    const edgeGap = 12;
    const minPanelWidth = 240;
    const availableBeside = window.innerWidth - barWidth - tabGap - edgeGap;

    if (availableBeside >= minPanelWidth) {
      anchor.style.setProperty('--kasm-panel-shift', `${tabGap}px`);
      anchor.style.setProperty('--kasm-panel-max-width', `${Math.min(330, availableBeside)}px`);
    } else {
      const panelWidth = Math.max(180, Math.min(330, window.innerWidth - edgeGap * 2));
      const desiredLeft = Math.max(edgeGap, window.innerWidth - edgeGap - panelWidth);
      anchor.style.setProperty('--kasm-panel-shift', `${desiredLeft - barWidth}px`);
      anchor.style.setProperty('--kasm-panel-max-width', `${panelWidth}px`);
    }

    if (bar.dataset.kasmLayoutWatch !== '1') {
      bar.dataset.kasmLayoutWatch = '1';
      bar.addEventListener('click', updatePanelLayout, true);
    }
  }

  async function fit(btn, labelNode) {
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
    } catch {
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
      fit(displays, labelNode);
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
    const markMoved = (event) => {
      if (!event.isTrusted) return;
      handle.dataset.kasmUserMoved = '1';
    };
    // Capture so this runs before Kasm's own mousedown/touchstart drag setup.
    handle.addEventListener('mousedown', markMoved, true);
    handle.addEventListener('touchstart', markMoved, true);
  }

  function syncControlBar() {
    mountControlItem();
    mountCollapseButton();
    updatePanelLayout();
    watchControlTab();
    centerControlTab();
  }

  function mount() {
    mountStyle();
    mountBadge();
    syncControlBar();
    setTimeout(syncControlBar, 300);
    setTimeout(syncControlBar, 1000);
    addEventListener('resize', () => {
      updatePanelLayout();
      centerControlTab();
    });
    // Kasm may rebuild the control bar after connect/reconnect; reapply.
    setInterval(syncControlBar, 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
