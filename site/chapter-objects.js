function setupChapterObjects(reducedMotion) {
  const TAU = Math.PI * 2;

  function ringMesh(rings, sides, twist = 0, offset = [0, 0, 0], stretch = [1, 1, 1]) {
    const vertices = rings.flatMap(([radius, y], row) => Array.from({ length: sides }, (_, i) => {
      const angle = i * TAU / sides + Math.PI / 4 + row * twist;
      return [Math.cos(angle) * radius, y, Math.sin(angle) * radius]
        .map((axis, j) => axis * stretch[j] + offset[j]);
    }));
    const faces = [Array.from({ length: sides }, (_, i) => i)];
    for (let row = 1; row < rings.length; row++) {
      for (let i = 0; i < sides; i++) {
        const top = row * sides + i;
        const next = row * sides + (i + 1) % sides;
        if (twist) faces.push([top - sides, next - sides, top], [top, next - sides, next]);
        else faces.push([top - sides, next - sides, next, top]);
      }
    }
    faces.push(Array.from({ length: sides }, (_, i) => vertices.length - sides + i));
    return faces.map(face => face.map(i => vertices[i]));
  }

  function orbitMesh() {
    const rows = 20;
    const sides = 8;
    const point = (row, side) => {
      const orbit = row / rows * TAU;
      const cross = side / sides * TAU;
      const radius = .82 + .22 * Math.cos(cross);
      return [radius * Math.cos(orbit), .22 * Math.sin(cross), radius * Math.sin(orbit)];
    };
    return Array.from({ length: rows * sides }, (_, i) => {
      const row = Math.floor(i / sides);
      const side = i % sides;
      return [point(row, side), point(row + 1, side), point(row + 1, side + 1), point(row, side + 1)];
    });
  }

  const models = [
    { selector: '#aigc', label: '生成影像晶体', opening: [.14, -.28], faces: ringMesh([[.02, -1.13], [.6, -.52], [.92, .12], [.55, .66], [.02, 1.04]], 5, .24) },
    { selector: '#three-d', label: '三维倒角方体', opening: [.38, -.29], faces: ringMesh([[.84, -.82], [1.1, -.6], [1.1, .6], [.84, .82]], 4) },
    { selector: '#shop', label: '商业视觉包装', opening: [.34, -.21], faces: [
      ...ringMesh([[.95, -.83], [1.06, -.72], [1.06, .27], [.96, .37]], 4),
      ...ringMesh([[1.1, .43], [1.14, .5], [1.14, .68], [1.04, .78]], 4, 0, [.08, 0, -.07]),
    ] },
    { selector: '#brand-ip', label: '创维角色头像', opening: [.03, -.22], faces: [
      ...ringMesh([[.11, -.45], [.48, -.24], [.53, .19], [.25, .51]], 6, .12, [-.64, .13, -.14], [.78, 1, .38]),
      ...ringMesh([[.11, -.45], [.48, -.24], [.53, .19], [.25, .51]], 6, .12, [.64, .13, -.14], [.78, 1, .38]),
      ...ringMesh([[.26, -.63], [.57, -.38], [.68, .31], [.42, .71]], 8),
      ...ringMesh([[.12, -.42], [.24, -.18], [.26, .23]], 6, 0, [0, -.43, .48], [.8, 1, .82]),
    ] },
    { selector: '#profile', label: '关于我的光环', opening: [.78, -.65], faces: orbitMesh() },
  ];

  function draw(ctx, width, height, faces, pitch, yaw) {
    const sp = Math.sin(pitch);
    const cp = Math.cos(pitch);
    const sy = Math.sin(yaw);
    const cy = Math.cos(yaw);
    const size = Math.min(height * .41, width * .25);
    const turn = ([x, y, z]) => {
      const depth = z * cy - x * sy;
      return [x * cy + z * sy, y * cp - depth * sp, y * sp + depth * cp];
    };
    const sorted = faces.map(face => face.map(turn)).sort((a, b) =>
      a.reduce((sum, p) => sum + p[2], 0) / a.length - b.reduce((sum, p) => sum + p[2], 0) / b.length);

    ctx.clearRect(0, 0, width, height);
    ctx.lineJoin = 'round';
    ctx.lineWidth = .7;
    for (const points of sorted) {
      const [a, b, c] = points;
      const u = b.map((n, i) => n - a[i]);
      const v = c.map((n, i) => n - a[i]);
      const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const length = Math.hypot(...normal);
      if (length < .0001) continue;
      const direction = Math.sign(normal[2]);
      const light = Math.max(0, direction * (-.46 * normal[0] + .67 * normal[1] + .58 * normal[2]) / length);
      const sheen = Math.pow(light, 3);
      ctx.beginPath();
      for (const [x, y, z] of points) {
        const perspective = size * 6 / (6 - z);
        ctx.lineTo(width / 2 + x * perspective, height / 2 - y * perspective);
      }
      ctx.closePath();
      ctx.fillStyle = `rgb(${Math.round(18 + light * 34 + sheen * 97)} ${Math.round(31 + light * 58 + sheen * 98)} ${Math.round(69 + light * 112 + sheen * 69)})`;
      ctx.strokeStyle = `rgb(138 177 255 / ${.24 + sheen * .38})`;
      ctx.fill();
      ctx.stroke();
    }
  }

  for (const model of models) {
    const heading = document.querySelector(`${model.selector} :is(.section-heading, .profile-lead)`);
    const button = document.createElement('button');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!heading || !context) continue;
    button.type = 'button';
    button.className = 'chapter-object';
    button.setAttribute('aria-label', `切换${model.label}视角`);
    button.setAttribute('aria-pressed', 'false');
    button.title = `切换${model.label}视角`;
    canvas.setAttribute('aria-hidden', 'true');
    button.append(canvas);
    heading.append(button);
    let width = 0;
    let height = 0;
    let frame = 0;
    let alternate = false;
    let pointerX = 0;
    let pointerY = 0;
    let [pitch, yaw] = model.opening;

    function paint() {
      frame = 0;
      if (!width || !height) return;
      const targetPitch = model.opening[0] + (alternate ? .43 : 0) + pointerY;
      const targetYaw = model.opening[1] + (alternate ? 1.04 : 0) + pointerX;
      const stillMoving = Math.abs(targetPitch - pitch) + Math.abs(targetYaw - yaw) > .008;
      if (reducedMotion.matches || !stillMoving) {
        pitch = targetPitch;
        yaw = targetYaw;
      } else {
        pitch += (targetPitch - pitch) * .24;
        yaw += (targetYaw - yaw) * .24;
        frame = requestAnimationFrame(paint);
      }
      draw(context, width, height, model.faces, pitch, yaw);
    }

    function queue() {
      if (!frame) frame = requestAnimationFrame(paint);
    }

    const resize = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect;
      width = w;
      height = h;
      const scale = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
      queue();
    });
    resize.observe(canvas);

    function resetPointer() {
      pointerX = 0;
      pointerY = 0;
      queue();
    }

    button.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse' || reducedMotion.matches || !width || !height) return;
      pointerX = (event.offsetX / width - .5) * .64;
      pointerY = (.5 - event.offsetY / height) * .52;
      queue();
    });
    button.addEventListener('pointerleave', resetPointer);
    button.addEventListener('pointercancel', resetPointer);
    reducedMotion.addEventListener('change', resetPointer);
    button.addEventListener('click', () => {
      alternate = !alternate;
      button.setAttribute('aria-pressed', String(alternate));
      resetPointer();
    });
  }
}
