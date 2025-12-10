/**
 * Magic Lasso Editor architecture
 * - workingCanvas keeps the mutable bitmap so we can redraw without losing edits
 * - state tracks lasso geometry, editing/eyedropper modes, and view metadata
 * - render() always draws the bitmap first, then overlays the lasso/handles
 * - fillSelection() clips to the lasso path on the working canvas to flatten colors
 */
const canvas = document.getElementById('editorCanvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const workingCanvas = document.createElement('canvas');
const workingCtx = workingCanvas.getContext('2d', { willReadFrequently: true });

const ui = {
  dropzone: document.getElementById('dropzone'),
  fileInput: document.getElementById('fileInput'),
  fillColor: document.getElementById('fillColor'),
  colorValue: document.getElementById('colorValue'),
  opacity: document.getElementById('opacity'),
  opacityValue: document.getElementById('opacityValue'),
  eyedropper: document.getElementById('eyedropper'),
  fillSelection: document.getElementById('fillSelection'),
  startLasso: document.getElementById('startLasso'),
  closeLasso: document.getElementById('closeLasso'),
  clearLasso: document.getElementById('clearLasso'),
  editMode: document.getElementById('editMode'),
  statusText: document.getElementById('statusText'),
  statusBadges: document.getElementById('statusBadges'),
  canvasHint: document.getElementById('canvasHint'),
  download: document.getElementById('downloadResult'),
  fitToScreen: document.getElementById('fitToScreen'),
  resetView: document.getElementById('resetView'),
};

const state = {
  hasImage: false,
  imageName: '',
  lassoPoints: [],
  lassoClosed: false,
  isDrawingStroke: false,
  editMode: false,
  draggingPointIndex: null,
  draggingSelection: false,
  selectionSnapshot: null,
  dragStart: null,
  hoverPointIndex: null,
  eyedropperActive: false,
  fillOpacity: 1,
  viewScale: 1,
};

const POINT_THRESHOLD = 8; // px for hover / selection
const POINT_SPACING = 4; // px between sampled freehand points

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function getPointerPosition(evt) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (evt.clientX - rect.left) * scaleX,
    y: (evt.clientY - rect.top) * scaleY,
  };
}

function resetWorkingCanvas(width, height) {
  workingCanvas.width = width;
  workingCanvas.height = height;
  canvas.width = width;
  canvas.height = height;
  applyViewScale(state.viewScale);
}

function applyViewScale(scale) {
  state.viewScale = scale;
  canvas.style.width = `${canvas.width * scale}px`;
  canvas.style.height = `${canvas.height * scale}px`;
}

function fitCanvasToWrapper() {
  const wrapper = document.querySelector('.canvas-wrapper');
  if (!wrapper) return;
  const maxWidth = wrapper.clientWidth - 32;
  const scale = Math.min(1, maxWidth / canvas.width);
  applyViewScale(scale);
}

function resetViewScale() {
  applyViewScale(1);
}

function setStatus(message, badges = []) {
  ui.statusText.textContent = message;
  ui.statusBadges.innerHTML = '';
  badges.forEach((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    ui.statusBadges.appendChild(li);
  });
}

function updateStatus() {
  if (!state.hasImage) {
    setStatus('Load an image to begin.', []);
    ui.canvasHint.textContent = 'Drop an image to begin.';
    return;
  }
  const badges = [];
  badges.push(`${workingCanvas.width} × ${workingCanvas.height}px`);
  if (state.imageName) badges.push(state.imageName);
  if (state.lassoPoints.length) {
    badges.push(`${state.lassoPoints.length} anchors`);
    if (state.lassoClosed) badges.push('closed path');
  }
  setStatus(state.lassoClosed ? 'Selection ready for fill.' : 'Trace a region with the lasso.', badges);
  ui.canvasHint.textContent = state.lassoClosed
    ? 'Click Fill selection to flatten this region.'
    : 'Trace the region you want to recolor.';
}

function addPoint(point, force = false) {
  const pts = state.lassoPoints;
  if (!pts.length || force) {
    pts.push(point);
    return;
  }
  const last = pts[pts.length - 1];
  if (distance(point, last) >= POINT_SPACING) {
    pts.push(point);
  }
}

