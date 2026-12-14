// Drawing fish in code. One parametric body (shape from fish-data.js) with a
// tail that beats, fins, an eye, and a pattern layer (stripes / spots /
// bands / glow). Used for the leaping catch, the catch card, the collection
// log, and — darkened and flattened — the shadows circling the bobber.

// Body proportions per shape: [length, height] in unit space, tail size.
const SHAPES = {
  slim: { len: 2.2, hgt: 0.62, tail: 0.55 },
  round: { len: 1.8, hgt: 0.95, tail: 0.5 },
  long: { len: 2.9, hgt: 0.5, tail: 0.42 },
  flat: { len: 1.5, hgt: 1.25, tail: 0.38 },
  spiky: { len: 1.6, hgt: 1.05, tail: 0.4 },
};

function bodyPath(ctx, len, hgt) {
  ctx.beginPath();
  ctx.moveTo(len * 0.5, 0); // nose
  ctx.bezierCurveTo(len * 0.28, -hgt * 0.55, -len * 0.18, -hgt * 0.52, -len * 0.42, -hgt * 0.14);
  ctx.lineTo(-len * 0.46, 0);
  ctx.lineTo(-len * 0.42, hgt * 0.14);
  ctx.bezierCurveTo(-len * 0.18, hgt * 0.52, len * 0.28, hgt * 0.55, len * 0.5, 0);
  ctx.closePath();
}

