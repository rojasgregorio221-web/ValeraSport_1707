const active = new WeakMap();
const reduceEffects = window.matchMedia?.('(prefers-reduced-transparency: reduce), (prefers-contrast: more), (prefers-reduced-motion: reduce), (forced-colors: active)');

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function capsule(ctx, x, y, width, height) {
  const radius = Math.min(width, height) / 2;
  ctx.fillRect(x + radius, y, width - 2 * radius, height);
  ellipse(ctx, x + radius, y + height / 2, radius, height / 2);
  ellipse(ctx, x + width - radius, y + height / 2, radius, height / 2);
}

function bridge(ctx, from, to, y, left, right, neck) {
  const pull = (to - from) * .49;
  ctx.beginPath();
  ctx.moveTo(from, y - left);
  ctx.bezierCurveTo(from + pull, y - neck, to - pull, y - neck, to, y - right);
  ctx.lineTo(to, y + right);
  ctx.bezierCurveTo(to - pull, y + neck, from + pull, y + neck, from, y + left);
  ctx.closePath();
  ctx.fill();
}

function finishDockDrop(nav) {
  active.get(nav)?.();
}

function drawDockDrop(nav, marker, from, to, slide, duration) {
  if (reduceEffects?.matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'dock-drop';
  canvas.setAttribute('aria-hidden', 'true');
  const mask = document.createElement('canvas');
  const surface = canvas.getContext('2d');
  const ctx = mask.getContext('2d');
  if (!surface || !ctx || typeof ctx.ellipse !== 'function') return;
  const width = nav.clientWidth;
  const height = nav.clientHeight;
  if (!width || !height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = mask.width = Math.ceil(width * ratio);
  canvas.height = mask.height = Math.ceil(height * ratio);
  ctx.scale(canvas.width / width, canvas.height / height);
  surface.scale(canvas.width / width, canvas.height / height);

  const style = getComputedStyle(marker);
  const glass = ctx.createLinearGradient(0, 0, 0, height);
  const rim = style.getPropertyValue('--dock-drop-rim').trim();
  glass.addColorStop(0, '#fffefdc9');
  glass.addColorStop(.45, '#d9efff66');
  glass.addColorStop(1, '#72c3f18f');
  const origin = from.left + from.width / 2;
  const direction = Math.sign(to.left + to.width / 2 - origin) || 1;
  let frame;
  const finish = () => {
    cancelAnimationFrame(frame);
    canvas.remove();
    marker.classList.remove('tab-indicator-moving');
    if (active.get(nav) === finish) active.delete(nav);
  };

  function paint() {
    if (!canvas.isConnected) return finish();
    const progress = Math.max(0, Math.min(1, Number(slide.currentTime || 0) / duration));
    if (progress >= 1 || reduceEffects?.matches) return finish();
    const box = canvas.getBoundingClientRect();
    const body = marker.getBoundingClientRect();
    const x = body.left - box.left;
    const y = body.top - box.top;
    const centerY = y + body.height / 2;

    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff';
    capsule(ctx, x, y, body.width, body.height);

    // La gota anterior se contrae mientras se estrecha la unión con la pastilla.
    if (progress < .74) {
      const pull = Math.abs(body.left + body.width / 2 - origin);
      const radius = from.height / 2 * Math.pow(1 - progress / .74, .85);
      const tail = origin - box.left + direction * Math.min(pull * .12, 12);
      ellipse(ctx, tail, centerY, radius, radius);
      const start = tail + direction * radius * .6;
      const end = direction > 0 ? x + body.height * .18 : x + body.width - body.height * .18;
      const span = (end - start) * direction;
      const neck = 6 * (1 - progress / .48);
      if (span > 0 && span < 70 && neck > 0) {
        bridge(ctx, start, end, centerY, radius * .68, body.height * .28, neck);
      }
    }

    // Un solo borde para toda la silueta evita líneas internas donde el vidrio se une.
    surface.globalCompositeOperation = 'source-over';
    surface.clearRect(0, 0, width, height);
    for (const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      surface.drawImage(mask, dx, dy, width, height);
    }
    surface.globalCompositeOperation = 'destination-out';
    surface.drawImage(mask, 0, 0, width, height);
    surface.globalCompositeOperation = 'source-in';
    surface.fillStyle = rim;
    surface.fillRect(0, 0, width, height);

    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = glass;
    ctx.fillRect(0, 0, width, height);
    surface.globalCompositeOperation = 'source-over';
    surface.drawImage(mask, 0, 0, width, height);
    frame = requestAnimationFrame(paint);
  }

  active.set(nav, finish);
  nav.prepend(canvas);
  marker.classList.add('tab-indicator-moving');
  paint();
  slide.finished.then(() => {
    if (active.get(nav) === finish) finish();
  }, () => {
    if (active.get(nav) === finish) finish();
  });
}