function drawSelectionOverlay() {
  if (!state.lassoPoints.length) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = state.lassoClosed ? 'rgba(37, 99, 235, 0.95)' : 'rgba(37, 99, 235, 0.65)';
  ctx.lineWidth = 2;
  ctx.fillStyle = state.lassoClosed ? 'rgba(37, 99, 235, 0.08)' : 'rgba(37, 99, 235, 0.05)';
  ctx.beginPath();
  ctx.moveTo(state.lassoPoints[0].x, state.lassoPoints[0].y);
  for (let i = 1; i < state.lassoPoints.length; i += 1) {
    ctx.lineTo(state.lassoPoints[i].x, state.lassoPoints[i].y);
  }
  if (state.lassoClosed) {
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = 1.5;
  state.lassoPoints.forEach((point, index) => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (index === state.hoverPointIndex) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 9, 0, Math.PI * 2);
      ctx.strokeStyle = '#2563eb';
      ctx.setLineDash([4, 2]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  });
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (state.hasImage) {
    ctx.drawImage(workingCanvas, 0, 0);
  } else {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  drawSelectionOverlay();
}

function updateButtons() {
  const readyForLasso = state.hasImage;
  ui.startLasso.disabled = !readyForLasso;
  ui.clearLasso.disabled = !state.lassoPoints.length;
  ui.closeLasso.disabled = !(state.lassoPoints.length >= 3 && !state.lassoClosed);
  ui.fillSelection.disabled = !(state.lassoClosed && state.hasImage);
  ui.eyedropper.disabled = !state.hasImage;
  ui.download.disabled = !state.hasImage;
  ui.fitToScreen.disabled = !state.hasImage;
  ui.resetView.disabled = !state.hasImage;
}

function resetLasso() {
  state.lassoPoints = [];
  state.lassoClosed = false;
  state.isDrawingStroke = false;
  state.draggingPointIndex = null;
  state.draggingSelection = false;
  state.hoverPointIndex = null;
  render();
  updateButtons();
  updateStatus();
}

function closeLasso() {
  if (state.lassoPoints.length < 3) return;
  state.lassoClosed = true;
  state.isDrawingStroke = false;
  render();
  updateButtons();
  updateStatus();
}

function handleFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    setStatus('Unsupported file. Please pick an image.', []);
    return;
  }
  state.imageName = file.name;

  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const maxDimension = 1600;
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        const scale = Math.min(maxDimension / width, maxDimension / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      resetWorkingCanvas(width, height);
      workingCtx.clearRect(0, 0, width, height);
      workingCtx.drawImage(img, 0, 0, width, height);
      state.hasImage = true;
      resetLasso();
      render();
      updateButtons();
      updateStatus();
      fitCanvasToWrapper();
    };
    img.onerror = () => {
      setStatus('Failed to load image. Please try a different file.', []);
    };
    img.src = reader.result;
  };
  reader.onerror = () => {
    setStatus('Unable to read file.', []);
  };
  reader.readAsDataURL(file);
}

function beginEyedropper() {
  state.eyedropperActive = true;
  ui.eyedropper.textContent = 'Click canvas…';
  canvas.style.cursor = 'crosshair';
}

function endEyedropper() {
  state.eyedropperActive = false;
  ui.eyedropper.textContent = 'Eyedropper';
  canvas.style.cursor = '';
}

function setFillColor(hex) {
  ui.fillColor.value = hex;
  ui.colorValue.textContent = hex.toUpperCase();
}

function sampleColorAt(pos) {
  const { data } = workingCtx.getImageData(pos.x, pos.y, 1, 1);
  const hex = `#${[data[0], data[1], data[2]]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')}`;
  setFillColor(hex);
}

function fillSelection() {
  if (!state.lassoClosed || !state.lassoPoints.length) return;
  workingCtx.save();
  workingCtx.beginPath();
  workingCtx.moveTo(state.lassoPoints[0].x, state.lassoPoints[0].y);
  state.lassoPoints.slice(1).forEach((pt) => workingCtx.lineTo(pt.x, pt.y));
  workingCtx.closePath();
  workingCtx.clip();
  workingCtx.globalAlpha = state.fillOpacity;
  workingCtx.fillStyle = ui.fillColor.value;
  workingCtx.fillRect(0, 0, workingCanvas.width, workingCanvas.height);
  workingCtx.restore();
  render();
  setStatus('Selection filled. Start another region or export result.', [
    `${workingCanvas.width} × ${workingCanvas.height}px`,
    'color flattened',
  ]);
}

function downloadImage() {
  const url = workingCanvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = url;
  link.download = 'magic-lasso.png';
  link.click();
}

function handlePointerDown(evt) {
  if (!state.hasImage) return;
  const pos = getPointerPosition(evt);
  state.dragStart = pos;

  if (state.eyedropperActive) {
    sampleColorAt(pos);
    endEyedropper();
    render();
    return;
  }

  if (state.editMode && state.lassoPoints.length) {
    const idx = state.lassoPoints.findIndex((pt) => distance(pt, pos) < POINT_THRESHOLD);
    if (idx !== -1) {
      state.draggingPointIndex = idx;
      return;
    }
    if (state.lassoClosed && pointInPolygon(pos, state.lassoPoints)) {
      state.draggingSelection = true;
      state.selectionSnapshot = state.lassoPoints.map((pt) => ({ ...pt }));
      return;
    }
  }

  if (!state.lassoPoints.length || state.lassoClosed) {
    resetLasso();
    state.isDrawingStroke = true;
    addPoint(pos, true);
    render();
    return;
  }

  state.isDrawingStroke = true;
  addPoint(pos, true);
  render();
}

