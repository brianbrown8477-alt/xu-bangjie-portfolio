function setupChapterObjects(reducedMotion) {
  const models = [
    ['aigc', 'AI 字标', [.23, -.30], [.26, .36], 3.70, letters],
    ['three-d', '三维立方体', [.34, -.43], [.32, .51], 4.12, cube],
    ['shop', '购物车', [.30, -.33], [.32, .47], 4.14, cart],
    ['brand-ip', 'IP 角色', [.22, -.31], [.23, .52], 3.82, mascot],
    ['profile', '作品册', [.24, -.37], [.25, .48], 4.38, folio],
  ];
  const T = window.THREE;
  const width = 480, height = 336;
  let stage;

  function studio() {
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setSize(width, height, false);
    renderer.setClearColor(0, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.26;

    // Broad white panels provide the highlights shared by all five icons.
    const room = new T.Scene();
    room.background = new T.Color(0x344a76);
    function softbox(position, w, h, color, strength) {
      const light = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(strength) }));
      light.position.set(...position);
      light.lookAt(0, 0, 0);
      room.add(light);
    }
    softbox([-3.7, 3.3, 5], 1.48, 2.18, 0xf0faff, 8.6);
    softbox([4, 2, 2], .82, 4.6, 0xd3e7ff, 7.2);
    softbox([.5, 5, -5], 4.3, .75, 0xf3fcff, 5.4);
    softbox([-1, -5, 2], 5, 2.7, 0x60dfff, 5.5);
    const pmrem = new T.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(room, .04);
    pmrem.dispose();
    room.traverse(node => {
      node.geometry?.dispose();
      node.material?.dispose();
    });

    const scene = new T.Scene();
    scene.environment = environment.texture;
    const key = new T.DirectionalLight(0xe2f4ff, 1.8);
    key.position.set(-3, 4, 5);
    scene.add(key);
    const rim = new T.DirectionalLight(0xb5d6ff, 2.4);
    rim.position.set(4, 2, -4);
    scene.add(rim);
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 30);
    camera.position.z = 9;
    const material = (color, roughness = .28, metalness = .04, clearcoat = .65) => new T.MeshPhysicalMaterial({
      color, roughness, metalness, clearcoat, clearcoatRoughness: .22, envMapIntensity: .72,
    });
    function glass(color, tint, transmission, thickness) {
      const surface = new T.MeshPhysicalMaterial({
        color, transmission, thickness, attenuationColor: new T.Color(tint), attenuationDistance: 1.65,
        ior: 1.46, roughness: .13, clearcoat: .85, clearcoatRoughness: .08, envMapIntensity: .82,
        premultipliedAlpha: true,
      });
      // Keep the refracted model detail while letting the HTML backdrop show through the face.
      surface.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          #include <opaque_fragment>
          float facing = clamp(normal.z, 0.0, 1.0);
          float edge = pow(1.0 - facing, 1.6);
          float crown = smoothstep(0.0, 1.12, vWorldPosition.y);
          float base = 1.0 - smoothstep(-0.93, -0.15, vWorldPosition.y);
          float sheen = smoothstep(0.23, 1.5, length(totalSpecular));
          float glaze = clamp(edge + sheen * 0.68 + base * 0.24, 0.0, 1.0);
          vec3 blue = mix(vec3(0.006, 0.067, 0.73), vec3(0.16, 0.53, 0.93), crown);
          vec3 caustic = vec3(0.018, 0.71, 1.0) * base * (0.21 + edge * 0.92);
          float blueDensity = material.transmission * (1.0 - 0.79 * sheen);
          gl_FragColor.rgb = gl_FragColor.rgb * mix(vec3(1.0), vec3(0.47, 0.78, 1.0), blueDensity);
          gl_FragColor.rgb += blue * 0.51 * blueDensity + caustic * material.transmission;
          gl_FragColor.a = max(gl_FragColor.a * 0.88, mix(0.87 - 0.43 * material.transmission, 1.0, glaze));
        `);
      };
      return surface;
    }
    return { renderer, scene, camera, materials: {
      azure: glass(0x419cff, 0x3588ff, .84, .72), ice: glass(0xa1deff, 0x71c6ff, .90, .48),
      crystal: glass(0xc4ecff, 0x9bd6ff, .96, .42),
      deep: glass(0x3375e6, 0x174bcf, .65, .4), milk: material(0xc6ecff, .24),
      metal: material(0xa7c7e6, .22, .73), smoke: glass(0x122659, 0x2249a2, .30, .24),
      rubber: material(0x17233e, .39, .05, .3), paper: material(0xc7e0f8, .63, 0, 0),
      core: material(0x3477f1, .21),
    } };
  }

  function mesh(group, geometry, material, x = 0, y = 0, z = 0) {
    const part = new T.Mesh(geometry, material);
    part.position.set(x, y, z);
    group.add(part);
    return part;
  }

  function trace(path, points, radius) {
    points.forEach(([x, y], i) => {
      const around = ([a, b]) => {
        const d = Math.hypot(a - x, b - y);
        const t = Math.min(radius / d, .38);
        return [x + (a - x) * t, y + (b - y) * t];
      };
      const start = around(points[(i + points.length - 1) % points.length]);
      const end = around(points[(i + 1) % points.length]);
      if (i) path.lineTo(...start);
      else path.moveTo(...start);
      path.quadraticCurveTo(x, y, ...end);
    });
    path.closePath();
    return path;
  }

  function solid(shape, thickness, bevel) {
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: thickness - bevel * 2, bevelEnabled: true, bevelSize: bevel,
      bevelThickness: bevel, bevelSegments: 7, curveSegments: 10, steps: 1,
    });
    geometry.translate(0, 0, -(thickness - bevel * 2) / 2);
    const { position, normal } = geometry.attributes;
    const normals = new Map();
    const keys = [];
    for (let i = 0; i < position.count; i++) {
      const point = [position.getX(i), position.getY(i), position.getZ(i)];
      const key = point.map(value => Math.round(value * 100000)).join(',');
      const sum = normals.get(key) || new T.Vector3();
      sum.x += normal.getX(i);
      sum.y += normal.getY(i);
      sum.z += normal.getZ(i);
      normals.set(key, sum);
      keys.push(key);
    }
    for (const sum of normals.values()) sum.normalize();
    keys.forEach((key, i) => {
      const n = normals.get(key);
      normal.setXYZ(i, n.x, n.y, n.z);
    });
    return geometry;
  }

  function box(group, mat, x, y, z, w, h, d, radius, bevel) {
    w = w / 2 - bevel;
    h = h / 2 - bevel;
    const shape = trace(new T.Shape(), [[-w, -h], [w, -h], [w, h], [-w, h]], radius);
    return mesh(group, solid(shape, d, bevel), mat, x, y, z);
  }

  function sphere(group, material, x, y, z, sx, sy, sz) {
    const part = mesh(group, new T.SphereGeometry(1, 32, 24), material, x, y, z);
    part.scale.set(sx, sy, sz);
    return part;
  }

  function disk(group, material, x, y, z, radius, depth) {
    const part = mesh(group, new T.CylinderGeometry(radius, radius, depth, 36), material, x, y, z);
    part.rotation.x = Math.PI / 2;
    return part;
  }

  function tube(group, material, points, radius, closed = false) {
    const path = new T.CatmullRomCurve3(points.map(point => new T.Vector3(...point)), closed, 'centripetal');
    return mesh(group, new T.TubeGeometry(path, Math.max(20, points.length * 5), radius, 12, closed), material);
  }

  function letters(g, m) {
    const a = trace(new T.Shape(), [[-.89,-.91],[-.30,.91],[.30,.91],[.89,-.91],[.43,-.91],[.29,-.45],[-.29,-.45],[-.43,-.91]], .16);
    a.holes.push(trace(new T.Path(), [[-.32,-.15],[.32,-.15],[0,.69]], .065));
    mesh(g, solid(a, .57, .09), m.azure, -.51, 0, 0);
    box(g, m.azure, .98, 0, 0, .53, 2, .57, .12, .09);
  }

  function cube(g, m) {
    box(g, m.crystal, 0, 0, 0, 2.08, 2.08, 2.08, .25, .24);
    sphere(g, m.core, 0, 0, 0, .64, .64, .64);
  }

  function trayLoop([x, y, w, d, radius]) {
    const points = [];
    for (const [signX, signZ, start] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) {
      for (let i = 0; i <= 6; i++) {
        const a = (start + 90 * i / 6) * Math.PI / 180;
        points.push([x + signX * (w / 2 - radius) + radius * Math.cos(a), y, signZ * (d / 2 - radius) + radius * Math.sin(a)]);
      }
    }
    return points;
  }

  function tray(g, m) {
    const sections = [
      [-.24,-.44,1.58,.94,.24], [-.24,-.40,1.69,1.04,.26], [-.22,-.31,1.75,1.08,.27],
      [-.25,.42,2.14,1.36,.24], [-.26,.51,2.21,1.42,.255], [-.26,.55,2.18,1.39,.245],
      [-.26,.56,2.10,1.31,.22], [-.26,.52,2.04,1.25,.21], [-.25,.44,2.03,1.24,.21],
      [-.22,-.26,1.57,.91,.23], [-.22,-.33,1.46,.81,.2],
    ].map(trayLoop);
    const n = sections[0].length;
    const p = sections.flat();
    const triangles = [];
    for (let row = 0; row < sections.length - 1; row++) {
      for (let i = 0; i < n; i++) {
        const a = row * n + i, b = row * n + (i + 1) % n;
        triangles.push(a, a + n, b, b, a + n, b + n);
      }
    }
    for (let i = 1; i < n - 1; i++) {
      const floor = (sections.length - 1) * n;
      triangles.push(0, i, i + 1, floor, floor + i + 1, floor + i);
    }
    const shell = new T.BufferGeometry();
    shell.setAttribute('position', new T.Float32BufferAttribute(p.flat(), 3));
    shell.setIndex(triangles);
    shell.computeVertexNormals();
    mesh(g, shell, m.azure);
    tube(g, m.ice, sections[6], .035, true);
  }

  function cart(g, m) {
    tray(g, m);
    for (const x of [-.8, -.43, -.06, .31]) {
      for (const side of [-1, 1]) {
        const slot = box(g, m.deep, x, .055, side * .617, .103, .47, .039, .14, .017);
        slot.rotation.x = side === 1 ? .18 : Math.PI - .18;
      }
    }
    for (const side of [-1, 1]) {
      const z = side * .59;
      tube(g, m.ice, [[-1.21,-.62,z],[-.71,-.76,z],[.56,-.76,z],[.76,-.57,z],[1.18,.4,z],[1.31,.56,z],[1.46,.56,z]], .061);
      tube(g, m.ice, [[-.72,-.73,z],[.14,-.54,z],[.39,-.39,z]], .053);
      for (const x of [-1.05, .62]) {
        const outside = z + side * .12;
        const wheel = mesh(g, new T.TorusGeometry(.15, .067, 16, 36), m.rubber, x, -.78, outside);
        wheel.scale.z = 1.43;
        disk(g, m.smoke, x, -.78, outside, .143, .135);
        disk(g, m.metal, x, -.78, outside + .076 * side, .071, .045);
      }
    }
    tube(g, m.ice, [[1.45,.56,-.595],[1.53,.56,-.44],[1.53,.56,.44],[1.45,.56,.595]], .06);
    tube(g, m.ice, [[1.535,.56,-.405],[1.535,.56,0],[1.535,.56,.405]], .098);
    for (const z of [-.405, .405]) sphere(g, m.ice, 1.535, .56, z, .098, .098, .098);
    g.position.y = .13;
  }

  function mascot(g, m) {
    for (const side of [-1, 1]) {
      sphere(g, m.ice, side * .83, .68, -.22, .43, .48, .4);
      sphere(g, m.core, side * .83, .69, -.11, .255, .29, .21);
    }
    box(g, m.azure, 0, -.13, -.04, 2.25, 1.7, 1.54, .57, .27);
    box(g, m.ice, 0, -.13, .70, 1.79, .97, .30, .38, .12);
    box(g, m.smoke, 0, -.11, .84, 1.54, .76, .19, .34, .082);
    for (const x of [-.34, .34]) {
      box(g, m.milk, x, .005, .94, .145, .274, .074, .085, .029);
    }
    tube(g, m.milk, [[-.12,-.23,.938],[0,-.273,.95],[.12,-.23,.938]], .026);
    sphere(g, m.milk, .88, -.39, .742, .065, .065, .044);
  }

  function folio(g, m) {
    box(g, m.deep, 0, 0, -.36, 1.97, 2.39, .23, .27, .09);
    box(g, m.paper, .07, -.015, -.01, 1.78, 2.17, .63, .2, .075);
    for (const z of [-.2, -.02, .16]) box(g, m.metal, .95, -.02, z, .035, 1.68, .048, .06, .013);
    box(g, m.azure, 0, 0, .39, 1.97, 2.39, .36, .27, .126);
    box(g, m.deep, -.87, 0, 0, .28, 2.27, .79, .13, .095);
    box(g, m.ice, .12, .39, .559, 1.07, .61, .12, .19, .048);
    box(g, m.milk, .08, .397, .627, .64, .10, .045, .05, .016);
    box(g, m.ice, .83, -.39, .58, .40, .27, .14, .1, .045);
    box(g, m.milk, .85, -.39, .655, .14, .069, .049, .035, .018);
  }

  for (const [id, label, opening, second, view, build] of models) {
    const heading = document.querySelector(`#${id} .section-heading`);
    if (!heading) continue;
    const control = document.createElement('button');
    const canvas = document.createElement('canvas');
    const fallback = document.createElement('img');
    control.type = 'button';
    control.className = 'chapter-object';
    control.title = `转动${label}`;
    control.setAttribute('aria-label', control.title);
    control.setAttribute('aria-pressed', 'false');
    control.disabled = true;
    fallback.src = `media/chapter-icons/${id}.webp?v=blue-glass-3`;
    fallback.alt = '';
    fallback.width = canvas.width = width;
    fallback.height = canvas.height = height;
    canvas.setAttribute('aria-hidden', 'true');
    control.append(fallback, canvas);
    heading.append(control);
    if (!T) continue;
    if (stage === undefined) {
      try { stage = studio(); } catch { stage = null; }
    }
    if (!stage) continue;

    const { renderer, scene, camera, materials } = stage;
    const model = new T.Group();
    const body = new T.Group();
    model.add(body);
    build(body, materials);
    model.rotation.order = 'YXZ';
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    let [pitch, yaw] = opening;
    let pointerX = 0, pointerY = 0, alternate = false, frame = 0;
    let drag;
    let suppressClick = false;

    function paint() {
      frame = 0;
      const [basePitch, baseYaw] = alternate ? second : opening;
      const targetPitch = basePitch + pointerY;
      const targetYaw = baseYaw + pointerX;
      const close = Math.abs(targetPitch - pitch) + Math.abs(targetYaw - yaw) < .004;
      pitch = (close || reducedMotion.matches) ? targetPitch : pitch + (targetPitch - pitch) * .22;
      yaw = (close || reducedMotion.matches) ? targetYaw : yaw + (targetYaw - yaw) * .22;
      model.rotation.set(pitch, yaw, -.10);
      camera.left = -view / 2;
      camera.right = view / 2;
      camera.top = view * height / width / 2;
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
      scene.add(model);
      renderer.render(scene, camera);
      scene.remove(model);
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(renderer.domElement, 0, 0);
      if (!close && !reducedMotion.matches) queue();
    }

    function queue() {
      if (!frame) frame = requestAnimationFrame(paint);
    }

    function reset() {
      pointerX = pointerY = 0;
      queue();
    }

    control.addEventListener('pointerdown', event => {
      suppressClick = false;
      if (event.pointerType === 'mouse' || !event.isPrimary) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw: pointerX, active: false };
    });
    control.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse') {
        if (reducedMotion.matches) return;
        const box = control.getBoundingClientRect();
        pointerX = ((event.clientX - box.left) / box.width - .5) * .52;
        pointerY = ((event.clientY - box.top) / box.height - .5) * .33;
      } else {
        if (drag?.id !== event.pointerId) return;
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (!drag.active) {
          if (Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx)) drag = null;
          if (!drag || Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
          drag.active = true;
        }
        pointerX = Math.min(1.05, Math.max(-1.05, drag.yaw + dx / control.clientWidth * 1.45));
      }
      queue();
    });
    control.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse') reset();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      control.addEventListener(type, event => {
        if (drag?.id !== event.pointerId) return;
        if (type === 'lostpointercapture' && event.target !== control) return;
        suppressClick = drag.active;
        if (type !== 'pointerup' && drag.active) reset();
        drag = null;
      });
    }
    control.addEventListener('click', event => {
      if (event.detail && suppressClick) {
        suppressClick = false;
        return;
      }
      alternate = !alternate;
      control.setAttribute('aria-pressed', String(alternate));
      reset();
    });
    reducedMotion.addEventListener('change', reset);
    renderer.domElement.addEventListener('webglcontextlost', () => {
      cancelAnimationFrame(frame);
      control.disabled = true;
      control.classList.remove('is-live');
    }, { once: true });
    paint();
    control.classList.add('is-live');
    control.disabled = false;
  }
}