// Draw a fish centred at (x, y). size = body length in px. flip = facing left.
// beat = tail-beat phase. silhouette = flat dark shape (log / shadows).
export function drawFish(ctx, x, y, size, sp, { flip = false, beat = 0, alpha = 1, silhouette = false, angle = 0 } = {}) {
  const s = SHAPES[sp.shape] || SHAPES.slim;
  const u = size / s.len; // unit -> px
  const len = s.len, hgt = s.hgt;
  const wag = Math.sin(beat) * 0.16;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale((flip ? -1 : 1) * u, u);
  ctx.globalAlpha = alpha;

  const body = silhouette ? '#22303c' : sp.body;
  const belly = silhouette ? '#22303c' : sp.belly;
  const fin = silhouette ? '#1a2630' : sp.fin;
  const mark = silhouette ? '#22303c' : sp.mark;

  if (!silhouette && sp.pattern === 'glow') {
    ctx.save();
    ctx.shadowColor = sp.mark;
    ctx.shadowBlur = 0.55;
    bodyPath(ctx, len, hgt);
    ctx.fillStyle = body;
    ctx.fill();
    ctx.restore();
  }

  // Tail fin, beating.
  ctx.save();
  ctx.translate(-len * 0.44, 0);
  ctx.rotate(wag);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-s.tail, -hgt * 0.52);
  ctx.quadraticCurveTo(-s.tail * 0.72, 0, -s.tail, hgt * 0.52);
  ctx.closePath();
  ctx.fillStyle = fin;
  ctx.globalAlpha = alpha * 0.92;
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = alpha;

  // Dorsal fin (spikes for the spiky shapes).
  ctx.beginPath();
  if (sp.shape === 'spiky') {
    for (let i = 0; i < 6; i++) {
      const fx = len * 0.3 - i * len * 0.11;
      const fy = -hgt * (0.42 - Math.abs(i - 2.5) * 0.045);
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx - 0.07, fy - 0.24);
      ctx.lineTo(fx - 0.14, fy + 0.03);
    }
  } else {
    ctx.moveTo(len * 0.22, -hgt * 0.44);
    ctx.quadraticCurveTo(-len * 0.05, -hgt * 0.78, -len * 0.3, -hgt * 0.4);
    ctx.quadraticCurveTo(-len * 0.02, -hgt * 0.34, len * 0.22, -hgt * 0.44);
  }
  ctx.fillStyle = fin;
  ctx.fill();

  // Body with a belly gradient.
  bodyPath(ctx, len, hgt);
  const grad = ctx.createLinearGradient(0, -hgt * 0.55, 0, hgt * 0.55);
  grad.addColorStop(0, body);
  grad.addColorStop(0.62, body);
  grad.addColorStop(1, belly);
  ctx.fillStyle = grad;
  ctx.fill();

  // Pattern, clipped to the body.
  if (!silhouette && sp.pattern !== 'plain') {
    ctx.save();
    bodyPath(ctx, len, hgt);
    ctx.clip();
    ctx.fillStyle = mark;
    if (sp.pattern === 'stripes') {
      ctx.globalAlpha = alpha * 0.75;
      ctx.fillRect(-len * 0.45, -hgt * 0.1, len * 0.95, hgt * 0.2);
      ctx.globalAlpha = alpha * 0.35;
      ctx.fillRect(-len * 0.45, -hgt * 0.34, len * 0.95, hgt * 0.1);
    } else if (sp.pattern === 'bands') {
      ctx.globalAlpha = alpha * 0.7;
      for (let i = 0; i < 4; i++) {
        const bx = len * 0.26 - i * len * 0.2;
        ctx.beginPath();
        ctx.ellipse(bx, 0, len * 0.055, hgt * 0.6, 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (sp.pattern === 'spots') {
      ctx.globalAlpha = alpha * 0.8;
      const spots = [[0.24, -0.18, 0.13], [0.02, 0.1, 0.17], [-0.2, -0.14, 0.12], [-0.34, 0.12, 0.09], [0.34, 0.14, 0.08]];
      for (const [sx, sy, r] of spots) {
        ctx.beginPath();
        ctx.ellipse(sx * len, sy * hgt * 1.6, r * len * 0.55, r * hgt * 1.15, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (sp.pattern === 'glow') {
      ctx.globalAlpha = alpha * 0.85;
      for (let i = 0; i < 7; i++) {
        const gx = len * 0.34 - i * len * 0.12;
        ctx.beginPath();
        ctx.arc(gx, Math.sin(i * 1.7) * hgt * 0.2, 0.045, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.globalAlpha = alpha;
  }

  // Wet sheen along the back and a soft rim light, clipped to the body.
  if (!silhouette) {
    ctx.save();
    bodyPath(ctx, len, hgt);
    ctx.clip();
    const sheen = ctx.createLinearGradient(0, -hgt * 0.6, 0, hgt * 0.25);
    sheen.addColorStop(0, 'rgba(255,255,255,0.42)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0.10)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-len * 0.55, -hgt * 0.65, len * 1.1, hgt * 0.95);
    // Faint scale arcs catching the light.
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 0.022;
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 7; i++) {
        const sx2 = len * 0.3 - i * len * 0.11 - (row % 2) * len * 0.055;
        const sy2 = -hgt * 0.28 + row * hgt * 0.26;
        ctx.beginPath();
        ctx.arc(sx2, sy2, len * 0.055, 0.25, Math.PI - 0.25);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.globalAlpha = alpha;
  }

  // Gill curve and pectoral fin.
  ctx.beginPath();
  ctx.arc(len * 0.3, 0, hgt * 0.34, -1.15, 1.15);
  ctx.strokeStyle = silhouette ? '#22303c' : 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 0.035;
  ctx.stroke();
  ctx.save();
  ctx.translate(len * 0.16, hgt * 0.16);
  ctx.rotate(0.7 + wag * 0.7);
  ctx.beginPath();
  ctx.ellipse(0, 0.14, 0.09, 0.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = fin;
  ctx.globalAlpha = alpha * 0.9;
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = alpha;

  // Catfish / angler extras: whiskers, lure.
  if (!silhouette && sp.id === 'catfish') {
    ctx.strokeStyle = mark;
    ctx.lineWidth = 0.03;
    for (const dy of [-0.08, 0.08]) {
      ctx.beginPath();
      ctx.moveTo(len * 0.46, dy);
      ctx.quadraticCurveTo(len * 0.66, dy * 2.4, len * 0.78, dy * 3.4);
      ctx.stroke();
    }
  }
  if (!silhouette && sp.id === 'abyss-angler') {
    ctx.strokeStyle = fin;
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    ctx.moveTo(len * 0.3, -hgt * 0.42);
    ctx.quadraticCurveTo(len * 0.52, -hgt * 0.85, len * 0.66, -hgt * 0.55);
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = '#ffe98a';
    ctx.shadowBlur = 0.4;
    ctx.beginPath();
    ctx.arc(len * 0.66, -hgt * 0.5, 0.075, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe98a';
    ctx.fill();
    ctx.restore();
  }

  // Eye and mouth.
  if (!silhouette) {
    ctx.beginPath();
    ctx.arc(len * 0.36, -hgt * 0.14, 0.055, 0, Math.PI * 2);
    ctx.fillStyle = '#14202a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(len * 0.375, -hgt * 0.17, 0.02, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(len * 0.47, hgt * 0.05, 0.07, 0.4, 2.2);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 0.03;
    ctx.stroke();
  }

  ctx.restore();
}

// A dark shape gliding under the surface near the bobber.
export function drawShadow(ctx, x, y, size, sp, beat, alpha = 0.34) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.42); // squashed by the viewing angle
  ctx.translate(-x, -y);
  drawFish(ctx, x, y, size, sp, { flip: Math.cos(beat * 0.22) < 0, beat, alpha, silhouette: true });
  ctx.restore();
}