function handlePointerMove(evt) {
  const pos = getPointerPosition(evt);

  if (state.eyedropperActive) {
    canvas.style.cursor = 'crosshair';
  }

  if (state.isDrawingStroke) {
    addPoint(pos);
    render();
    updateButtons();
    return;
  }

  if (state.draggingPointIndex !== null) {
    state.lassoPoints[state.draggingPointIndex] = {
      x: clamp(pos.x, 0, canvas.width),
      y: clamp(pos.y, 0, canvas.height),
    };
    render();
    return;
  }

  if (state.draggingSelection && state.selectionSnapshot) {
    const dx = pos.x - state.dragStart.x;
    const dy = pos.y - state.dragStart.y;
    state.lassoPoints = state.selectionSnapshot.map((pt) => ({
      x: clamp(pt.x + dx, 0, canvas.width),
      y: clamp(pt.y + dy, 0, canvas.height),
    }));
    render();
    return;
  }

  if (state.editMode && state.lassoPoints.length) {
    const idx = state.lassoPoints.findIndex((pt) => distance(pt, pos) < POINT_THRESHOLD);
    state.hoverPointIndex = idx !== -1 ? idx : null;
    canvas.style.cursor = idx !== -1 ? 'pointer' : '';
    render();
    return;
  }

  if (state.hoverPointIndex !== null) {
    state.hoverPointIndex = null;
    render();
  }
}

function handlePointerUp() {
  if (state.isDrawingStroke) {
    state.isDrawingStroke = false;
    updateButtons();
    updateStatus();
  }
  if (state.draggingPointIndex !== null) {
    state.draggingPointIndex = null;
    updateStatus();
  }
  if (state.draggingSelection) {
    state.draggingSelection = false;
    state.selectionSnapshot = null;
    updateStatus();
  }
}

function handleDoubleClick() {
  if (state.isDrawingStroke) return;
  closeLasso();
}

function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i += 1) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect = yi > point.y !== yj > point.y && point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function handleKeydown(evt) {
  if (evt.key === 'Escape' && state.lassoPoints.length) {
    evt.preventDefault();
    resetLasso();
  }
  if ((evt.key === 'Backspace' || evt.key === 'Delete') && state.lassoPoints.length && !state.lassoClosed) {
    evt.preventDefault();
    state.lassoPoints.pop();
    render();
    updateButtons();
    updateStatus();
  }
  if (evt.key === 'Enter' && state.lassoPoints.length >= 3 && !state.lassoClosed) {
    evt.preventDefault();
    closeLasso();
  }
}

function wireEvents() {
  ui.fileInput.addEventListener('change', (evt) => {
    const [file] = evt.target.files;
    handleFile(file);
    evt.target.value = '';
  });

  ['dragenter', 'dragover'].forEach((type) => {
    ui.dropzone.addEventListener(type, (evt) => {
      evt.preventDefault();
      evt.stopPropagation();
      ui.dropzone.classList.add('dragover');
    });
  });

  ['dragleave', 'drop'].forEach((type) => {
    ui.dropzone.addEventListener(type, (evt) => {
      evt.preventDefault();
      evt.stopPropagation();
      ui.dropzone.classList.remove('dragover');
    });
  });

  ui.dropzone.addEventListener('drop', (evt) => {
    const file = evt.dataTransfer.files[0];
    handleFile(file);
  });

  ui.startLasso.addEventListener('click', () => {
    if (!state.hasImage) return;
    resetLasso();
    state.isDrawingStroke = false;
    setStatus('Drag on the canvas to trace your selection.', [
      'lasso ready',
      `${workingCanvas.width} × ${workingCanvas.height}px`,
    ]);
  });

  ui.closeLasso.addEventListener('click', () => closeLasso());
  ui.clearLasso.addEventListener('click', () => resetLasso());

  ui.editMode.addEventListener('change', (evt) => {
    state.editMode = evt.target.checked;
    state.hoverPointIndex = null;
    if (!state.editMode) {
      canvas.style.cursor = '';
    }
  });

  ui.fillSelection.addEventListener('click', () => fillSelection());
  ui.eyedropper.addEventListener('click', () => {
    if (state.eyedropperActive) {
      endEyedropper();
    } else {
      beginEyedropper();
    }
  });

  ui.fillColor.addEventListener('input', (evt) => {
    const hex = evt.target.value.toUpperCase();
    ui.colorValue.textContent = hex;
  });

  ui.opacity.addEventListener('input', (evt) => {
    const value = Number(evt.target.value);
    state.fillOpacity = value / 100;
    ui.opacityValue.textContent = `${value}%`;
  });

  ui.download.addEventListener('click', () => downloadImage());
  ui.fitToScreen.addEventListener('click', () => fitCanvasToWrapper());
  ui.resetView.addEventListener('click', () => resetViewScale());

  canvas.addEventListener('pointerdown', handlePointerDown);
  canvas.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);
  canvas.addEventListener('dblclick', handleDoubleClick);
  window.addEventListener('keydown', handleKeydown);

  window.addEventListener('resize', () => {
    if (state.hasImage && state.viewScale !== 1) {
      fitCanvasToWrapper();
    }
  });
}

function init() {
  render();
  updateButtons();
  updateStatus();
  wireEvents();
}

init();
