// Interactive Zoom/Pan/Pinch Anatomical Diagram Viewer with SVG Coordinate Locking.
// Uses a single transform on .dv-stage wrapping BOTH <img> and <svg viewBox="0 0 W H">
// and svg.getScreenCTM().inverse() for exact hit-testing at any zoom/pan/orientation/screen size.

import { icon } from '../icons.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export function createDiagramViewer(container, {
  diagram,
  mode = 'numbered',          // 'numbered' | 'labeling' | 'study'
  imageType = 'quiz',         // 'quiz' | 'study'
  pinStates = {},             // number -> 'default' | 'active' | 'correct' | 'wrong' | 'answered'
  onPinClick = null,          // (label) => void
  onLabelingClick = null,     // ({ x, y, hitLabel }) => void
  activeStudyNum = null,
  hintText = '',
} = {}) {
  const imgSrc = imageType === 'study' ? diagram.study_image : diagram.quiz_image;
  const W = diagram.width;
  const H = diagram.height;

  // Responsive badge sizing proportional to image width
  const pinRadius = Math.max(20, Math.round(W * 0.021));
  const pinFont = Math.round(pinRadius * 1.05);

  container.innerHTML = `
    <div class="dv-wrapper" data-dv-root>
      <div class="dv-toolbar">
        <div class="dv-toolbar-group">
          <button type="button" class="btn btn-secondary btn-sm" data-dv="zoom-in" aria-label="تكبير الصورة">${icon('zoomIn')}</button>
          <span class="dv-zoom-readout" data-dv="zoom-val">100%</span>
          <button type="button" class="btn btn-secondary btn-sm" data-dv="zoom-out" aria-label="تصغير الصورة">${icon('zoomOut')}</button>
          <button type="button" class="btn btn-secondary btn-sm" data-dv="reset">إعادة ضبط</button>
        </div>
        <div class="dv-toolbar-group">
          <button type="button" class="btn btn-secondary btn-sm" data-dv="fullscreen" aria-label="ملء الشاشة">${icon('maximize')}</button>
        </div>
      </div>
      <div class="dv-viewport ${mode === 'labeling' ? 'is-labeling' : ''}" data-dv="viewport">
        <div class="dv-stage" data-dv="stage">
          <img class="dv-img" data-dv="img" src="${imgSrc}" alt="${diagram.title_en}" width="${W}" height="${H}" draggable="false" />
          <svg class="dv-svg" data-dv="svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet"></svg>
        </div>
      </div>
      ${hintText ? `<div class="dv-hint">${hintText}</div>` : ''}
    </div>
  `;

  const root = container.querySelector('[data-dv-root]');
  const viewport = container.querySelector('[data-dv="viewport"]');
  const stage = container.querySelector('[data-dv="stage"]');
  const svg = container.querySelector('[data-dv="svg"]');
  const zoomVal = container.querySelector('[data-dv="zoom-val"]');
  const fsBtn = container.querySelector('[data-dv="fullscreen"]');

  // Transform state relative to fit-to-viewport base scale
  let baseScale = 1;
  let zoom = 1;         // 1..4 user zoom factor
  let tx = 0;
  let ty = 0;
  const MIN_ZOOM = 1;
  const MAX_ZOOM = 4;

  let currentPinStates = { ...pinStates };
  let labelingOverlay = null; // { targetNum, wrongPt, showCorrect }
  let activeStudy = activeStudyNum;

  function computeFit() {
    const vw = viewport.clientWidth || 360;
    const vh = viewport.clientHeight || 420;
    baseScale = Math.min(vw / W, vh / H);
    stage.style.width = `${W}px`;
    stage.style.height = `${H}px`;
  }

  function clampPan() {
    const vw = viewport.clientWidth || 360;
    const vh = viewport.clientHeight || 420;
    const s = baseScale * zoom;
    const sw = W * s;
    const sh = H * s;

    if (sw <= vw) {
      tx = (vw - sw) / 2;
    } else {
      tx = Math.min(0, Math.max(vw - sw, tx));
    }
    if (sh <= vh) {
      ty = (vh - sh) / 2;
    } else {
      ty = Math.min(0, Math.max(vh - sh, ty));
    }
  }

  function applyTransform() {
    clampPan();
    const s = baseScale * zoom;
    stage.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    zoomVal.textContent = `${Math.round(zoom * 100)}%`;
  }

  function resetView() {
    computeFit();
    zoom = 1;
    tx = 0;
    ty = 0;
    applyTransform();
  }

  function zoomBy(factor, cx = null, cy = null) {
    const vw = viewport.clientWidth || 360;
    const vh = viewport.clientHeight || 420;
    const px = cx ?? vw / 2;
    const py = cy ?? vh / 2;

    const oldS = baseScale * zoom;
    const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * factor));
    const newS = baseScale * nextZoom;

    // Anchor zoom around (px, py)
    const imgX = (px - tx) / oldS;
    const imgY = (py - ty) / oldS;
    zoom = nextZoom;
    tx = px - imgX * newS;
    ty = py - imgY * newS;
    applyTransform();
  }

  function setZoom(nextZoom) {
    zoomBy(nextZoom / zoom);
  }

  function renderSvg() {
    svg.innerHTML = '';

    if (mode === 'numbered') {
      const labels = diagram.labels || [];
      // Render active pin LAST so it sits on top
      const ordered = labels.slice().sort((a, b) => {
        const sa = currentPinStates[a.number] === 'active' ? 1 : 0;
        const sb = currentPinStates[b.number] === 'active' ? 1 : 0;
        return sa - sb;
      });
      for (const lbl of ordered) {
        const state = currentPinStates[lbl.number] || 'default';
        const g = svgEl('g', {
          class: `dv-pin is-${state}`,
          'data-pin-num': lbl.number,
          role: 'button',
          tabindex: '0',
          'aria-label': `Part ${lbl.number}`,
        });
        if (state === 'active') {
          g.appendChild(svgEl('circle', {
            class: 'pin-ring',
            cx: lbl.label_pos.x,
            cy: lbl.label_pos.y,
            r: pinRadius + 9,
          }));
        }
        g.appendChild(svgEl('circle', {
          class: 'pin-bg',
          cx: lbl.label_pos.x,
          cy: lbl.label_pos.y,
          r: state === 'active' ? pinRadius + 4 : pinRadius,
        }));
        const t = svgEl('text', {
          x: lbl.label_pos.x,
          y: lbl.label_pos.y + 1,
          'font-size': state === 'active' ? pinFont + 2 : pinFont,
        });
        t.textContent = String(lbl.number);
        g.appendChild(t);
        svg.appendChild(g);
      }
    } else if (mode === 'labeling') {
      // Subtle unlabeled markers on both target anatomical spot & distant pointer tip
      const dotR = Math.max(10, Math.round(W * 0.011));
      for (const lbl of diagram.labels || []) {
        svg.appendChild(svgEl('circle', {
          class: 'dv-dot-neutral',
          cx: lbl.target_pos.x,
          cy: lbl.target_pos.y,
          r: dotR,
          'data-target-num': lbl.number,
        }));
        if (
          lbl.label_pos &&
          Math.hypot(lbl.target_pos.x - lbl.label_pos.x, lbl.target_pos.y - lbl.label_pos.y) > 30
        ) {
          svg.appendChild(svgEl('circle', {
            class: 'dv-dot-neutral',
            cx: lbl.label_pos.x,
            cy: lbl.label_pos.y,
            r: Math.max(8, Math.round(dotR * 0.85)),
            opacity: '0.72',
            'data-label-tip-num': lbl.number,
          }));
        }
      }
      if (labelingOverlay) {
        const { targetNum, wrongPt, isCorrect } = labelingOverlay;
        const target = (diagram.labels || []).find((l) => l.number === targetNum);
        if (target) {
          // Highlight true anatomical location(s) in green
          const boxes = [target.hit_area, ...(target.extra_hit_areas || [])].filter(Boolean);
          for (const ha of boxes) {
            svg.appendChild(svgEl('rect', {
              x: ha.x,
              y: ha.y,
              width: ha.w,
              height: ha.h,
              rx: 14,
              fill: 'rgba(21, 140, 107, 0.16)',
              stroke: '#158C6B',
              'stroke-width': 4,
              'stroke-dasharray': isCorrect ? 'none' : '10 6',
            }));
          }
          svg.appendChild(svgEl('circle', {
            class: 'dv-dot-correct',
            cx: target.target_pos.x,
            cy: target.target_pos.y,
            r: Math.max(20, Math.round(W * 0.022)),
          }));
          const check = svgEl('text', {
            x: target.target_pos.x,
            y: target.target_pos.y + 1,
            fill: '#FFFFFF',
            'font-size': Math.round(W * 0.026),
            'font-weight': '700',
            'text-anchor': 'middle',
            'dominant-baseline': 'central',
          });
          check.textContent = '✓';
          svg.appendChild(check);
        }
        if (wrongPt) {
          svg.appendChild(svgEl('circle', {
            class: 'dv-dot-wrong',
            cx: wrongPt.x,
            cy: wrongPt.y,
            r: Math.max(18, Math.round(W * 0.019)),
          }));
          const xTxt = svgEl('text', {
            x: wrongPt.x,
            y: wrongPt.y + 1,
            fill: '#FFFFFF',
            'font-size': Math.round(W * 0.024),
            'font-weight': '700',
            'text-anchor': 'middle',
            'dominant-baseline': 'central',
          });
          xTxt.textContent = '×';
          svg.appendChild(xTxt);
        }
      }
    } else if (mode === 'study' && activeStudy != null) {
      const lbl = (diagram.labels || []).find((l) => l.number === activeStudy);
      if (lbl) {
        svg.appendChild(svgEl('line', {
          x1: lbl.label_pos.x,
          y1: lbl.label_pos.y,
          x2: lbl.target_pos.x,
          y2: lbl.target_pos.y,
          stroke: '#0B7E84',
          'stroke-width': 4,
          'stroke-dasharray': '8 5',
        }));
        svg.appendChild(svgEl('circle', {
          cx: lbl.target_pos.x,
          cy: lbl.target_pos.y,
          r: Math.max(16, Math.round(W * 0.018)),
          fill: 'rgba(11, 126, 132, 0.25)',
          stroke: '#0B7E84',
          'stroke-width': 5,
        }));
      }
    }
  }

  // Exact screen -> SVG image coordinate conversion using CTM inverse
  function clientToImageCoords(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const mapped = pt.matrixTransform(ctm.inverse());
    return { x: mapped.x, y: mapped.y };
  }

  // Check if image coords hit the expected target (tolerant to generous organ box + pin/dot proximity)
  function evaluateHit(imgX, imgY, targetLabel) {
    const dist = (ax, ay) => Math.hypot(imgX - ax, imgY - ay);
    const hitRadius = Math.max(48, W * 0.048);

    // 1. Direct proximity to target_pos or label_pos
    const dTarget = dist(targetLabel.target_pos.x, targetLabel.target_pos.y);
    const dLabel = dist(targetLabel.label_pos.x, targetLabel.label_pos.y);
    if (dTarget <= hitRadius || dLabel <= hitRadius) {
      return { isCorrect: true, distance: Math.min(dTarget, dLabel) };
    }

    // 2. Inside target's hit_area or extra_hit_areas (padded for touch ergonomics on phones)
    const boxes = [targetLabel.hit_area, ...(targetLabel.extra_hit_areas || [])].filter(Boolean);
    const pad = 14;
    for (const ha of boxes) {
      const inBox =
        imgX >= ha.x - pad &&
        imgX <= ha.x + ha.w + pad &&
        imgY >= ha.y - pad &&
        imgY <= ha.y + ha.h + pad;
      if (inBox) return { isCorrect: true, distance: dTarget };
    }

    return { isCorrect: false, distance: dTarget };
  }

  // Pointer drag + pinch zoom + tap detection
  const activePointers = new Map();
  let startPos = null;
  let moved = false;
  let lastPinchDist = null;

  function onPointerDown(e) {
    if (e.button && e.button !== 0) return;
    viewport.setPointerCapture?.(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 1) {
      startPos = { x: e.clientX, y: e.clientY, tx, ty };
      moved = false;
      viewport.classList.add('is-dragging');
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }
  }

  function onPointerMove(e) {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 1 && startPos) {
      const dx = e.clientX - startPos.x;
      const dy = e.clientY - startPos.y;
      if (Math.hypot(dx, dy) > 8) moved = true;
      if (moved) {
        tx = startPos.tx + dx;
        ty = startPos.ty + dy;
        applyTransform();
      }
    } else if (activePointers.size === 2 && lastPinchDist) {
      moved = true;
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const rect = viewport.getBoundingClientRect();
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      if (lastPinchDist > 10) zoomBy(dist / lastPinchDist, midX, midY);
      lastPinchDist = dist;
    }
  }

  function onPointerUp(e) {
    const wasTap = !moved && activePointers.size === 1;
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = null;
    if (activePointers.size === 0) {
      viewport.classList.remove('is-dragging');
      startPos = null;
    }

    if (!wasTap) return;

    if (mode === 'numbered' && onPinClick) {
      const pin = e.target.closest?.('[data-pin-num]');
      if (pin) {
        const num = parseInt(pin.getAttribute('data-pin-num'), 10);
        const lbl = (diagram.labels || []).find((l) => l.number === num);
        if (lbl) onPinClick(lbl);
      }
    } else if (mode === 'labeling' && onLabelingClick) {
      const imgCoords = clientToImageCoords(e.clientX, e.clientY);
      if (imgCoords.x >= 0 && imgCoords.x <= W && imgCoords.y >= 0 && imgCoords.y <= H) {
        onLabelingClick(imgCoords);
      }
    }
  }

  function onWheel(e) {
    e.preventDefault();
    const rect = viewport.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    zoomBy(e.deltaY < 0 ? 1.18 : 1 / 1.18, px, py);
  }

  viewport.addEventListener('pointerdown', onPointerDown);
  viewport.addEventListener('pointermove', onPointerMove);
  viewport.addEventListener('pointerup', onPointerUp);
  viewport.addEventListener('pointercancel', onPointerUp);
  viewport.addEventListener('wheel', onWheel, { passive: false });

  // Toolbar controls
  container.querySelector('[data-dv="zoom-in"]').addEventListener('click', () => zoomBy(1.35));
  container.querySelector('[data-dv="zoom-out"]').addEventListener('click', () => zoomBy(1 / 1.35));
  container.querySelector('[data-dv="reset"]').addEventListener('click', resetView);
  fsBtn.addEventListener('click', () => {
    const isFs = root.classList.toggle('is-fullscreen');
    fsBtn.innerHTML = isFs ? icon('minimize') : icon('maximize');
    setTimeout(() => { computeFit(); applyTransform(); }, 40);
  });

  // Resize observer keeps coordinates locked on orientation change / resize
  const ro = new ResizeObserver(() => {
    const prevBase = baseScale || 1;
    computeFit();
    const ratio = baseScale / prevBase;
    tx *= ratio;
    ty *= ratio;
    applyTransform();
  });
  ro.observe(viewport);

  resetView();
  renderSvg();

  return {
    resetView,
    setZoom,
    getZoom: () => zoom,
    updatePins(nextStates) {
      currentPinStates = { ...nextStates };
      renderSvg();
    },
    setLabelingOverlay(overlay) {
      labelingOverlay = overlay;
      renderSvg();
    },
    highlightStudyLabel(num) {
      activeStudy = num;
      renderSvg();
    },
    evaluateHit,
    // Expose helper strictly for coordinate math inspection / testing
    imageCoordsToClient(imgX, imgY) {
      const pt = svg.createSVGPoint();
      pt.x = imgX;
      pt.y = imgY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      const mapped = pt.matrixTransform(ctm);
      return { x: mapped.x, y: mapped.y };
    },
    destroy() {
      ro.disconnect();
    },
  };
}
