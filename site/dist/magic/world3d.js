(function (root) {
  "use strict";

  const T = root.THREE;

  // Duel exchange timing (seconds) and tighter cinematic lane geometry on the dais.
  const FX = {
    CAST: 0.25, TRAVEL: 1.05, LOCK: 0.35, FADE: 0.2, RETURN: 1.3,
    SPEED: { stupefy: 1.2, expelliarmus: 1.65, terra: 0.9, patronum: 0.85 },
    FLOOR: 0.38, TIP_X: 2.45, END_X: 3.30, SHIELD_X: 2.28, SHIELD_FRONT: 1.90
  };
  const LANE_LEN = FX.TIP_X + FX.END_X;
  const SHIELD_F = (FX.TIP_X + FX.SHIELD_FRONT) / LANE_LEN;
  const smooth = k => {
    k = Math.max(0, Math.min(1, k));
    return k * k * (3 - 2 * k);
  };
  const rnd = (a, b) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  function makeGlowTexture(inner = "rgba(255,255,255,1)", mid = "rgba(255,220,140,0.45)") {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, mid);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  }

  function buildStudioEnv(renderer) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext("2d");
    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, "#0b1428");
    bg.addColorStop(0.42, "#1c2845");
    bg.addColorStop(0.55, "#4d3820");
    bg.addColorStop(1, "#090b10");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    // Warm candlelight softboxes
    for (let i = 0; i < 6; i++) {
      const x = 40 + i * 86;
      const g = ctx.createRadialGradient(x, 128, 2, x, 128, 42);
      g.addColorStop(0, "rgba(255,214,135,0.95)");
      g.addColorStop(1, "rgba(255,180,80,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - 45, 80, 90, 95);
    }
    // Cool moonlight lobe
    const moon = ctx.createRadialGradient(256, 52, 4, 256, 52, 70);
    moon.addColorStop(0, "rgba(180,220,255,0.95)");
    moon.addColorStop(1, "rgba(100,150,220,0)");
    ctx.fillStyle = moon;
    ctx.fillRect(180, 0, 152, 130);

    const tex = new T.CanvasTexture(c);
    tex.mapping = T.EquirectangularReflectionMapping;
    tex.colorSpace = T.SRGBColorSpace;
    const pmrem = new T.PMREMGenerator(renderer);
    const env = pmrem.fromEquirectangular(tex).texture;
    pmrem.dispose();
    tex.dispose();
    return env;
  }

  function makeMarbleTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#0e121b";
    ctx.fillRect(0, 0, 512, 512);
    // Subtle checkerboard slate tiles
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? "#121722" : "#0b0e15";
        ctx.fillRect(x * 64 + 1, y * 64 + 1, 62, 62);
      }
    }
    // Delicate gold veins
    ctx.strokeStyle = "rgba(205, 168, 92, 0.08)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      let vx = (i * 97) % 512;
      let vy = (i * 53) % 512;
      ctx.moveTo(vx, vy);
      for (let k = 0; k < 5; k++) {
        vx += Math.sin(i + k * 1.4) * 55;
        vy += Math.cos(i * 1.3 + k) * 45;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(4, 5);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function observatoryView() {
    const canvas = document.createElement("canvas");
    canvas.width = 2048;
    canvas.height = 1024;
    const paint = canvas.getContext("2d");
    const sky = paint.createLinearGradient(0, 90, 0, 825);
    for (const [stop, colour] of [[0, "#0b1026"], [.26, "#1b224f"], [.54, "#2d4486"], [.76, "#587cc0"], [.92, "#ba7e8a"], [1, "#573968"]]) {
      sky.addColorStop(stop, colour);
    }
    paint.fillStyle = sky;
    paint.fillRect(0, 0, 2048, 1024);

    // True uncorrelated 2D per-pixel blue-like noise dither (eliminates 8-bit banding WITH zero LCG lattice/Bayer grid!).
    const img = paint.getImageData(0, 0, 2048, 820);
    const data = img.data;
    for (let y = 0; y < 820; y++) {
      for (let x = 0; x < 2048; x++) {
        const i = (y * 2048 + x) * 4;
        const h1 = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const h2 = Math.sin(x * 39.346 + y * 11.135) * 24634.6345;
        const n = ((h1 - Math.floor(h1)) - (h2 - Math.floor(h2))) * 1.15;
        data[i] = Math.max(0, Math.min(255, data[i] + n));
        data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
        data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
      }
    }
    paint.putImageData(img, 0, 0);

    function disc(left, top, radius, colour) {
      paint.fillStyle = colour;
      paint.beginPath();
      paint.arc(left, top, radius, 0, Math.PI * 2);
      paint.fill();
    }
    function radiance(left, top, radius, colour) {
      const flare = paint.createRadialGradient(left, top, 0, left, top, radius);
      flare.addColorStop(0, colour);
      flare.addColorStop(1, "transparent");
      disc(left, top, radius, flare);
    }
    const mx = 1024, my = 472, mr = 64;
    paint.globalCompositeOperation = "lighter";
    // Subtle deep-space milky nebula veil.
    for (let index = 0; index < 220; index++) {
      const phase = rnd(index, 52);
      radiance(phase * 2100, 420 + Math.sin(phase * 10) * 115 + rnd(index, 71) * 130, 42 + rnd(index, 0) * 120, "rgba(42,92,148,.042)");
    }
    // Smooth continuous exponential lunar corona (zero stepped banding rings!).
    const corona = paint.createRadialGradient(mx, my, mr * 0.72, mx, my, 380);
    corona.addColorStop(0, "rgba(225,244,255,0.52)");
    corona.addColorStop(0.16, "rgba(165,216,255,0.34)");
    corona.addColorStop(0.38, "rgba(104,174,248,0.18)");
    corona.addColorStop(0.68, "rgba(64,132,224,0.07)");
    corona.addColorStop(1, "rgba(40,95,190,0)");
    disc(mx, my, 380, corona);

    // Crisp multi-magnitude starry sky.
    for (let index = 0; index < 1900; index++) {
      const left = rnd(index, 3) * 2048, top = rnd(index, 12) * 680;
      const size = rnd(index, 18) ** 4;
      const tint = index % 5 === 0 ? "#ffe7be" : "#c5edff";
      disc(left, top, 0.35 + size * 1.15, tint);
      if (size > 0.93) {
        radiance(left, top, 14, "rgba(170,210,255,.44)");
        paint.fillStyle = "#ffffff";
        paint.fillRect(left - 0.5, top - 6, 1, 12);
        paint.fillRect(left - 4, top - 0.5, 8, 1);
      }
    }

    // Textured cratered full moon (basaltic maria patches, highland glow, subtle limb shading — never a flat disc!).
    paint.globalCompositeOperation = "source-over";
    paint.save();
    paint.beginPath();
    paint.arc(mx, my, mr, 0, Math.PI * 2);
    paint.clip();
    const moonGrad = paint.createRadialGradient(mx - mr * 0.24, my - mr * 0.26, mr * 0.1, mx, my, mr * 1.05);
    moonGrad.addColorStop(0, "#ffffff");
    moonGrad.addColorStop(0.55, "#e6f3ff");
    moonGrad.addColorStop(0.86, "#b8d4ee");
    moonGrad.addColorStop(1, "#85a6cc");
    paint.fillStyle = moonGrad;
    paint.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    // Lunar maria (organic dark plains).
    const maria = [
      [-18, -14, 24, 18, 0.35], [14, -18, 20, 16, -0.4], [-6, 12, 28, 17, 0.15],
      [22, 10, 17, 22, 0.5], [-28, 16, 14, 11, -0.2], [4, -4, 15, 13, 0.25]
    ];
    for (const [ox, oy, rx, ry, rot] of maria) {
      paint.save();
      paint.translate(mx + ox, my + oy);
      paint.rotate(rot);
      const mg = paint.createRadialGradient(0, 0, 1, 0, 0, Math.max(rx, ry));
      mg.addColorStop(0, "rgba(96,122,162,.42)");
      mg.addColorStop(0.7, "rgba(118,144,182,.22)");
      mg.addColorStop(1, "rgba(118,144,182,0)");
      paint.fillStyle = mg;
      paint.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
      paint.beginPath();
      paint.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
      paint.fill();
      paint.restore();
    }
    // Fine craters & Tycho rays.
    for (let c = 0; c < 28; c++) {
      const ca = rnd(c, 41) * Math.PI * 2, cd = Math.sqrt(rnd(c, 47)) * mr * 0.84;
      const cx = mx + Math.cos(ca) * cd, cy = my + Math.sin(ca) * cd;
      const cr = 1.6 + rnd(c, 53) * 5.2;
      paint.fillStyle = "rgba(88,112,150,.22)";
      paint.beginPath(); paint.arc(cx, cy, cr, 0, Math.PI * 2); paint.fill();
      paint.strokeStyle = "rgba(255,255,255,.32)";
      paint.lineWidth = 0.8;
      paint.beginPath(); paint.arc(cx - 0.6, cy - 0.6, cr * 0.92, 0.4, 2.9); paint.stroke();
    }
    paint.restore();

    // Subtle backlit silver-blue high cloud wisps gliding across the lunar horizon.
    for (let i = 0; i < 16; i++) {
      const cx = 300 + i * 105 + rnd(i, 61) * 40;
      const cy = 470 + Math.sin(i * 1.4) * 78 + rnd(i, 67) * 35;
      const cw = 90 + rnd(i, 73) * 140, ch = 12 + rnd(i, 79) * 18;
      const distMoon = Math.hypot(cx - mx, cy - my);
      const nearMoon = Math.max(0, 1 - distMoon / 340);
      const cg = paint.createRadialGradient(cx, cy, 4, cx, cy, cw);
      cg.addColorStop(0, nearMoon > 0.25 ? "rgba(195,226,255,.22)" : "rgba(62,86,144,.16)");
      cg.addColorStop(1, "rgba(40,60,112,0)");
      paint.save();
      paint.translate(cx, cy);
      paint.scale(1, ch / cw);
      paint.fillStyle = cg;
      paint.beginPath(); paint.arc(0, 0, cw, 0, Math.PI * 2); paint.fill();
      paint.restore();
    }

    // Delicate celestial astrolabe ring etched faintly around the moon.
    paint.strokeStyle = "rgba(218,242,255,.26)";
    paint.lineWidth = 1.25;
    for (const radius of [78, 96]) {
      paint.beginPath(); paint.arc(mx, my, radius, 0, Math.PI * 2); paint.stroke();
    }
    for (let index = 0; index < 12; index++) {
      const angle = (index / 12) * Math.PI * 2;
      disc(mx + Math.cos(angle) * 87, my + Math.sin(angle) * 87, index % 3 === 0 ? 2.6 : 1.2, "#ffecc2");
    }

    // Layered Gothic academy mountain silhouette, steeples, rose windows, and warm lantern-lit lancets.
    for (let layer = 0; layer < 3; layer++) {
      const ink = ["#475794", "#313e6f", "#202b56"][layer];
      paint.fillStyle = ink;
      paint.beginPath();
      paint.moveTo(0, 1024);
      for (let left = 0; left <= 2080; left += 26) {
        paint.lineTo(left, 680 + layer * 72 + 28 * Math.sin(left / 110 + layer * 4) - rnd(left, layer) * 44);
      }
      paint.lineTo(2080, 1024);
      paint.fill();
      for (let index = 0; index < 60; index++) {
        const left = index * 35 + rnd(index, layer) * 21;
        const width = 9 + layer * 8 + rnd(index, 22) * 24;
        const height = 28 + rnd(index + layer * 6, 9) ** 3 * 175;
        const top = 795 + layer * 68 - height * 0.72;
        paint.fillStyle = ink;
        paint.fillRect(left - width / 2, top, width, 1024 - top);
        paint.fillRect(left - width * 0.62, top, width * 1.24, 6);
        paint.beginPath();
        paint.moveTo(left - width * 0.74, top);
        paint.lineTo(left, top - width * 2.25);
        paint.lineTo(left + width * 0.74, top);
        paint.fill();
        paint.fillRect(left - 0.8, top - width * 2.25 - 12, 1.6, 20);
        disc(left, top - width * 2.25 - 12, 1.8, "#ffe29c");
        // Glowing Gothic rose window on wide foreground towers.
        if (layer >= 1 && width > 24) {
          disc(left, top + 20, width * 0.22, "#ffcf7d");
          paint.strokeStyle = ink;
          paint.lineWidth = 1.4;
          paint.beginPath(); paint.arc(left, top + 20, width * 0.22, 0, Math.PI * 2); paint.stroke();
        }
        for (let row = 16; row < height; row += 14) {
          for (const offset of [-0.24, 0, 0.24]) {
            if (rnd(index + offset, row) > 0.50) continue;
            paint.fillStyle = layer ? "#ffd082" : "#a8d9f8";
            paint.fillRect(left + offset * width - 1, top + row, 2 + layer, 6.5);
          }
        }
      }
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return map;
  }

  function starDial() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 768;
    const paint = canvas.getContext("2d");
    paint.translate(384, 384);
    paint.strokeStyle = "#edc07b";
    paint.fillStyle = "#ffe6a6";
    for (const radius of [128, 201, 278, 324, 367, 377]) {
      paint.lineWidth = radius === 324 ? 6 : 2;
      paint.beginPath();
      paint.arc(0, 0, radius, 0, Math.PI * 2);
      paint.stroke();
    }
    for (let index = 0; index < 96; index++) {
      paint.rotate(Math.PI / 48);
      paint.fillRect(-1.5, 335, 3, index % 4 ? 10 : 26);
      if (index % 12) continue;
      paint.beginPath();
      paint.moveTo(0, 316);
      paint.lineTo(46, 103);
      paint.lineTo(0, 42);
      paint.lineTo(-46, 103);
      paint.closePath();
      paint.stroke();
      paint.fillRect(-5, 246, 10, 10);
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return map;
  }

  class MagicWorld3D {
    constructor(canvas) {
      this.canvas = canvas;
      this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });

      this.lens = new window.MotionFilm.Lens(this.renderer, "HALL");
      this.renderer.outputColorSpace = T.SRGBColorSpace;
      this.renderer.toneMapping = T.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.15;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = T.PCFSoftShadowMap;

      this.scene = new T.Scene();
      this.scene.background = new T.Color(0x05070d);
      this.scene.fog = new T.FogExp2(0x354b99, 0.016);
      this.scene.environment = buildStudioEnv(this.renderer);

      this.camera = new T.PerspectiveCamera(44, 16 / 9, 0.1, 160);
      this.camPos = new T.Vector3(0, 3.6, 11.5);
      this.camLook = new T.Vector3(0, 1.6, 0);
      this.targetCamPos = new T.Vector3(0, 3.6, 11.5);
      this.targetCamLook = new T.Vector3(0, 1.6, 0);
      this.cameraMode = "hall";

      this.time = 0;
      this.ambientBoost = 0;
      this.shake = 0;
      this.glowTex = makeGlowTexture();

      // Shared PBR materials
      this.matGold = new T.MeshStandardMaterial({ color: 0xd9b36c, metalness: 0.88, roughness: 0.24 });
      this.matSilver = new T.MeshStandardMaterial({ color: 0xd4e2f2, metalness: 0.9, roughness: 0.2 });
      this.matStone = new T.MeshStandardMaterial({ color: 0x1a2030, metalness: 0.1, roughness: 0.82 });
      this.matWood = new T.MeshStandardMaterial({ color: 0x4b2e1c, metalness: 0.08, roughness: 0.55 });

      this.setupLights();
      this.buildSkyAndHall();
      this.buildCandlesAndDust();
      this.buildCeremonyStage();
      this.buildPassportModel();
      this.buildPracticeStage();
      this.buildDuelStage();

      this.particles = [];
      this.buildSpellFx();
      this.resize();
    }

    setupLights() {
      this.hemi = new T.HemisphereLight(0xb2caff, 0x734365, 1.2);
      this.scene.add(this.hemi);
      const key = new T.DirectionalLight(0xffdeb9, 1.65);
      key.position.set(-3, 6, 5);
      this.scene.add(key);

      this.moonLight = new T.DirectionalLight(0x91cfff, 3.2);
      this.moonLight.position.set(6, 14, -10);
      this.moonLight.castShadow = true;
      Object.assign(this.moonLight.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 });
      this.moonLight.shadow.mapSize.set(1024, 1024);
      this.moonLight.shadow.bias = -0.0005;
      this.scene.add(this.moonLight);

      this.heroSpot = new T.SpotLight(0xffdca0, 4.2, 24, 0.52, 0.5, 1.2);
      this.heroSpot.position.set(0, 7.5, 4.5);
      this.heroSpot.castShadow = true;
      this.scene.add(this.heroSpot, this.heroSpot.target);

      this.spellLight = new T.PointLight(0xffdf9e, 0, 18, 1.5);
      this.spellLight.position.set(0, 2.5, 0);
      this.scene.add(this.spellLight);
    }

    buildSkyAndHall() {
      // Custom GLSL Gothic Starry Sky Dome
      const skyGeo = new T.SphereGeometry(75, 32, 20);
      this.skyMat = new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uBoost: { value: 0 } },
        vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec3 vPos; uniform float uTime; uniform float uBoost;
          float hash(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
          void main(){
            vec3 d = normalize(vPos);
            float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
            vec3 col = mix(vec3(0.03,0.04,0.08), vec3(0.07,0.12,0.24), smoothstep(0.3, 0.9, h));
            vec3 moonDir = normalize(vec3(0.15, 0.35, -0.92));
            float mDist = length(d - moonDir);
            col += vec3(0.28, 0.44, 0.72) * exp(-6.0 * mDist);
            col += vec3(0.95, 0.98, 1.0) * smoothstep(0.055, 0.045, mDist);
            float stars = pow(hash(floor(d * 180.0)), 22.0) * (0.6 + 0.4 * sin(uTime * 2.5 + d.x * 40.0));
            col += vec3(0.85, 0.92, 1.0) * stars * smoothstep(0.05, 0.4, d.y);
            col += vec3(0.32, 0.25, 0.12) * uBoost * 0.35;
            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
      this.scene.add(new T.Mesh(skyGeo, this.skyMat));

      // Checkered slate & gold-veined marble floor
      const floorGeo = new T.PlaneGeometry(36, 44);
      const floorMat = new T.MeshStandardMaterial({
        map: makeMarbleTexture(),
        metalness: 0.28,
        roughness: 0.24
      });
      const floor = new T.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      this.scene.add(floor);

      // Astrolabe brass floor rings
      this.astrolabeGroup = new T.Group();
      this.astrolabeGroup.position.set(0, 0.02, 0);
      const ringRadii = [4.6, 3.8, 2.7];
      ringRadii.forEach((r, idx) => {
        const ring = new T.Mesh(
          new T.RingGeometry(r - 0.05, r, 64),
          new T.MeshBasicMaterial({ color: idx === 1 ? 0x67d4ff : 0xd9b36c, transparent: true, opacity: idx === 1 ? 0.32 : 0.48, side: T.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        this.astrolabeGroup.add(ring);
      });
      // Zodiac ticks
      this.astroTicks = new T.Group();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const bar = new T.Mesh(new T.BoxGeometry(0.05, 0.01, i % 2 === 0 ? 0.45 : 0.22), this.matGold);
        bar.position.set(Math.sin(a) * 4.2, 0.01, Math.cos(a) * 4.2);
        bar.rotation.y = a;
        this.astroTicks.add(bar);
      }
      this.astrolabeGroup.add(this.astroTicks);
      this.scene.add(this.astrolabeGroup);

      // Gothic Colonnade Pillars & Arches
      const colPos = [-6.2, 6.2];
      const zRows = [-9, -3.5, 2, 7.5];
      for (const z of zRows) {
        for (const x of colPos) {
          const pillar = new T.Mesh(new T.CylinderGeometry(0.42, 0.5, 9.5, 10), this.matStone);
          pillar.position.set(x, 4.75, z);
          pillar.castShadow = true;
          pillar.receiveShadow = true;
          this.scene.add(pillar);

          const base = new T.Mesh(new T.BoxGeometry(1.3, 0.45, 1.3), this.matStone);
          base.position.set(x, 0.22, z);
          this.scene.add(base);

          const trim = new T.Mesh(new T.TorusGeometry(0.52, 0.04, 8, 16), this.matGold);
          trim.rotation.x = Math.PI / 2;
          trim.position.set(x, 6.8, z);
          this.scene.add(trim);
        }
        // Overhead pointed arch rib
        const arch = new T.Mesh(new T.TorusGeometry(6.2, 0.22, 8, 28, Math.PI), this.matStone);
        arch.position.set(0, 6.5, z);
        this.scene.add(arch);
      }

      const horizon = new T.Mesh(new T.PlaneGeometry(48, 24), new T.MeshBasicMaterial({
        map: observatoryView(), color: 0xb5b5e2, fog: false, toneMapped: false
      }));
      horizon.position.set(0, 6, -17);
      this.scene.add(horizon);
      window.addMeridianCourt?.(this.scene);
      this.dialMap = starDial();
      const trim = new T.MeshStandardMaterial({ color: 0xedb672, metalness: .55, roughness: .3 });
      for (const depth of [-7, -3.5]) {
        for (const side of [-1, 1]) {
          const pillar = new T.Mesh(new T.CylinderGeometry(.22, .31, 7, 12), this.matStone);
          pillar.position.set(side * (depth === -7 ? 6.2 : 6.7), 3.5, depth);
          this.scene.add(pillar);
          for (const level of [.22, .46, 5.2, 5.45]) {
            const band = new T.Mesh(new T.CylinderGeometry(.36, .37, .09, 16), trim);
            band.position.set(pillar.position.x, level, depth);
            this.scene.add(band);
          }
        }
        const arch = new T.Mesh(new T.TorusGeometry(6.2, .13, 8, 64, Math.PI), trim);
        arch.position.set(0, 4.9, depth);
        arch.scale.y = .45;
        this.scene.add(arch);
      }
      const rail = new T.Mesh(new T.BoxGeometry(28, .18, .4), this.matStone);
      rail.position.set(0, .8, -5.8);
      this.scene.add(rail);
      const edging = new T.Mesh(new T.BoxGeometry(28, .04, .41), trim);
      edging.position.set(0, .9, -5.8);
      this.scene.add(edging);
      const rails = new T.InstancedMesh(new T.CylinderGeometry(.06, .11, .8, 6), this.matStone, 47);
      for (let index = 0; index < 47; index++) {
        rails.setMatrixAt(index, new T.Matrix4().makeTranslation((index - 23) * .61, .38, -5.8));
      }
      this.scene.add(rails);
    }

    buildCandlesAndDust() {
      this.candles = [];
      const waxGeo = new T.CylinderGeometry(0.050, 0.058, 1.0, 10);
      const dripGeo = new T.TorusGeometry(0.052, 0.012, 6, 12);
      const waxMat = new T.MeshStandardMaterial({ color: 0xf4ead3, roughness: 0.65 });
      const outerFlameGeo = new T.SphereGeometry(0.042, 8, 8);
      outerFlameGeo.scale(0.85, 2.15, 0.85);
      const innerFlameGeo = new T.SphereGeometry(0.022, 7, 7);
      innerFlameGeo.scale(0.8, 1.8, 0.8);
      const outerFlameMat = new T.MeshBasicMaterial({ color: 0xffb84d });
      const innerFlameMat = new T.MeshBasicMaterial({ color: 0xfffbe0 });

      for (let i = 0; i < 34; i++) {
        const g = new T.Group();
        const hScale = 0.34 + rnd(i, 19) * 0.56;
        const rScale = 0.72 + rnd(i, 23) * 0.55;
        const wax = new T.Mesh(waxGeo, waxMat);
        wax.scale.set(rScale, hScale, rScale);
        const drip = new T.Mesh(dripGeo, waxMat);
        drip.rotation.x = Math.PI / 2;
        drip.position.y = hScale * 0.48;
        drip.scale.setScalar(rScale);
        const flamePivot = new T.Group();
        flamePivot.position.y = hScale * 0.5 + 0.07;
        const outerFlame = new T.Mesh(outerFlameGeo, outerFlameMat);
        const innerFlame = new T.Mesh(innerFlameGeo, innerFlameMat);
        innerFlame.position.y = -0.015;
        flamePivot.add(outerFlame, innerFlame);

        const haloSize = 0.48 + rnd(i, 29) * 0.42;
        const halo = new T.Sprite(new T.SpriteMaterial({
          map: this.glowTex,
          color: i % 3 === 0 ? 0xffd782 : 0xffb95c,
          transparent: true,
          opacity: 0.66,
          blending: T.AdditiveBlending,
          depthWrite: false
        }));
        halo.scale.set(haloSize, haloSize, 1);
        halo.position.y = hScale * 0.5 + 0.08;
        g.add(wax, drip, flamePivot, halo);

        let x = ((i % 9) - 4) * 1.48 + Math.sin(i * 2.7) * 0.55;
        const y = 3.55 + rnd(i, 31) * 3.15;
        const z = -9.6 + Math.floor(i / 9) * 2.55 + Math.cos(i * 1.9) * 0.95;
        // Keep the central moon silhouette cleanly framed (no candles photobombing the moon's face!).
        if (Math.abs(x) < 1.55 && y > 3.9 && y < 6.4) x += (x >= 0 ? 1.65 : -1.65);
        g.position.set(x, y, z);
        this.scene.add(g);
        this.candles.push({ group: g, halo, flame: flamePivot, baseY: y, haloSize, phase: i * 1.13, speed: 1.1 + rnd(i, 37) * 0.9, sway: 0 });
      }

      // 3D floating golden dust motes
      const count = 300;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 18;
        pos[i * 3 + 1] = 0.3 + Math.random() * 8.5;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 20;
      }
      const pGeo = new T.BufferGeometry();
      pGeo.setAttribute("position", new T.BufferAttribute(pos, 3));
      this.dustPoints = new T.Points(pGeo, new T.PointsMaterial({
        size: 0.14,
        map: this.glowTex,
        color: 0xf4d38a,
        transparent: true,
        opacity: 0.72,
        blending: T.AdditiveBlending,
        depthWrite: false
      }));
      this.scene.add(this.dustPoints);
    }

    buildWandMesh(wand) {
      return root.MagicWandModel.build(wand, this.glowTex);
    }

    // The book and pause sheet photograph the actual mesh, using the game's
    // renderer only when opened. No extra WebGL contexts or in-duel readbacks.
    wandPortrait(wand) {
      this.portraits ||= new Map();
      const key = [wand.design.id, wand.wood.id, wand.coreId].join("/");
      if (this.portraits.has(key)) return this.portraits.get(key);
      const width = 360, height = 144;
      const target = new T.WebGLRenderTarget(width, height, { samples: 2 });
      target.texture.colorSpace = T.SRGBColorSpace;
      const scene = new T.Scene();
      scene.background = new T.Color(0x101933);
      scene.environment = this.scene.environment;
      const camera = new T.OrthographicCamera(-1.46, 1.69, .73, -.53, .1, 10);
      camera.position.z = 4;
      const keyLight = new T.DirectionalLight(0xffe4bd, 2.2);
      keyLight.position.set(-2, 3, 4);
      const model = this.buildWandMesh(wand);
      model.rotation.set(.13, -.12, .22);
      scene.add(model, keyLight, new T.HemisphereLight(0xdbe7ff, 0xaf93d4, 1.7));
      const prev = this.renderer.getRenderTarget();
      const bytes = new Uint8Array(width * height * 4);
      try {
        this.renderer.setRenderTarget(target);
        this.renderer.render(scene, camera);
        this.renderer.readRenderTargetPixels(target, 0, 0, width, height, bytes);
      } finally {
        this.renderer.setRenderTarget(prev);
        this.removeWand(model);
        target.dispose();
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      const image = ctx.createImageData(width, height);
      const stride = width * 4;
      for (let row = 0; row < height; row++) {
        image.data.set(bytes.subarray(row * stride, (row + 1) * stride), (height - row - 1) * stride);
      }
      ctx.putImageData(image, 0, 0);
      const url = canvas.toDataURL("image/webp", .94);
      this.portraits.set(key, url);
      return url;
    }

    removeWand(wand) {
      if (!wand) return;
      if (this.bond?.points.parent === wand) this.clearBond();
      wand.parent?.remove(wand);
      const materials = new Set(), geometries = new Set();
      wand.traverse(o => {
        if (o.isMesh) geometries.add(o.geometry);
        if (o.material) materials.add(o.material);
      });
      geometries.forEach(g => g.dispose());
      materials.forEach(m => m.dispose());
    }

    equipWand(wizard, look) {
      const key = [look.form,look.wood,look.core].join("/");
      if (wizard.look === key) return;
      const next = this.buildWandMesh(root.MagicCatalog.readWand(look));
      next.position.copy(wizard.wand.position);
      next.rotation.copy(wizard.wand.rotation);
      next.scale.copy(wizard.wand.scale);
      this.removeWand(wizard.wand);
      wizard.armPivot.add(next);
      wizard.wand = next;
      wizard.look = key;
    }

    buildCeremonyStage() {
      this.ceremonyGroup = new T.Group();
      this.scene.add(this.ceremonyGroup);

      // Oak & Brass Counter
      const counter = new T.Mesh(new T.BoxGeometry(6.8, 1.0, 2.2), this.matWood);
      counter.position.set(0, 0.5, 0);
      counter.castShadow = true;
      counter.receiveShadow = true;
      const trim = new T.Mesh(new T.BoxGeometry(6.92, 0.08, 2.32), this.matGold);
      trim.position.set(0, 1.0, 0);
      this.ceremonyGroup.add(counter, trim);

      // 3 Velvet Wand Cases
      this.wandCases = [];
      const velvetColors = [0x6e1d26, 0x162945, 0x18382c];
      [-1.95, 0, 1.95].forEach((x, idx) => {
        const boxGroup = new T.Group();
        boxGroup.position.set(x, 1.12, 0);
        const base = new T.Mesh(new T.BoxGeometry(1.45, 0.16, 0.56), new T.MeshStandardMaterial({ color: velvetColors[idx], roughness: 0.7 }));
        const frame = new T.Mesh(new T.BoxGeometry(1.5, 0.12, 0.6), this.matGold);
        frame.position.y = -0.02;
        const lidPivot = new T.Group();
        lidPivot.position.set(0, 0.08, -0.27);
        const lid = new T.Mesh(new T.BoxGeometry(1.46, 0.1, 0.56), new T.MeshStandardMaterial({ color: 0x382014, roughness: 0.4 }));
        lid.position.set(0, 0.05, 0.27);
        const crest = new T.Mesh(new T.OctahedronGeometry(0.08, 0), this.matGold);
        crest.position.set(0, 0.12, 0.27);
        lidPivot.add(lid, crest);

        boxGroup.add(base, frame, lidPivot);
        this.ceremonyGroup.add(boxGroup);
        this.wandCases.push({ group: boxGroup, lidPivot, hovered: false, open: 0 });
      });

      this.revealedWand = null;
      this.caseFX = this.buildCaseEffects();
    }

    showRevealedWand(wand) {
      this.resetTrials();
      this.revealedWand = this.buildWandMesh(wand);
      this.revealedWand.rotation.z = .26;
      this.revealedWand.position.set(0, 2.05, 0.35);
      this.revealedWand.scale.setScalar(0.82);
      this.ceremonyGroup.add(this.revealedWand);
    }

    buildPassportModel() {
      // Held upright like a wand: long edge vertical, screen turned to the left,
      // the three keys on the edge that faces the player, thumb on the top key.
      // The bottom key is OK; holding it for 3 s leaves Gamepad mode, so the game never asks for it.
      this.passportGroup = new T.Group();
      this.passportGroup.position.set(0, 1.15, 0.4);
      this.passportGroup.visible = false;
      this.scene.add(this.passportGroup);

      const device = new T.Group();
      device.position.y = 0.8;
      device.rotation.y = -1.05;
      this.passportGroup.add(device);

      const bodyMat = new T.MeshStandardMaterial({ color: 0x1c2029, metalness: 0.5, roughness: 0.35 });
      const body = new T.Mesh(new T.BoxGeometry(0.95, 1.6, 0.2), bodyMat);
      const bezel = new T.Mesh(new T.BoxGeometry(0.84, 1.2, 0.21), new T.MeshStandardMaterial({ color: 0x090c12, metalness: 0.2, roughness: 0.2 }));
      bezel.position.set(0, 0.12, 0);

      this.lcdCanvas = document.createElement("canvas");
      this.lcdCanvas.width = 240;
      this.lcdCanvas.height = 320;
      this.lcdTex = new T.CanvasTexture(this.lcdCanvas);
      this.lcdTex.colorSpace = T.SRGBColorSpace;
      this.updatePassportLCD("HOLD UPRIGHT", "Thumb on top key");

      const screen = new T.Mesh(
        new T.PlaneGeometry(0.78, 1.04),
        new T.MeshBasicMaterial({ map: this.lcdTex })
      );
      screen.position.set(0, 0.12, 0.11);

      const keyMat = new T.MeshStandardMaterial({ color: 0xf08a24, emissive: 0x5a2600, emissiveIntensity: 0.4, roughness: 0.45 });
      this.okKeyMat = new T.MeshStandardMaterial({ color: 0xffa640, emissive: 0xff8a1a, emissiveIntensity: 0.6, roughness: 0.35 });
      [0.62, 0.38, 0.14].forEach((ky, idx) => {
        const key = new T.Mesh(new T.BoxGeometry(0.05, 0.17, 0.1), idx === 0 ? this.okKeyMat : keyMat);
        key.position.set(0.49, ky, 0);
        device.add(key);
      });
      this.okRing = new T.Sprite(new T.SpriteMaterial({ map: this.glowTex, color: 0xffb54a, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false }));
      this.okRing.scale.set(0.42, 0.42, 1);
      this.okRing.position.set(0.55, 0.62, 0);
      device.add(this.okRing);

      const beam = new T.Mesh(
        new T.ConeGeometry(0.16, 1.2, 16, 1, true),
        new T.MeshBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })
      );
      beam.position.set(0, 1.42, 0);
      beam.rotation.x = Math.PI;
      const tipOrb = new T.Sprite(new T.SpriteMaterial({ map: this.glowTex, color: 0xffe49e, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }));
      tipOrb.scale.set(0.55, 0.55, 1);
      tipOrb.position.set(0, 0.86, 0);

      device.add(body, bezel, screen, beam, tipOrb);
      this.wandTilt = { x: 0, y: 0 };
    }

    updatePassportLCD(title, sub, color = "#f2d28b") {
      if (!this.lcdCanvas) return;
      const ctx = this.lcdCanvas.getContext("2d");
      ctx.fillStyle = "#08101c";
      ctx.fillRect(0, 0, 240, 320);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, 220, 300);
      ctx.fillStyle = color;
      ctx.font = "bold 20px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("FOLO MAGIC", 120, 68);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 22px sans-serif";
      ctx.fillText(title, 120, 158);
      ctx.fillStyle = "#93c5fd";
      ctx.font = "15px sans-serif";
      ctx.fillText(sub, 120, 206);
      this.lcdTex.needsUpdate = true;
    }

    buildPracticeStage() {
      this.practiceGroup = new T.Group();
      this.practiceGroup.visible = false;
      this.scene.add(this.practiceGroup);

      // Pedestal on right-center
      const ped = new T.Mesh(new T.CylinderGeometry(1.15, 1.35, 1.1, 16), this.matStone);
      ped.position.set(2.2, 0.55, 0);
      ped.castShadow = true;
      ped.receiveShadow = true;
      const pedTop = new T.Mesh(new T.CylinderGeometry(1.25, 1.25, 0.08, 24), this.matGold);
      pedTop.position.set(2.2, 1.12, 0);
      this.practiceGroup.add(ped, pedTop);

      this.propHolder = new T.Group();
      this.propHolder.position.set(2.2, 1.18, 0);
      this.practiceGroup.add(this.propHolder);

      this.activePropId = null;
      this.propAnimT = 0;
      this.propTriggered = false;
    }

    setPracticeProp(spellId) {
      this.activePropId = spellId;
      this.propTriggered = false;
      this.propAnimT = 0;
      this.practiceShot = null;
      if (this.fxSets) this.hideFxSet(this.fxSets[2]);
      while (this.propHolder.children.length) {
        this.propHolder.remove(this.propHolder.children[0]);
      }

      const g = this.propHolder;
      switch (spellId) {
        case "terra": {
          const stones = new T.Group();
          for (let i = 0; i < 6; i++) {
            const stone = new T.Mesh(new T.DodecahedronGeometry(0.26), this.matStone);
            const a = i * Math.PI / 3;
            stone.position.set(0.65 * Math.cos(a), 0.13, 0.65 * Math.sin(a));
            stone.scale.set(0.85, 1.45, 0.85);
            stones.add(stone);
          }
          g.add(stones);
          g.userData = { stones };
          break;
        }
        case "protego": {
          const bludger = new T.Mesh(new T.SphereGeometry(0.26, 18, 16), new T.MeshStandardMaterial({ color: 0x3b1f1a, metalness: 0.8, roughness: 0.3 }));
          bludger.position.set(-2.4, 0.9, 0.2);
          const shield = new T.Mesh(
            new T.IcosahedronGeometry(1.15, 1),
            new T.MeshBasicMaterial({ color: 0x7fe3a8, wireframe: true, transparent: true, opacity: 0.25 })
          );
          shield.position.y = 0.9;
          g.add(bludger, shield);
          g.userData = { bludger, shield };
          break;
        }
        case "stupefy": {
          const crystal = new T.Group();
          const cMat = new T.MeshStandardMaterial({ color: 0xff4d6d, emissive: 0x7a091c, emissiveIntensity: 0.8, roughness: 0.15, metalness: 0.3 });
          const mainC = new T.Mesh(new T.OctahedronGeometry(0.52, 0), cMat);
          mainC.scale.set(0.75, 1.5, 0.75);
          mainC.position.y = 0.95;
          crystal.add(mainC);
          const shards = new T.Group();
          for (let i = 0; i < 10; i++) {
            const s = new T.Mesh(new T.TetrahedronGeometry(0.16), cMat);
            s.userData.vel = new T.Vector3((Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4);
            s.position.set(0, 0.95, 0);
            shards.add(s);
          }
          shards.visible = false;
          g.add(crystal, shards);
          g.userData = { crystal, shards };
          break;
        }
        case "expelliarmus": {
          const dummy = this.buildWizardModel(0x7c5634, true);
          dummy.group.position.set(0, 0, 0);
          g.add(dummy.group);
          g.userData = { dummy };
          break;
        }
        case "patronum": {
          const dementor = new T.Mesh(
            new T.ConeGeometry(0.65, 1.9, 14),
            new T.MeshStandardMaterial({ color: 0x090b10, roughness: 0.9 })
          );
          dementor.position.y = 1.0;
          const stag = new T.Group();
          const pMat = new T.MeshBasicMaterial({ color: 0xbef0ff, transparent: true, opacity: 0.9 });
          const torso = new T.Mesh(new T.BoxGeometry(0.45, 0.4, 0.95), pMat);
          torso.position.y = 0.85;
          const neck = new T.Mesh(new T.CylinderGeometry(0.12, 0.16, 0.55, 8), pMat);
          neck.position.set(0, 1.25, 0.35);
          neck.rotation.x = 0.4;
          const head = new T.Mesh(new T.ConeGeometry(0.14, 0.38, 6), pMat);
          head.position.set(0, 1.5, 0.52);
          head.rotation.x = Math.PI / 2;
          const antlerL = new T.Mesh(new T.CylinderGeometry(0.02, 0.03, 0.65, 6), pMat);
          antlerL.position.set(-0.22, 1.78, 0.42);
          antlerL.rotation.z = 0.48;
          const antlerR = antlerL.clone();
          antlerR.position.x = 0.22;
          antlerR.rotation.z = -0.48;
          stag.add(torso, neck, head, antlerL, antlerR);
          stag.visible = false;
          g.add(dementor, stag);
          g.userData = { dementor, stag };
          break;
        }
      }
    }

    triggerPractice3D(spellId) {
      this.setPracticeProp(spellId);
      if (spellId === "protego") {
        this.practiceImpact(spellId);
        return;
      }
      // The same spell effect as in a duel flies from the caster's side to the prop, then the prop reacts.
      const floor = spellId === "terra";
      this.practiceShot = {
        spell: spellId, t: 0, landed: false,
        dur: floor ? 0.62 : spellId === "expelliarmus" ? 0.36 : 0.5,
        lane: { from: new T.Vector3(-2.4, floor ? 0.03 : 1.75, 0.9), to: new T.Vector3(2.2, floor ? 0.03 : 1.95, 0) }
      };
    }

    stepPracticeShot(dt) {
      const shot = this.practiceShot;
      if (!shot) return;
      const set = this.fxSets[2];
      this.hideFxSet(set);
      shot.t += dt;
      const f = Math.min(1, shot.t / shot.dur);
      const linger = shot.spell === "terra" || shot.spell === "expelliarmus" ? 0.28 : 0;
      if (f < 1 || shot.t < shot.dur + linger) {
        this.drawSpell(set, shot.spell, shot.lane, 0, f, f < 1 ? 1 : 1 - (shot.t - shot.dur) / linger);
      }
      if (f >= 1 && !shot.landed) {
        shot.landed = true;
        this.practiceImpact(shot.spell);
      }
      if (shot.t > shot.dur + linger) {
        this.practiceShot = null;
        this.hideFxSet(set);
      }
    }

    practiceImpact(spellId) {
      this.propTriggered = true;
      this.propAnimT = 0;
      const sp = root.MagicCatalog.byId(spellId);
      this.spellLight.color.set(sp?.color || "#ffe89e");
      this.spellLight.intensity = 9;
      this.spellLight.position.set(2.2, 2.4, 0.8);
      if (spellId === "patronum") this.ambientBoost = 0.8;
      this.shake = spellId === "expelliarmus" || spellId === "patronum" ? 0.16 : 0.07;
      this.spawn3DBurst(new T.Vector3(2.2, 2.1, 0.2), sp?.color || "#ffe89e", 45);
      this.candles.forEach(c => { c.sway = (Math.random() - 0.5) * 0.28; });
    }

    buildWizardModel(accentHex = 0xe86a4a) {
      const g = new T.Group();
      const isP1 = accentHex === 0xe86a4a;
      const robeMat = new T.MeshStandardMaterial({ color: isP1 ? 0x262f5c : 0x1e2c4b, roughness: 0.72, metalness: 0.08 });
      const velvet = new T.MeshStandardMaterial({ color: isP1 ? 0x151936 : 0x111a2e, roughness: 0.62 });
      const accentMat = new T.MeshStandardMaterial({ color: accentHex, roughness: 0.46, metalness: 0.14 });
      const faceMat = new T.MeshStandardMaterial({ color: 0x161124, roughness: 0.88 });
      const trimMat = isP1 ? this.matGold : this.matSilver;
      const eyeMat = new T.MeshBasicMaterial({ color: isP1 ? 0xffe494 : 0x9cf7e0 });
      const piece = (parent, shape, material, horizontal, height, depth) => {
        const mesh = new T.Mesh(shape, material);
        mesh.position.set(horizontal, height, depth);
        mesh.castShadow = true;
        parent.add(mesh);
        return mesh;
      };
      const orb = new T.SphereGeometry(1, 20, 14);
      const oval = (parent, material, pos, sc) => {
        const mesh = piece(parent, orb, material, pos[0], pos[1], pos[2]);
        mesh.scale.set(sc[0], sc[1], sc[2]);
        return mesh;
      };

      // Tailored layered wizard robe with embroidered front stole panels & sculpted shoulder mantle.
      const robe = piece(g, new T.CylinderGeometry(0.26, 0.50, 1.22, 18), robeMat, 0, 0.80, 0);
      robe.scale.z = 0.86;
      // Front academic stole strips & central filigree placket.
      for (const s of [-1, 1]) {
        const stole = piece(g, new T.BoxGeometry(0.085, 1.06, 0.045), accentMat, s * 0.135, 0.78, 0.31);
        stole.rotation.x = -0.14;
        const border = piece(g, new T.BoxGeometry(0.018, 1.06, 0.05), trimMat, s * 0.175, 0.78, 0.31);
        border.rotation.x = -0.14;
      }
      // Sculpted layered cape with pleated hem & gold embroidery shader.
      const cloak = new T.CylinderGeometry(0.305, 0.62, 1.22, 56, 9, true, Math.PI * 0.30, Math.PI * 1.40);
      const fabric = cloak.attributes.position;
      for (let i = 0; i < fabric.count; i++) {
        const x = fabric.getX(i), z = fabric.getZ(i), depth = 0.61 - fabric.getY(i);
        const ripple = Math.cos(12 * Math.atan2(x, z));
        const fold = 1 + depth * (0.058 * ripple + 0.046);
        fabric.setXYZ(i, x * fold, fabric.getY(i) - depth * 0.022 * ripple, z * fold - depth * depth * 0.082);
      }
      cloak.computeVertexNormals();
      const cloth = accentMat.clone();
      cloth.side = T.DoubleSide;
      cloth.onBeforeCompile = sh => {
        sh.vertexShader = 'varying vec2 folds;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfolds=uv;');
        sh.fragmentShader = 'varying vec2 folds;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          vec2 dist=min(folds,1.-folds);
          float edge=min(dist.x*1.7,dist.y);
          float seam=1.-smoothstep(.008,.015,abs(edge-.036));
          diffuseColor.rgb*=.48+.52*folds.y;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.72,.28),max(seam,1.-smoothstep(.005,.013,edge)));
        `);
      };
      const cape = piece(g, cloak, cloth, 0, 0.82, -0.06);
      cape.rotation.x = 0.19;

      // Tailored shoulder mantle capelet & metallic clasps.
      const mantle = piece(g, new T.CylinderGeometry(0.28, 0.44, 0.28, 22, 1, true), velvet, 0, 1.28, 0);
      mantle.scale.z = 0.88;
      const mantleTrim = piece(g, new T.TorusGeometry(0.42, 0.022, 8, 28), trimMat, 0, 1.15, 0);
      mantleTrim.rotation.x = Math.PI / 2;
      mantleTrim.scale.y = 0.88;

      const sash = piece(g, new T.CylinderGeometry(0.38, 0.40, 0.12, 24), accentMat, 0, 0.79, 0);
      const buckle = piece(g, new T.OctahedronGeometry(0.082), trimMat, 0, 0.79, 0.38);
      buckle.scale.set(1.2, 0.9, 0.45);
      const hem = piece(g, new T.CylinderGeometry(0.495, 0.505, 0.042, 24), trimMat, 0, 0.22, 0);
      hem.scale.z = 0.87;

      // Expressive head with glowing sculpted eyes, angled brows, and distinct P1 vs P2 arcane hats!
      const head = new T.Group();
      g.add(head);
      head.position.y = 1.72;
      head.rotation.y = isP1 ? -0.34 : 0.34;
      oval(head, faceMat, [0, 0, 0], [0.32, 0.345, 0.33]);
      const eyes = [];
      for (const side of [-1, 1]) {
        const eye = oval(head, eyeMat, [side * 0.122, 0.01, 0.302], [0.036, 0.072, 0.026]);
        eyes.push(eye);
        // Subtle expressive brow ridge over each glowing eye.
        const brow = piece(head, new T.BoxGeometry(0.095, 0.022, 0.03), velvet, side * 0.122, 0.095, 0.305);
        brow.rotation.z = side * (isP1 ? -0.22 : -0.14);
        oval(g, velvet, [side * 0.195, 0.13, 0.08], [0.175, 0.145, 0.25]);
        oval(g, robeMat, [side * 0.32, 1.29, 0], [0.165, 0.19, 0.18]);
        piece(g, new T.OctahedronGeometry(0.048), trimMat, side * 0.34, 1.36, 0.12); // shoulder clasp
      }
      const collar = piece(g, new T.TorusGeometry(0.305, 0.088, 10, 28), accentMat, 0, 1.43, 0.015);
      collar.rotation.x = Math.PI / 2 + 0.1;
      piece(g, new T.OctahedronGeometry(0.095), trimMat, 0, 1.35, 0.40);

      // Distinct hats: P1 wears curved scholar's brim with crescent clasp + glowing tassel; P2 wears tall asymmetric arcane hat with twin silver bands!
      const hatGroup = new T.Group();
      head.add(hatGroup);
      hatGroup.position.y = 0.185;
      hatGroup.rotation.x = isP1 ? -0.12 : -0.07;
      hatGroup.rotation.z = isP1 ? 0.04 : -0.07;
      const brimGeo = new T.CylinderGeometry(isP1 ? 0.62 : 0.56, isP1 ? 0.65 : 0.60, 0.055, 32);
      piece(hatGroup, brimGeo, velvet, 0, 0, 0);
      piece(hatGroup, new T.CylinderGeometry(isP1 ? 0.654 : 0.604, isP1 ? 0.65 : 0.60, 0.018, 32), trimMat, 0, -0.022, 0);
      const profile = isP1
        ? [[0.40, 0], [0.33, 0.23], [0.19, 0.45], [0.085, 0.74], [0, 0.88]]
        : [[0.38, 0], [0.31, 0.28], [0.17, 0.56], [0.07, 0.88], [0, 1.04]];
      const crown = new T.LatheGeometry(profile.map(pt => new T.Vector2(pt[0], pt[1])), 24);
      const vertices = crown.attributes.position;
      for (let index = 0; index < vertices.count; index++) {
        const height = vertices.getY(index);
        vertices.setZ(index, vertices.getZ(index) - (isP1 ? 0.82 : 0.42) * height ** 3);
        vertices.setX(index, vertices.getX(index) + (isP1 ? 0 : 0.24 * height ** 2.6));
        vertices.setY(index, height - (isP1 ? 0.65 : 0.35) * height ** 7);
      }
      crown.computeVertexNormals();
      piece(hatGroup, crown, robeMat, 0, 0, 0);
      piece(hatGroup, new T.CylinderGeometry(0.355, 0.398, 0.115, 24), accentMat, 0, 0.10, 0);
      if (!isP1) piece(hatGroup, new T.CylinderGeometry(0.32, 0.34, 0.032, 24), trimMat, 0, 0.20, 0);
      piece(hatGroup, new T.OctahedronGeometry(0.095), trimMat, 0, 0.125, 0.38);
      oval(hatGroup, eyeMat, isP1 ? [0, 0.64, -0.49] : [0.22, 0.84, -0.34], [0.064, 0.064, 0.064]);

      // Articulated wand arm + articulated balancing off-arm!
      const armPivot = new T.Group();
      armPivot.position.set(0.32, 1.38, 0.12);
      const sleeve = piece(armPivot, new T.CylinderGeometry(0.122, 0.185, 0.54, 12), robeMat, 0.10, -0.208, 0.14);
      sleeve.rotation.set(-0.64, 0, 0.39);
      const cuff = piece(armPivot, new T.CylinderGeometry(0.184, 0.192, 0.074, 12), trimMat, 0.184, -0.38, 0.274);
      cuff.rotation.copy(sleeve.rotation);
      oval(armPivot, velvet, [0.21, -0.415, 0.31], [0.128, 0.130, 0.142]);

      const offArm = new T.Group();
      offArm.position.set(-0.31, 1.34, 0.06);
      const offSleeve = piece(offArm, new T.CylinderGeometry(0.115, 0.17, 0.48, 12), robeMat, -0.06, -0.20, 0.08);
      offSleeve.rotation.set(-0.28, 0, -0.22);
      const offCuff = piece(offArm, new T.CylinderGeometry(0.168, 0.176, 0.064, 12), trimMat, -0.10, -0.38, 0.14);
      offCuff.rotation.copy(offSleeve.rotation);
      oval(offArm, velvet, [-0.11, -0.42, 0.16], [0.115, 0.120, 0.125]);
      g.add(offArm);

      const wand = this.buildWandMesh(root.MagicCatalog.readWand({ form: 'reed', wood: 'walnut', core: 'stupefy' }));
      wand.scale.setScalar(0.54);
      // Seat wand handle cleanly in the fist (+0.18 forward so pommel never pierces arm or cape!).
      wand.position.set(0.22, -0.42, 0.50);
      wand.rotation.y = -Math.PI / 2;
      const charge = new T.Sprite(new T.SpriteMaterial({ map: this.glowTex, color: 0xffe49e, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
      charge.scale.set(0.54, 0.54, 1);
      charge.position.set(0.22, -0.42, 1.10);
      armPivot.add(sleeve, wand, charge);

      const shield = new T.Mesh(
        new T.IcosahedronGeometry(1.18, 1),
        new T.MeshBasicMaterial({ color: 0x69d2ff, wireframe: true, transparent: true, opacity: 0.55 })
      );
      shield.position.y = 1.1;
      shield.visible = false;

      const duck = new T.Mesh(new T.SphereGeometry(0.25, 12, 10), new T.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.4 }));
      duck.position.set(0.35, 1.35, 0.45);
      duck.visible = false;

      g.add(armPivot, shield, duck);
      return { group: g, head, hatGroup, offArm, eyes, armPivot, wand, shield, duck, robe, cape, sash, charge, chargeOn: false, pose: { lift: 0, lean: 0, shake: 0 }, castAnim: 0, hitAnim: 0, isP1 };
    }

    buildDuelStage() {
      this.duelGroup = new T.Group();
      this.duelGroup.visible = false;
      this.scene.add(this.duelGroup);

      // Raised gilded obsidian-marble dueling dais.
      const dais = new T.Mesh(new T.BoxGeometry(11.8, 0.34, 3.6), this.matStone);
      dais.position.set(0, 0.17, 0);
      dais.receiveShadow = true;
      const daisTrim = new T.Mesh(
        new T.BoxGeometry(11.9, 0.08, 3.7),
        new T.MeshStandardMaterial({ color: 0x172047, roughness: 0.22, metalness: 0.42 })
      );
      daisTrim.position.set(0, 0.34, 0);
      daisTrim.receiveShadow = true;
      this.duelGroup.add(dais, daisTrim);
      for (const depth of [-1.81, -1.72, 1.72, 1.81]) {
        const border = new T.Mesh(new T.BoxGeometry(11.9, 0.044, 0.036), this.matGold);
        border.position.set(0, 0.382, depth);
        this.duelGroup.add(border);
      }
      for (const offset of [-3.45, 0, 3.45]) {
        const size = offset ? 2.35 : 3.15;
        const dial = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({
          map: this.dialMap, transparent: true, opacity: offset ? 0.68 : 0.86, depthWrite: false, blending: T.AdditiveBlending
        }));
        dial.rotation.x = -Math.PI / 2;
        dial.position.set(offset, 0.386, 0);
        this.duelGroup.add(dial);
      }

      // Flanking warm golden Gothic corner braziers illuminating the dais and casting warm edge light!
      this.braziers = [];
      const brazierFlameMat = new T.MeshBasicMaterial({ color: 0xffd57c });
      for (const sx of [-4.85, 4.85]) {
        for (const sz of [-1.42, 1.42]) {
          const bGroup = new T.Group();
          bGroup.position.set(sx, 0.38, sz);
          const col = new T.Mesh(new T.CylinderGeometry(0.14, 0.20, 0.82, 8), this.matStone);
          col.position.y = 0.41;
          const bowl = new T.Mesh(new T.CylinderGeometry(0.26, 0.14, 0.20, 8), this.matGold);
          bowl.position.y = 0.88;
          const ember = new T.Mesh(new T.ConeGeometry(0.14, 0.34, 7), brazierFlameMat);
          ember.position.y = 1.08;
          const glow = new T.Sprite(new T.SpriteMaterial({
            map: this.glowTex, color: 0xffb854, transparent: true, opacity: 0.72, blending: T.AdditiveBlending, depthWrite: false
          }));
          glow.scale.set(1.15, 1.15, 1);
          glow.position.y = 1.12;
          bGroup.add(col, bowl, ember, glow);
          this.duelGroup.add(bGroup);
          this.braziers.push({ ember, glow, phase: sx + sz * 2 });
        }
      }

      this.wiz1 = this.buildWizardModel(0xe86a4a);
      this.wiz1.group.position.set(-3.45, 0.36, 0);
      this.wiz1.group.rotation.order = "YXZ";
      this.wiz1.group.rotation.y = Math.PI / 2;

      this.wiz2 = this.buildWizardModel(0x57d99a);
      this.wiz2.group.position.set(3.45, 0.36, 0);
      this.wiz2.group.rotation.order = "YXZ";
      this.wiz2.group.rotation.y = -Math.PI / 2;

      this.duelGroup.add(this.wiz1.group, this.wiz2.group);
    }

    spawn3DBurst(origin, colorHex, count = 30, opts = {}) {
      const speed = opts.speed ?? 1;
      const size = opts.size ?? 0.25;
      const mat = new T.SpriteMaterial({ map: this.glowTex, color: colorHex, transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false });
      for (let i = 0; i < count; i++) {
        const sp = new T.Sprite(mat);
        const s = 0.16 + Math.random() * size;
        sp.scale.set(s, s, 1);
        sp.position.copy(origin);
        this.scene.add(sp);
        const life = (opts.life ?? 1.05) * (0.5 + Math.random() * 0.5);
        this.particles.push({
          sprite: sp,
          vel: new T.Vector3((Math.random() - 0.5) * 5.2, 0.5 + Math.random() * 4.2, (Math.random() - 0.5) * 5.2).multiplyScalar(speed),
          gravity: opts.gravity ?? 4.2,
          life,
          maxLife: opts.life ?? 1.05
        });
      }
    }

    setCameraMode(mode, instant = false) {
      this.cameraMode = mode;
      this.ceremonyGroup.visible = mode === "hall" || mode === "draw" || mode === "wand_reveal";
      this.passportGroup.visible = mode === "calibrate";
      this.practiceGroup.visible = mode === "practice";
      this.duelGroup.visible = mode === "duel";

      if (mode === "hall") {
        this.targetCamPos.set(0, 3.6, 10.6);
        this.targetCamLook.set(0, 2.0, -2.0);
      } else if (mode === "draw") {
        this.targetCamPos.set(0, 3.3, 5.2);
        this.targetCamLook.set(0, 1.35, 0);
      } else if (mode === "wand_reveal") {
        this.targetCamPos.set(0, 2.5, 4.1);
        this.targetCamLook.set(0, 1.95, 0.2);
      } else if (mode === "calibrate") {
        this.targetCamPos.set(-1.3, 2.2, 4.3);
        this.targetCamLook.set(-0.35, 1.85, 0.4);
      } else if (mode === "practice") {
        this.targetCamPos.set(0.3, 2.85, 7.2);
        this.targetCamLook.set(1.35, 1.75, 0);
      } else if (mode === "duel") {
        // Balanced heroic duel framing: both wizards + capes + braziers stay 100% inside desktop & mobile frames while ~25% larger!
        this.targetCamPos.set(0, 2.30, 8.75);
        this.targetCamLook.set(0, 1.58, -0.25);
      }
      if (instant) {
        this.camPos.copy(this.targetCamPos);
        this.camLook.copy(this.targetCamLook);
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLook);
      }
    }

    // xDeg: tip to the right (+); yDeg: tip toward the screen / down (+).
    syncWandTilt(xDeg, yDeg) {
      const clamp = v => Math.max(-50, Math.min(50, v || 0));
      this.wandTilt.x = clamp(xDeg);
      this.wandTilt.y = clamp(yDeg);
    }

    resetTrials() {
      this.clearBond();
      this.houseGlow = null;
      this.removeWand(this.trialWand?.mesh);
      this.trialWand = null;
      this.removeWand(this.revealedWand);
      this.revealedWand = null;
      this.caseFX.group.visible = false;
      this.wandCases.forEach(c => { c.open = 0; c.hovered = false; c.group.position.y = 1.12; });
    }

    presentTrialWand(idx, wand) {
      this.removeWand(this.trialWand?.mesh);
      this.wandCases.forEach((c, i) => { c.open = i === idx ? 1 : 0; c.hovered = false; });
      const box = this.wandCases[idx].group.position;
      box.y = 1.12;
      const mesh = this.buildWandMesh(wand);
      mesh.scale.setScalar(0.62);
      mesh.position.set(box.x, box.y + 0.12, box.z);
      this.ceremonyGroup.add(mesh);
      this.trialWand = { mesh, idx, mode: "rise", t: 0, home: mesh.position.clone() };
    }

    trialTipWorld() {
      const tip = new T.Vector3(1.15, 0, 0);
      return this.trialWand ? this.trialWand.mesh.localToWorld(tip) : new T.Vector3(0, 1.8, 0);
    }

    // Reuse one set of stage effects across replays. Sparks are a single
    // coloured line buffer, smoke is a short, buoyant trail of soft billboards.
    buildCaseEffects() {
      const group = new T.Group();
      const pulse = new T.Sprite(new T.SpriteMaterial({ map: this.glowTex, transparent: true,
        blending: T.AdditiveBlending, depthWrite: false }));
      const paths = new Float32Array(72 * 6);
      const colors = new Float32Array(paths.length);
      const sparks = new T.BufferGeometry();
      for (let i = 0; i < 72; i++) {
        new T.Color(0xb52305).toArray(colors, 6*i);
        new T.Color(i % 3 ? 0xffae30 : 0xfff4ba).multiplyScalar(3).toArray(colors, 6*i+3);
      }
      sparks.setAttribute("position", new T.BufferAttribute(paths, 3));
      sparks.setAttribute("color", new T.BufferAttribute(colors, 3));
      const fire = new T.LineSegments(sparks, new T.LineBasicMaterial({ vertexColors: true,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      fire.frustumCulled = false;
      const smokeMap = makeGlowTexture("rgba(230,242,255,.96)", "rgba(171,196,220,.62)");
      const smoke = Array.from({length: 15}, () => new T.Sprite(new T.SpriteMaterial({
        map: smokeMap, color: 0xc8dcf4, transparent: true, depthWrite: false })));
      const dial = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({
        map: this.dialMap, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      const beams = new T.Group();
      const shaft = new T.SpriteMaterial({ map: this.glowTex, transparent: true, depthWrite: false,
        blending: T.AdditiveBlending, color: 0xffde94 });
      for (let i = 0; i < 9; i++) {
        const ray = new T.Sprite(shaft.clone());
        ray.material.rotation = (i - 4) * .108;
        beams.add(ray);
      }
      group.add(pulse, fire, ...smoke, dial, beams);
      this.ceremonyGroup.add(group);
      group.visible = false;
      return { group, pulse, fire, paths, smoke, beams, dial };
    }

    lightCase(mode, origin) {
      const fx = this.caseFX;
      fx.mode = mode;
      fx.time = 0;
      fx.group.visible = true;
      fx.group.position.copy(origin);
      fx.pulse.visible = mode !== "smoke";
      fx.fire.visible = mode === "sparks";
      fx.smoke.forEach(puff => { puff.visible = mode === "smoke"; });
      fx.beams.visible = fx.dial.visible = mode === "bond";
      fx.pulse.material.color.setHex(mode === "sparks" ? 0xff7124 : 0xffdd91);
    }

    waitForLastCase() {
      this.resetTrials();
      const box = this.wandCases[2].group.position;
      this.lightCase("waiting", new T.Vector3(box.x, box.y + .23, box.z + .15));
    }

    trialMisfire() {
      if (!this.trialWand) return;
      const tip = this.trialTipWorld();
      this.lightCase("sparks", tip);
      this.spellLight.color.set(0xff5726);
      this.spellLight.position.copy(tip).add(new T.Vector3(0,.4,.55));
      this.spellLight.intensity = 10;
      this.shake = .17;
      this.candles.forEach((c,i) => { c.sway = .38 * Math.sin(i * 2.4); });
      this.trialWand.mode = "jitter";
      this.trialWand.t = 0;
    }

    trialFizzle() {
      if (!this.trialWand) return;
      this.lightCase("smoke", this.trialTipWorld());
      this.trialWand.mesh.traverse(m => {
        if (m.isSprite) m.visible = false;
        if (m.material?.emissiveIntensity) m.material.emissiveIntensity = 0;
      });
      this.trialWand.mode = "sag";
      this.trialWand.t = 0;
    }

    stepCaseEffects(dt) {
      const fx = this.caseFX;
      if (!fx.group.visible) return;
      const t = fx.time += dt;
      const pulse = fx.pulse;
      if (fx.mode === "sparks") {
        if (t > 1.55) { fx.group.visible = false; return; }
        const flicker = Math.pow(Math.cos(t*10), 6) * Math.max(0,1-t);
        pulse.scale.setScalar(.46 + 1.64*flicker);
        pulse.material.opacity = Math.max(0, 1-t);
        this.spellLight.intensity = 9*flicker;
        for (let i = 0; i < 72; i++) {
          const age = Math.max(0, t - (i%3)*.31);
          const a = i * 2.39996, speed = 1.8 + 2.8 * rnd(i, 3);
          const vx = Math.cos(a)*speed+.8, vy = Math.sin(a)*speed+1.95;
          for (let j = 0; j < 2; j++) {
            const s = Math.max(0, Math.min(.93, age - (1-j)*.074));
            const k = 6*i + 3*j;
            fx.paths[k] = vx*s;
            fx.paths[k+1] = vy*s - 4.8*s*s;
            fx.paths[k+2] = .06 + .74*s*Math.sin(a*3);
          }
        }
        fx.fire.geometry.attributes.position.needsUpdate = true;
        fx.fire.material.opacity = Math.min(1,(1.55-t)*2);
      } else if (fx.mode === "smoke") {
        if (t > 2.45) { fx.group.visible = false; return; }
        fx.smoke.forEach((puff, i) => {
          const age = t - i*.062, s = Math.max(0,age);
          puff.position.set(.15*Math.sin(5*s+i*.25) + .22*s, 1.08*s - .017*i, .12 + .045*Math.cos(3*s+i));
          puff.scale.setScalar(.24 + s*.68);
          puff.material.opacity = age < 0 ? 0 : Math.max(0, .74 - .48*age);
        });
      } else if (fx.mode === "waiting") {
        const k = .5 + .5*Math.sin(4*t);
        pulse.scale.set(1.4 + .38*k, .5 + .5*k, 1);
        pulse.material.opacity = .55 + k*.4;
        this.wandCases[2].group.position.y = 1.12 + .018*k;
      } else if (fx.mode === "bond") {
        if (t > 4.85) { fx.group.visible = false; return; }
        const fly = smooth(t/1.6), bloom = smooth((t-.65)/.87);
        const fade = 1 - smooth((t-3.55)/1.3);
        const flash = Math.exp(-Math.pow((t-1.31)/.34, 2));
        fx.group.position.set(1.95 * (1-fly), 1.31+.74*fly+.4*Math.sin(fly*Math.PI), -.15);
        pulse.scale.setScalar(1.2 + 2.6*flash);
        pulse.material.opacity = (.88 - .54*bloom + .46*flash)*fade;
        fx.dial.rotation.z = -.37 + t*.33;
        fx.dial.scale.setScalar(.12 + 2.66*bloom);
        fx.dial.material.opacity = .88*bloom*fade;
        fx.beams.children.forEach((ray,i) => {
          const height = 2.3+1.7*rnd(i,42);
          ray.position.set((i-4)*.19,.45,0);
          ray.scale.set(.18+.24*rnd(i,8),height*(.35+.65*fly),1);
          ray.material.opacity = (.32+.14*Math.sin(i*3+t*2)+.38*flash)*fade;
        });
        this.targetCamPos.set(0,3.3-.6*fly,5.2-.74*fly);
        this.targetCamLook.set(0,1.35+.55*fly,.16*fly);
      }
    }

    clearBond() {
      const bond = this.bond;
      if (!bond) return;
      bond.points.parent.remove(bond.points);
      bond.points.geometry.dispose();
      bond.points.material.dispose();
      this.bond = null;
    }

    trialChosen(coreHex) {
      if (!this.trialWand) return;
      const tw = this.trialWand;
      tw.mode = "chosen";
      tw.t = 0;
      tw.from = tw.mesh.position.clone();
      this.ambientBoost = .51;
      this.lightCase("bond", tw.from);
      this.spellLight.color.set(0xffd27a);
      this.clearBond();
      const geometry = new T.BufferGeometry();
      const count = 88;
      const positions = new Float32Array(count * 3);
      const colours = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) new T.Color(i % 4 ? 0xffdf96 : coreHex).toArray(colours, i * 3);
      geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
      geometry.setAttribute("color", new T.BufferAttribute(colours, 3));
      const points = new T.Points(geometry, new T.PointsMaterial({ map: this.glowTex, vertexColors: true, size: 0.095,
        transparent: true, depthWrite: false, opacity: 0, blending: T.AdditiveBlending }));
      points.frustumCulled = false;
      points.position.x = 1.15;
      tw.mesh.add(points);
      this.bond = { points, positions, age: 0, tip: new T.Vector3() };
    }

    // A soft house-coloured light around the chosen wand while picking a house.
    setHouseGlow(hex) {
      this.houseGlow = hex;
    }

    houseChosen(hex) {
      this.houseGlow = hex;
      this.ambientBoost = Math.max(this.ambientBoost, 0.7);
      this.spellLight.intensity = 14;
      this.spawn3DBurst(new T.Vector3(0, 2.05, 0.35), hex, 70, { speed: 0.9 });
      this.spawn3DBurst(new T.Vector3(0, 2.05, 0.35), 0xffe49e, 30, { speed: 0.6 });
      this.candles.forEach(c => { c.sway = (Math.random() - 0.5) * 0.3; });
    }

    // ---------- Duel spell effects ----------
    // Each spell keeps one look everywhere: the lesson prop, practice and both sides of a duel.
    buildSpellFx() {
      this.fxColors = Object.fromEntries(root.MagicElements.elements.map(e => [e.spell, new T.Color(e.color)]));
      this.unitBeam = new T.CylinderGeometry(1, 1, 1, 7, 1, true);
      this.fxTmp = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()];
      this.fxSets = [this.makeFxSet(this.duelGroup), this.makeFxSet(this.duelGroup), this.makeFxSet(this.practiceGroup)];
      this.clashFx = this.makeClashFx();
      this.practiceShot = null;
      this.holdProgress = 0;
      this.clashSparkAt = 0;
      this.shockRings = [];
      this.shockGeo = new T.RingGeometry(0.42, 0.56, 36);
    }

    spawnShockRing(origin, colorHex, scaleTo = 2.4, tilt = 0) {
      const mat = new T.MeshBasicMaterial({
        color: colorHex, transparent: true, opacity: 0.92,
        side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false
      });
      const ring = new T.Mesh(this.shockGeo, mat);
      ring.position.copy(origin);
      ring.rotation.set(tilt, Math.PI / 2, 0);
      ring.scale.setScalar(0.35);
      this.scene.add(ring);
      this.shockRings.push({ mesh: ring, mat, age: 0, maxAge: 0.38, scaleTo });
    }

    makeFxSet(parent) {
      const C = this.fxColors;
      const set = { parts: [] };
      const additive = (color, opacity) => new T.MeshBasicMaterial({ color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false });
      const part = name => {
        const group = new T.Group();
        group.visible = false;
        parent.add(group);
        const p = { group, mats: [] };
        set[name] = p;
        set.parts.push(p);
        return p;
      };
      const sprite = (p, color, size, opacity, holder = p.group) => {
        const s = new T.Sprite(new T.SpriteMaterial({ map: this.glowTex, color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false }));
        s.scale.set(size, size, 1);
        holder.add(s);
        p.mats.push({ m: s.material, base: opacity });
        return s;
      };
      const track = (p, material) => {
        p.mats.push({ m: material, base: material.opacity });
        return material;
      };

      // 1. Starbolt (Metal / 金): Faceted 4-blade platinum-gold star-lance spearhead + dual counter-rotating arcane rings + comet streak.
      const bolt = part("bolt");
      bolt.core = new T.Group();
      const lance = new T.Mesh(new T.OctahedronGeometry(0.24, 0), track(bolt, additive(0xfffbe6, 0.98)));
      lance.scale.set(3.4, 0.72, 0.72);
      const bladeA = new T.Mesh(new T.OctahedronGeometry(0.18, 0), track(bolt, additive(0xffdf86, 0.85)));
      bladeA.scale.set(2.4, 1.35, 0.25);
      const bladeB = bladeA.clone();
      bladeB.rotation.x = Math.PI / 2;
      bolt.core.add(lance, bladeA, bladeB);
      bolt.ringA = new T.Mesh(new T.TorusGeometry(0.38, 0.024, 8, 28), track(bolt, additive(0xffdc88, 0.82)));
      bolt.ringA.rotation.y = Math.PI / 2;
      bolt.ringA.position.x = -0.18;
      bolt.ringB = new T.Mesh(new T.TorusGeometry(0.26, 0.018, 8, 24), track(bolt, additive(0xe3ecff, 0.76)));
      bolt.ringB.rotation.y = Math.PI / 2;
      bolt.ringB.position.x = -0.58;
      bolt.group.add(bolt.core, bolt.ringA, bolt.ringB);
      sprite(bolt, 0xffe49c, 1.45, 0.92);
      for (let i = 0; i < 9; i++) {
        const s = sprite(bolt, i % 2 ? 0xffdf8c : C.stupefy, 0.72 - i * 0.062, 0.82 - i * 0.082);
        s.position.set(-(i + 1) * 0.24, Math.sin(i * 1.7) * 0.04, Math.cos(i * 1.7) * 0.04);
      }

      // 2. Thunder Snatch (Fire / 火): Incandescent fiery orange-gold plasma lightning + white-hot core + 3 crackling sub-branches!
      const zap = part("zap");
      const outer = track(zap, additive(0xff7b28, 0.78)), inner = track(zap, additive(0xfffbe0, 1.0));
      const forkMat = track(zap, additive(0xffc95c, 0.82));
      zap.segs = Array.from({ length: 12 }, () => {
        const pair = [new T.Mesh(this.unitBeam, outer), new T.Mesh(this.unitBeam, inner)];
        zap.group.add(...pair);
        return pair;
      });
      // 3 secondary forked plasma branches (3 segments each).
      zap.forks = Array.from({ length: 9 }, () => {
        const m = new T.Mesh(this.unitBeam, forkMat);
        zap.group.add(m);
        return m;
      });
      zap.glow = sprite(zap, 0xff9b38, 1.55, 0.96);
      zap.muzzle = sprite(zap, 0xffe696, 1.05, 0.90);

      // 3. Earth Seal (Earth / 土): Sculpted dark volcanic basalt hexagonal pillars + fractured obsidian shards + glowing magma floor fissure ring!
      const rock = new T.MeshStandardMaterial({ color: 0x242029, emissive: 0x7c360c, emissiveIntensity: 0.14, roughness: 0.58, metalness: 0.34 });
      const amberCore = track(part("terraVeinHolder"), additive(0xffb84d, 0.92));
      const spikeGeo = new T.CylinderGeometry(0.055, 0.23, 1.18, 6);
      spikeGeo.translate(0, 0.59, 0);
      const shardGeo = new T.CylinderGeometry(0.03, 0.12, 0.52, 5);
      shardGeo.translate(0, 0.26, 0);
      const veinGeo = new T.CylinderGeometry(0.025, 0.068, 0.92, 5);
      veinGeo.translate(0, 0.44, 0);
      const spikes = part("spikes");
      spikes.cones = Array.from({ length: 13 }, (_, idx) => {
        const holder = new T.Group();
        const pillar = new T.Mesh(spikeGeo, rock);
        pillar.castShadow = true;
        const vein = new T.Mesh(veinGeo, amberCore);
        vein.position.set(idx % 2 ? 0.085 : -0.085, 0.03, 0.075);
        vein.rotation.z = idx % 2 ? -0.15 : 0.15;
        const shard = new T.Mesh(shardGeo, rock);
        shard.position.set(idx % 2 ? 0.22 : -0.22, 0, idx % 2 ? -0.15 : 0.15);
        shard.rotation.z = idx % 2 ? -0.44 : 0.44;
        holder.add(pillar, vein, shard);
        spikes.group.add(holder);
        return holder;
      });
      // Glowing cracked magma floor fissure decal right beneath the erupting monoliths!
      const fissureCanvas = document.createElement("canvas");
      fissureCanvas.width = 256; fissureCanvas.height = 256;
      const fc = fissureCanvas.getContext("2d");
      const fg = fc.createRadialGradient(128, 128, 6, 128, 128, 124);
      fg.addColorStop(0, "rgba(255, 198, 86, 0.88)");
      fg.addColorStop(0.35, "rgba(230, 108, 32, 0.54)");
      fg.addColorStop(0.72, "rgba(90, 32, 12, 0.22)");
      fg.addColorStop(1, "rgba(0, 0, 0, 0)");
      fc.fillStyle = fg; fc.fillRect(0, 0, 256, 256);
      fc.strokeStyle = "#ffe596"; fc.lineWidth = 3.2;
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2 + 0.2;
        fc.beginPath(); fc.moveTo(128, 128);
        const mx = 128 + Math.cos(a + 0.15) * 58, my = 128 + Math.sin(a + 0.15) * 58;
        fc.lineTo(mx, my);
        fc.lineTo(128 + Math.cos(a - 0.1) * 112, 128 + Math.sin(a - 0.1) * 112);
        fc.stroke();
      }
      const fissureTex = new T.CanvasTexture(fissureCanvas);
      fissureTex.colorSpace = T.SRGBColorSpace;
      spikes.fissure = new T.Mesh(
        new T.PlaneGeometry(2.4, 1.35),
        track(spikes, new T.MeshBasicMaterial({ map: fissureTex, transparent: true, opacity: 0.92, blending: T.AdditiveBlending, depthWrite: false }))
      );
      spikes.fissure.rotation.x = -Math.PI / 2;
      spikes.fissure.position.y = 0.02;
      spikes.group.add(spikes.fissure);
      spikes.glow = sprite(spikes, 0xffbe5c, 1.35, 0.88);
      const pillarGeo = new T.CylinderGeometry(0.14, 0.25, 1.65, 6);
      pillarGeo.translate(0, 0.825, 0);
      const pillars = part("pillars");
      pillars.cols = Array.from({ length: 6 }, (_, i) => {
        const col = new T.Mesh(pillarGeo, rock);
        const a = (i / 6) * Math.PI * 2;
        col.position.set(Math.cos(a) * 0.66, 0, Math.sin(a) * 0.66);
        col.rotation.set(Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22);
        col.castShadow = true;
        pillars.group.add(col);
        return col;
      });

      // 4. Star Halo (Water / 水): Celestial double-vortex luminous silver-cyan halo + spinning astrolabe rune disc + 8 starlight motes.
      const halo = part("halo");
      halo.ring = new T.Group();
      halo.group.add(halo.ring);
      halo.torusA = new T.Mesh(new T.TorusGeometry(0.48, 0.052, 12, 48), track(halo, additive(C.patronum, 0.96)));
      halo.torusB = new T.Mesh(new T.TorusGeometry(0.32, 0.032, 10, 36), track(halo, additive(0xe8f9ff, 0.92)));
      halo.torusB.rotation.x = 0.65;
      halo.disc = new T.Mesh(new T.PlaneGeometry(1.15, 1.15), track(halo, new T.MeshBasicMaterial({
        map: this.dialMap, color: 0x8be2ff, transparent: true, opacity: 0.72, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
      })));
      halo.ring.add(halo.torusA, halo.torusB, halo.disc);
      sprite(halo, C.patronum, 1.65, 0.56);
      halo.sparks = Array.from({ length: 8 }, () => sprite(halo, 0xf0fbff, 0.28, 0.95, halo.ring));

      // 5. Starshield (Wood / 木): Custom GLSL Fresnel Emerald-Jade Arcane Hex-Ward Dome + spinning astrolabe sigil (NO wireframe!).
      const shield = part("shield");
      const domeGeo = new T.SphereGeometry(1, 36, 24);
      shield.dome = new T.Group();
      shield.group.add(shield.dome);
      shield.wardMat = new T.ShaderMaterial({
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
        uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 }, uFlare: { value: 0 } },
        vertexShader: `
          varying vec3 vNorm; varying vec3 vView; varying vec3 vPos;
          void main(){
            vPos = position;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNorm = normalize(normalMatrix * normal);
            vView = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform float uTime; uniform float uAlpha; uniform float uFlare;
          varying vec3 vNorm; varying vec3 vView; varying vec3 vPos;
          float hexGrid(vec2 p){
            p *= 6.5;
            vec2 r = vec2(1.0, 1.73205);
            vec2 h = r * 0.5;
            vec2 a = mod(p, r) - h;
            vec2 b = mod(p - h, r) - h;
            vec2 gv = dot(a, a) < dot(b, b) ? a : b;
            float d = max(abs(gv.x), dot(abs(gv), normalize(r)));
            return smoothstep(0.41, 0.485, d);
          }
          void main(){
            float ndv = abs(dot(normalize(vNorm), normalize(vView)));
            float fresnel = pow(1.0 - ndv, 2.2);
            vec2 uv = vec2(atan(vPos.z, vPos.x) * 0.95, vPos.y * 1.45);
            float hex = hexGrid(uv);
            float scan = smoothstep(0.65, 1.0, sin(vPos.y * 5.2 - uTime * 3.2) * 0.5 + 0.5);
            vec3 jade = mix(vec3(0.16, 0.88, 0.62), vec3(0.68, 1.0, 0.84), fresnel + uFlare * 0.45);
            vec3 gold = vec3(1.0, 0.90, 0.58);
            vec3 col = mix(jade, gold, scan * hex * 0.55 + uFlare * 0.25);
            float a = (0.14 + fresnel * 0.78 + hex * (0.28 + 0.36 * fresnel) + scan * 0.14 + uFlare * 0.30) * uAlpha;
            gl_FragColor = vec4(col, clamp(a, 0.0, 0.95));
            #include <colorspace_fragment>
          }
        `
      });
      shield.dome.add(new T.Mesh(domeGeo, shield.wardMat));
      shield.sigil = new T.Mesh(new T.PlaneGeometry(2.15, 2.15), track(shield, new T.MeshBasicMaterial({
        map: this.dialMap, color: 0xa4ffd0, transparent: true, opacity: 0.76, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
      })));
      shield.sigil.rotation.y = Math.PI / 2;
      shield.group.add(shield.sigil);
      return set;
    }

    makeClashFx() {
      const additive = (color, opacity) => new T.MeshBasicMaterial({ color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false });
      const group = new T.Group();
      group.visible = false;
      this.duelGroup.add(group);
      const beams = [0, 1].map(() => {
        const beam = { outer: new T.Mesh(this.unitBeam, additive(0xffffff, 0.6)), inner: new T.Mesh(this.unitBeam, additive(0xffffff, 0.95)) };
        // Four threads wrap the actual line between the two moving endpoints.
        const threads = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 18, 52, true), new T.ShaderMaterial({
          transparent: true, blending: T.AdditiveBlending, side: T.DoubleSide, depthWrite: false,
          uniforms: { tick: {value: 0}, tint: {value: new T.Color()} },
          vertexShader: `
            uniform float tick; varying vec2 st;
            void main(){
              st=uv;
              vec3 p=position;
              float u=uv.y;
              float knot=sin(u*14.-tick*5.)*.09+sin(u*39.+tick*4.)*.11;
              p.xz*=.22+(.75+knot)*sin(3.14159*u);
              p.z+=sin(u*12.+tick*8.)*.28*sin(3.14159*u);
              gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            }`,
          fragmentShader: `
            uniform vec3 tint;uniform float tick;varying vec2 st;
            void main(){
              float a=st.x*6.283185, u=st.y;
              float twist=a+u*12.-tick*5.+.28*sin(u*9.+tick*3.);
              float braid=pow(.5+.5*cos(3.*twist),19.);
              float arc=pow(.5+.5*sin(a-u*18.+tick*7.),32.);
              float flash=.92+.32*sin(u*26.-tick*14.);
              gl_FragColor=vec4(tint*1.76+vec3(.04,.04,.08),(.055+.61*braid+.84*arc)*flash);
              #include <colorspace_fragment>
            }`
        }));
        const spill = new T.PointLight(0xffffff, 3.4, 4.6, 1.7);
        beam.spill=spill;beam.threads=threads;
        group.add(beam.outer, beam.inner, threads, spill);
        return beam;
      });
      const ring = new T.Group();
      const ringMat = additive(0xffffff, 0.95);
      const big = new T.Mesh(new T.TorusGeometry(0.435, 0.034, 10, 48), ringMat);
      const small = new T.Mesh(new T.TorusGeometry(0.27, 0.026, 8, 36), ringMat);
      const glow = new T.Sprite(new T.SpriteMaterial({ map: this.glowTex, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false }));
      const compass = new T.Mesh(new T.PlaneGeometry(1.6, 1.6), new T.MeshBasicMaterial({
        map: this.dialMap, transparent: true, blending: T.AdditiveBlending, depthWrite: false
      }));
      big.add(compass);
      ring.add(big, small, glow);
      group.add(ring);
      return { group, beams, ring, big, small, glow, ringMat };
    }

    setAlpha(p, alpha) {
      for (const { m, base } of p.mats) m.opacity = base * Math.max(0, Math.min(1, alpha));
    }

    hideFxSet(set) {
      for (const p of set.parts) p.group.visible = false;
    }

    placeBeam(mesh, a, b, radius) {
      const dir = this.fxTmp[3].subVectors(b, a);
      const len = dir.length();
      mesh.visible = len > 1e-3;
      if (!mesh.visible) return;
      mesh.position.addVectors(a, b).multiplyScalar(0.5);
      mesh.scale.set(radius, len, radius);
      mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.multiplyScalar(1 / len));
    }

    // Draws one travelling spell; f0 is where this leg started, f is the head, both along the lane.
    drawSpell(set, spell, lane, f0, f, alpha) {
      const [head, origin, dir] = this.fxTmp;
      head.copy(lane.from).lerp(lane.to, f);
      origin.copy(lane.from).lerp(lane.to, f0);
      dir.subVectors(lane.to, lane.from).multiplyScalar(f >= f0 ? 1 : -1).normalize();
      if (spell === "stupefy") {
        const p = set.bolt;
        p.group.visible = true;
        p.group.position.copy(head);
        p.group.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), dir);
        p.core.rotation.x = this.time * 12;
        if (p.ringA) p.ringA.rotation.x = this.time * 7;
        if (p.ringB) p.ringB.rotation.x = -this.time * 9;
        this.setAlpha(p, alpha);
      } else if (spell === "expelliarmus") {
        const p = set.zap;
        p.group.visible = true;
        const seed = Math.floor(this.time * 26);
        const px = -(head.y - origin.y), py = head.x - origin.x, pl = Math.hypot(px, py) || 1;
        const reach = Math.min(1, origin.distanceTo(head) / 1.8);
        const a = new T.Vector3().copy(origin), b = new T.Vector3();
        const joints = [a.clone()];
        p.segs.forEach((pair, i) => {
          b.lerpVectors(origin, head, (i + 1) / p.segs.length);
          if (i < p.segs.length - 1) {
            const o = (rnd(seed, i) - 0.5) * 0.68 * reach;
            b.x += (px / pl) * o;
            b.y += (py / pl) * o;
            b.z += (rnd(i, seed) - 0.5) * 0.28 * reach;
          }
          this.placeBeam(pair[0], a, b, 0.088);
          this.placeBeam(pair[1], a, b, 0.030);
          a.copy(b);
          joints.push(b.clone());
        });
        // Three compact jagged secondary lightning forks crackling outward from mid-bolt.
        if (p.forks) {
          const branchRoots = [3, 6, 8];
          branchRoots.forEach((jIdx, bNum) => {
            const base = joints[Math.min(joints.length - 1, jIdx)];
            const signY = bNum % 2 === 0 ? 1 : -1;
            let cur = base.clone();
            for (let k = 0; k < 3; k++) {
              const zag = (k % 2 === 0 ? 1 : -0.65) * signY;
              const nxt = cur.clone().add(new T.Vector3(
                dir.x * (0.16 + rnd(seed + bNum, k) * 0.18),
                zag * (0.14 + rnd(k, seed + bNum) * 0.16),
                (rnd(bNum + k, seed) - 0.5) * 0.22
              ));
              const fMesh = p.forks[bNum * 3 + k];
              this.placeBeam(fMesh, cur, nxt, 0.032 * (1 - k * 0.28));
              fMesh.visible = reach > 0.25;
              cur = nxt;
            }
          });
        }
        p.glow.position.copy(head);
        if (p.muzzle) p.muzzle.position.copy(origin);
        this.spellLight.color.setHex(0xff9238);
        this.spellLight.position.set((origin.x + head.x) * 0.5, 1.9, 0.8);
        this.spellLight.intensity = Math.max(this.spellLight.intensity, 4.8 * alpha);
        this.setAlpha(p, alpha * (0.78 + 0.22 * rnd(seed, 99)));
      } else if (spell === "terra") {
        const p = set.spikes;
        p.group.visible = true;
        const reach = Math.abs(head.x - origin.x);
        p.cones.forEach((cone, i) => {
          const d = 0.24 + i * 0.55;
          const ahead = reach - d;
          cone.visible = ahead > -0.02 && reach > 0.01;
          if (!cone.visible) return;
          cone.position.lerpVectors(origin, head, d / reach);
          cone.position.z += (rnd(i, 7) - 0.5) * 0.44;
          const rise = smooth(ahead / 0.26 + 0.22) * (1 - smooth((ahead - 2.35) / 0.72));
          cone.scale.set(1.06, Math.max(0.01, rise * (0.82 + 0.52 * rnd(i, 3)) * alpha), 1.06);
          cone.rotation.z = (rnd(i, 5) - 0.5) * 0.42;
        });
        if (p.fissure) {
          p.fissure.position.set((origin.x + head.x) * 0.5, 0.018, 0);
          p.fissure.scale.set(Math.max(0.4, reach * 0.48), 1.0, 1);
        }
        p.glow.position.copy(head);
        p.glow.position.y += 0.14;
        this.setAlpha(p, alpha);
      } else if (spell === "patronum") {
        const p = set.halo;
        p.group.visible = true;
        p.group.position.copy(head);
        p.group.position.y += Math.sin(this.time * 6) * 0.05;
        p.group.scale.setScalar(0.85 + Math.abs(f - f0) * 0.48);
        p.ring.rotation.set(0, dir.x > 0 ? 0.92 : -0.92, 0);
        if (p.torusB) p.torusB.rotation.z = -this.time * 5.2;
        if (p.disc) p.disc.rotation.z = this.time * 2.4;
        p.sparks.forEach((s, i) => {
          const a = this.time * 5.4 + (i * Math.PI * 2) / p.sparks.length;
          s.position.set(Math.cos(a) * 0.48, Math.sin(a) * 0.48, Math.sin(a * 2) * 0.08);
        });
        this.setAlpha(p, alpha);
      }
    }

    drawShield(set, x, k, flare, alpha) {
      const p = set.shield;
      p.group.visible = k > 0.01 && alpha > 0.01;
      if (!p.group.visible) return;
      p.group.position.set(x, 1.48, 0.05);
      p.group.scale.set(0.45 * k, 1.20 * k, 1.20 * k);
      p.dome.rotation.y = this.time * 0.28;
      if (p.wardMat) {
        p.wardMat.uniforms.uTime.value = this.time;
        p.wardMat.uniforms.uAlpha.value = alpha;
        p.wardMat.uniforms.uFlare.value = flare;
      }
      if (p.sigil) {
        p.sigil.rotation.z = -this.time * 1.1;
        p.sigil.scale.setScalar(1 + flare * 0.18);
      }
      if (p.mats[0]) p.mats[0].m.opacity = (0.65 + 0.35 * flare) * alpha;
    }

    lane(side, spell) {
      const dir = side ? -1 : 1;
      const floor = spell === "terra";
      return {
        from: new T.Vector3(-FX.TIP_X * dir, floor ? FX.FLOOR : 1.92, floor ? 0.1 : -0.45 * dir),
        to: new T.Vector3(FX.END_X * dir, floor ? FX.FLOOR : 1.55, 0)
      };
    }

    /* spec.moves: [left spell, right spell]. Works out when each spell meets, breaks, is blocked
     * or lands, so the screen always shows the outcome the duel engine scored. */
    planExchange(spec) {
      const E = root.MagicElements;
      const moves = spec.moves;
      const el = moves.map(id => E.bySpell[id].id);
      const rel = spec.rel || [E.relation(el[0], el[1]), E.relation(el[1], el[0])];
      const plan = { moves, rel, shots: [null, null], shields: [null, null], events: [], clash: rel[0] === "clash" };
      if (plan.clash) return plan;
      const C = FX.CAST;
      const speed = s => FX.SPEED[moves[s]] / FX.TRAVEL;
      for (const s of [0, 1]) {
        if (moves[s] === "protego") plan.shields[s] = { up: C, breakAt: Infinity, flare: [] };
        else plan.shots[s] = { spell: moves[s], lane: this.lane(s, moves[s]), legs: [], hit: null };
      }
      const leg = (s, f0, f1, t0, v) => {
        const t1 = t0 + Math.abs(f1 - f0) / v;
        plan.shots[s].legs.push({ f0, f1, t0, t1 });
        return t1;
      };
      const ev = (kind, side, at, extra = {}) => {
        const e = { id: "e" + plan.events.length, kind, side, at, ...extra };
        plan.events.push(e);
        return e;
      };
      const shieldX = s => (s ? 1 : -1) * FX.SHIELD_FRONT;
      const r = rel[0];
      if (r === "trade") {
        for (const s of [0, 1]) plan.shots[s].hit = ev("hit", 1 - s, leg(s, 0, 1, C, speed(s)), { spell: moves[s], from: s });
      } else if (r === "counter" || r === "countered") {
        const w = r === "counter" ? 0 : 1, l = 1 - w;
        const tm = (2 * FX.TIP_X) / (LANE_LEN * (speed(0) + speed(1)));
        leg(l, 0, speed(l) * tm, C, speed(l));
        const lane = plan.shots[w].lane;
        ev("break", l, C + tm, { spell: moves[l], by: moves[w], x: lane.from.x + (lane.to.x - lane.from.x) * speed(w) * tm });
        plan.shots[w].hit = ev("hit", l, leg(w, 0, 1, C, speed(w)), { spell: moves[w], from: w });
      } else if (r === "pierce" || r === "pierced") {
        const w = r === "pierce" ? 0 : 1, l = 1 - w;
        const tb = leg(w, 0, SHIELD_F, C, speed(w));
        plan.shields[l].breakAt = tb;
        ev("break", l, tb, { spell: moves[l], by: moves[w], x: shieldX(l) });
        plan.shots[w].hit = ev("hit", l, leg(w, SHIELD_F, 1, tb, speed(w)), { spell: moves[w], from: w });
      } else {
        // block / blocked / reflect / reflected: the attacker's spell stops at the shield.
        const sh = r === "block" || r === "reflect" ? 0 : 1, a = 1 - sh;
        const reflect = r === "reflect" || r === "reflected";
        const tb = leg(a, 0, SHIELD_F, C, speed(a));
        plan.shields[sh].flare.push(tb);
        ev("block", sh, tb, { spell: moves[a], reflect, x: shieldX(sh) });
        if (reflect) plan.shots[a].hit = ev("hit", a, leg(a, SHIELD_F, -0.12, tb, FX.RETURN), { spell: moves[a], from: a, reflected: true });
      }
      ev("done", -1, Math.max(...plan.events.map(e => e.at)) + 0.95);
      plan.events.sort((x, y) => x.at - y.at);
      return plan;
    }

    clashEvents(spec, plan) {
      const cl = spec.clash || {};
      const lockAt = FX.CAST + FX.LOCK;
      const list = [{ id: "c-lock", kind: "lock", side: -1, at: lockAt }];
      if (cl.endT != null) {
        const end = Math.max(cl.endT, lockAt);
        if (cl.winner >= 0) {
          list.push({ id: "c-hit", kind: "hit", side: 1 - cl.winner, from: cl.winner, spell: "clash", at: end + 0.45 });
          list.push({ id: "c-done", kind: "done", side: -1, at: end + 1.25 });
        } else {
          list.push({ id: "c-even", kind: "break", side: -1, spell: plan.moves[0], at: end, x: this.clashX(cl.pos) });
          list.push({ id: "c-done", kind: "done", side: -1, at: end + 1.0 });
        }
      }
      return list;
    }

    clashX(pos) {
      return -2.75 + 5.5 * Math.max(0.08, Math.min(0.92, pos ?? 0.5));
    }

    // Same spell on both sides: two beams lock, and the ring between them shows who is pushing harder.
    drawClash(spec, plan, t) {
      const cf = this.clashFx, cl = spec.clash || {};
      const lockAt = FX.CAST + FX.LOCK;
      if (t < FX.CAST) return;
      const color = this.fxColors[plan.moves[0]];
      const colors = spec.colors || [0xffd27a, 0x7fd0ff];
      const tips = [new T.Vector3(-FX.TIP_X, 1.92, -0.45), new T.Vector3(FX.TIP_X, 1.92, 0.45)];
      const centre = new T.Vector3(0, 1.85 + Math.sin(this.time * 23) * 0.035, 0);
      let ringOn = true;
      const ends = [centre.clone(), centre.clone()];
      const beamOn = [true, true];
      if (t < lockAt) {
        const k = smooth((t - FX.CAST) / FX.LOCK);
        ends[0].x = -FX.TIP_X * (1 - k);
        ends[1].x = FX.TIP_X * (1 - k);
        ringOn = false;
      } else if (cl.endT == null || t < cl.endT) {
        centre.x = this.clashX(cl.pos);
        ends[0].copy(centre);
        ends[1].copy(centre);
      } else if (cl.winner >= 0) {
        const k = smooth((t - cl.endT) / 0.45);
        if (k >= 1) return;
        centre.x = this.clashX(cl.pos) + ((cl.winner === 0 ? FX.END_X : -FX.END_X) - this.clashX(cl.pos)) * k;
        centre.y = 1.85 - 0.3 * k;
        ends[cl.winner].copy(centre);
        beamOn[1 - cl.winner] = false;
      } else return;
      cf.group.visible = true;
      cf.beams.forEach((beam, i) => {
        beam.threads.visible = beam.spill.visible = beam.outer.visible = beam.inner.visible = beamOn[i];
        if (!beamOn[i]) return;
        beam.outer.material.color.setHex(colors[i]).multiplyScalar(1.7);
        beam.threads.material.uniforms.tick.value=this.time+i*.26;
        beam.threads.material.uniforms.tint.value.setHex(colors[i]);
        this.placeBeam(beam.threads, tips[i], ends[i], .21);
        beam.spill.position.copy(tips[i]);beam.spill.position.z+=.49;
        beam.spill.color.setHex(colors[i]);
        beam.spill.intensity=4.2+Math.sin(this.time*18+i)*.88;
        const wobble = 1 + Math.sin(this.time * 31 + i * 2) * 0.18;
        this.placeBeam(beam.outer, tips[i], ends[i], 0.09 * wobble);
        this.placeBeam(beam.inner, tips[i], ends[i], 0.032);
      });
      cf.ring.visible = true;
      cf.ring.position.copy(centre);
      cf.ringMat.color.copy(color).multiplyScalar(2.3);
      cf.glow.material.color.copy(color);
      const pulse = 1 + Math.sin(this.time * 14) * 0.12;
      cf.big.visible = cf.small.visible = ringOn;
      cf.big.rotation.z = this.time * 3;
      cf.small.rotation.set(0.5, 0, -this.time * 5);
      cf.ring.scale.setScalar(ringOn ? pulse : 0.55);
      cf.glow.scale.set(2.21 * pulse, 2.21 * pulse, 1);
      if (ringOn && this.time - this.clashSparkAt > 0.06) {
        this.clashSparkAt = this.time;
        this.spawn3DBurst(centre, color, 5, { speed: 1.38, life: 0.63, size: 0.092, gravity: 1.65 });
      }
    }

    knockWand(wiz, dt) {
      const k = Math.min(1, dt / 0.85);
      wiz.wand.position.set(0.22, -0.42 + Math.sin(k * Math.PI) * 1.5 - 0.8 * k, 0.32 - 1.9 * k);
      wiz.wand.rotation.set(Math.min(dt, 0.85) * 15, -Math.PI / 2, 0);
    }

    homeWand(wiz) {
      wiz.wand.position.set(0.22, -0.42, 0.32);
      wiz.wand.rotation.set(0, -Math.PI / 2, 0);
    }

    /* Stateless per frame: the app owns the clock t (seconds since both spells were revealed),
     * so a paused duel freezes. Events fire once each through spec.fired and spec.onEvent. */
    // Live duels reuse the academy spell meshes. Visual recovery runs
    // independently from the next cast, including a reply while recoiling.
    renderCombat(game, reduced) {
      const { FLIGHT } = root.MagicCombat;
      for (const [i,f] of game.fighters.entries()) {
        const wiz = i ? this.wiz2 : this.wiz1;
        const set = this.fxSets[i], sign = i ? 1 : -1;
        const age = game.time - f.castAt;
        const hit = game.time - f.hurtAt;
        this.hideFxSet(set);
        if (f.shot) {
          const spell = root.MagicElements.byId[f.shot.move].spell;
          const progress = Math.min(1, .03 + .97 * age / FLIGHT);
          this.drawSpell(set, spell, this.lane(i,spell), 0, progress, 1);
        } else if (f.guardUntil) {
          this.drawShield(set, sign * FX.SHIELD_X, smooth(age/95), 1-smooth(age/260), smooth((f.guardUntil-game.time)/200));
        }
        const lift = smooth(age/65) * (1-smooth((age-135)/210));
        const recoil = reduced ? 0 : (f.power >= 3 ? 1 : .58) * smooth((hit+22)/85) * (1-smooth((hit-65)/285));
        wiz.pose = { lift, lean: .26*recoil - .1*lift, shake: 0 };
        wiz.group.position.x = sign * (3.45 + .52*recoil - (reduced ? 0 : .16*lift));
        wiz.group.position.y = .36 + .16*recoil;
      }
    }

    renderExchange(spec, t) {
      const plan = spec.plan || (spec.plan = this.planExchange(spec));
      this.hideFxSet(this.fxSets[0]);
      this.hideFxSet(this.fxSets[1]);
      this.clashFx.group.visible = false;
      const events = plan.clash ? this.clashEvents(spec, plan) : plan.events;
      const done = events.find(e => e.kind === "done")?.at ?? Infinity;
      for (const s of [0, 1]) {
        const set = this.fxSets[s];
        const shot = plan.shots[s];
        if (shot) {
          const legs = shot.legs, lastLeg = legs[legs.length - 1];
          let leg = legs.find(l => t >= l.t0 && t < l.t1), f, alpha = 1;
          if (leg) f = leg.f0 + ((leg.f1 - leg.f0) * (t - leg.t0)) / (leg.t1 - leg.t0);
          else if (t >= lastLeg.t1) {
            const linger = shot.hit && (shot.spell === "stupefy" || shot.spell === "patronum") ? 0 : FX.FADE * (shot.spell === "terra" ? 2.5 : 1);
            leg = lastLeg;
            f = leg.f1;
            alpha = linger ? 1 - (t - leg.t1) / linger : 0;
          }
          if (leg && alpha > 0) this.drawSpell(set, shot.spell, shot.lane, leg.f0, f, alpha);
        }
        const sh = plan.shields[s];
        if (sh && t >= sh.up && t < sh.breakAt) {
          const flare = sh.flare.reduce((m, at) => Math.max(m, t >= at ? 1 - Math.min(1, (t - at) / 0.45) : 0), 0);
          this.drawShield(set, (s ? 1 : -1) * FX.SHIELD_X, smooth((t - sh.up) / 0.16), flare, 1 - smooth((t - (done - 0.4)) / 0.35));
        }
      }
      for (const s of [0, 1]) {
        const wiz = s ? this.wiz2 : this.wiz1;
        let lift = smooth(t / FX.CAST) * (1 - smooth((t - (done - 0.5)) / 0.4));
        let lean = 0;
        this.homeWand(wiz);
        for (const e of events) {
          if (e.kind !== "hit" || e.side !== s || t < e.at) continue;
          const dt = t - e.at;
          lean = -0.42 * (dt < 0.1 ? dt / 0.1 : Math.max(0, 1 - (dt - 0.1) / 0.55));
          lift *= 1 - smooth(dt / 0.3);
          const set = this.fxSets[e.from];
          if (e.spell === "terra") this.drawPillars(set, s ? 3.45 : -3.45, smooth(dt / 0.18) * (1 - smooth((t - (done - 0.35)) / 0.3)));
          else if (e.spell === "expelliarmus") this.knockWand(wiz, dt);
          else if (e.spell === "patronum" && dt < 0.75) {
            const p = set.halo;
            p.group.visible = true;
            p.group.position.set(s ? 3.45 : -3.45, 1.45, 0);
            p.group.scale.setScalar(1.25 + dt * 2.6);
            p.ring.rotation.set(0, 0.5, this.time * 4);
            this.setAlpha(p, 1 - dt / 0.75);
          }
        }
        const locked = plan.clash && t >= FX.CAST + FX.LOCK && (spec.clash?.endT == null || t < spec.clash.endT);
        wiz.pose = { lift, lean, shake: locked ? 0.05 : 0 };
      }
      if (plan.clash) this.drawClash(spec, plan, t);
      const fired = spec.fired || (spec.fired = new Set());
      for (const e of events) {
        if (t < e.at || fired.has(e.id)) continue;
        fired.add(e.id);
        this.fireEvent(e, plan);
        spec.onEvent?.(e);
      }
    }

    drawPillars(set, x, k) {
      const p = set.pillars;
      p.group.visible = k > 0.01;
      p.group.position.set(x, FX.FLOOR, 0);
      p.cols.forEach((col, i) => col.scale.set(1, Math.max(0.01, k * (0.8 + 0.4 * rnd(i, 11))), 1));
    }

    fireEvent(e, plan) {
      const color = id => this.fxColors[id === "clash" ? plan.moves[0] : id] || new T.Color(0xffe49e);
      const flash = (at, c, power) => {
        this.spellLight.color.copy(c);
        this.spellLight.position.copy(at).add(new T.Vector3(0, 0.6, 1));
        this.spellLight.intensity = Math.max(this.spellLight.intensity, power);
      };
      if (e.kind === "hit") {
        const at = new T.Vector3(e.side ? 3.45 : -3.45, 1.5, 0);
        this.spawn3DBurst(at, color(e.spell), e.quick && !e.heavy ? 24 : 52, { speed: 1.32 });
        this.spawn3DBurst(at, 0xffffff, 16, { speed: 0.85, size: 0.20 });
        this.spawnShockRing(at, color(e.spell), e.heavy ? 3.2 : 2.3, 0);
        this.shake = Math.max(this.shake, e.quick ? (e.heavy ? .20 : .095) : .26);
        flash(at, color(e.spell), e.quick ? (e.heavy ? 9.5 : 5.5) : 14);
      } else if (e.kind === "break") {
        const at = new T.Vector3(e.x ?? 0, e.spell === "terra" ? 0.65 : 1.8, 0);
        this.spawn3DBurst(at, color(e.spell), 40, { speed: 1.15 });
        if (e.by) this.spawn3DBurst(at, color(e.by), 20, { speed: 0.75 });
        this.spawnShockRing(at, color(e.by || e.spell), 2.5, 0.2);
        this.shake = Math.max(this.shake, 0.12);
        flash(at, color(e.by || e.spell), 9.5);
      } else if (e.kind === "block") {
        const at = new T.Vector3(e.x, e.spell === "terra" ? 0.7 : 1.75, 0.1);
        this.spawn3DBurst(at, this.fxColors.protego, 30, { speed: 0.85 });
        this.spawn3DBurst(at, color(e.spell), 18, { speed: 0.65 });
        this.spawnShockRing(at, this.fxColors.protego, 2.2, 0);
        this.shake = Math.max(this.shake, 0.08);
        flash(at, this.fxColors.protego, 8);
      } else if (e.kind === "lock") {
        const at = new T.Vector3(0, 1.85, 0);
        this.spawn3DBurst(at, color(plan.moves[0]), 44, { speed: 1.05 });
        this.spawnShockRing(at, color(plan.moves[0]), 2.8, 0);
        this.shake = Math.max(this.shake, 0.14);
        flash(at, color(plan.moves[0]), 11);
      }
    }

    clearExchange() {
      this.hideFxSet(this.fxSets[0]);
      this.hideFxSet(this.fxSets[1]);
      this.clashFx.group.visible = false;
      for (const wiz of [this.wiz1, this.wiz2]) {
        wiz.group.position.set(wiz === this.wiz1 ? -3.45 : 3.45, .36, 0);
        wiz.chargeOn = false;
        wiz.pose = { lift: 0, lean: 0, shake: 0 };
        this.homeWand(wiz);
      }
    }

    setCharge(side, on) {
      (side ? this.wiz2 : this.wiz1).chargeOn = !!on;
    }

    setHoldProgress(k) {
      this.holdProgress = Math.max(0, Math.min(1, k || 0));
    }

    // Screen position (0..1 within the canvas) just above a duelling wizard's hat.
    project(side) {
      const v = new T.Vector3(side ? 3.45 : -3.45, 2.75, 0).project(this.camera);
      return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
    }

    resize() {
      const rect = this.canvas.parentElement?.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      // Keep a Retina or 4K display from multiplying the full-screen GPU workload.
      const dpr = Math.min(window.devicePixelRatio || 1, 1.8, Math.sqrt(4500000 / (w * h)));
      this.renderer.setDrawingBufferSize(w, h, dpr);
      this.camera.aspect = w / h;
      this.camera.zoom = Math.min(1, this.camera.aspect / 1.4);
      this.camera.updateProjectionMatrix();
    }

    step(dt) {
      this.time += dt;
      this.skyMat.uniforms.uTime.value = this.time;
      this.ambientBoost = Math.max(0, this.ambientBoost - dt * 0.08);
      this.skyMat.uniforms.uBoost.value = this.ambientBoost;
      this.hemi.intensity = 1.2 + this.ambientBoost * 1.1;
      this.spellLight.intensity = Math.max(0, this.spellLight.intensity - dt * 6);
      this.shake *= Math.pow(0.0004, dt);

      // Calm cinematic camera float (eliminates static-castle double-vision flicker!).
      const driftX = Math.sin(this.time * 0.28) * 0.026;
      const driftY = Math.cos(this.time * 0.22) * 0.014;
      this.camPos.lerp(new T.Vector3(this.targetCamPos.x + driftX, this.targetCamPos.y + driftY, this.targetCamPos.z), Math.min(1, dt * 4.5));
      this.camLook.lerp(this.targetCamLook, Math.min(1, dt * 5));
      this.camera.position.copy(this.camPos);
      if (this.shake > 0.004) {
        const sAmp = Math.min(0.06, this.shake);
        this.camera.position.x += (Math.random() - 0.5) * sAmp;
        this.camera.position.y += (Math.random() - 0.5) * sAmp;
      }
      this.camera.lookAt(this.camLook);

      this.astroTicks.rotation.y = this.time * 0.06;

      // Dreamy slow-breathing floating candles & braziers (eliminates strobe flicker!).
      for (const c of this.candles) {
        c.sway *= Math.pow(0.08, dt);
        c.group.position.y = c.baseY + Math.sin(this.time * ((c.speed || 1.1) * 0.55) + c.phase) * 0.055;
        c.group.rotation.z = c.sway + Math.sin(this.time * 0.9 + c.phase) * 0.016;
        const flick = Math.sin(this.time * 2.1 + c.phase) * 0.026;
        if (c.flame) {
          c.flame.scale.set(1 - flick * 0.3, 1 + flick * 0.9, 1 - flick * 0.3);
          c.flame.rotation.z = -c.sway * 1.1 + Math.sin(this.time * 2.2 + c.phase) * 0.03;
        }
        const s = (c.haloSize || 0.58) * (1 + flick) + this.ambientBoost * 0.34;
        c.halo.scale.set(s, s, 1);
      }
      if (this.braziers) {
        for (const b of this.braziers) {
          const f = 1 + Math.sin(this.time * 2.8 + b.phase) * 0.045;
          b.ember.scale.set(0.96 + 0.04 * f, f, 0.96 + 0.04 * f);
          b.glow.scale.setScalar(1.10 * f);
        }
      }

      // Revealed Wand turntable
      if (this.revealedWand) {
        // A gentle turn keeps the crown readable even when the book is left open.
        this.revealedWand.rotation.y = .29 * Math.sin(this.time * .79);
        this.revealedWand.rotation.x = .18 * Math.cos(this.time * 1.05);
        const p = this.revealedWand.position;
        const k = Math.min(1, dt * 3);
        p.x += (-.115 - p.x) * k;
        p.z += (0.35 - p.z) * k;
        p.y += (2.05 + Math.sin(this.time * 2.2) * 0.08 - p.y) * k;
        const sc = this.revealedWand.scale.x;
        // Leave room for the long crown as it turns towards the camera.
        const size = this.cameraMode === "wand_reveal" ? Math.min(1.46, 1.13 * Math.max(1, this.camera.aspect / 1.4)) : 1.13;
        this.revealedWand.scale.setScalar(sc + (size - sc) * k);
      }

      this.stepTrials(dt);
      this.stepCaseEffects(dt);

      if (this.houseGlow != null && this.cameraMode === "wand_reveal") {
        this.spellLight.color.setHex(this.houseGlow);
        this.spellLight.position.set(0, 2.4, 1.1);
        this.spellLight.intensity = Math.max(this.spellLight.intensity, 2.6 + Math.sin(this.time * 3) * .65);
      }

      if (this.passportGroup.visible) {
        // Tip forward (toward the screen) leans the model away from the camera.
        const rx = (-this.wandTilt.y * Math.PI) / 180;
        const rz = (-this.wandTilt.x * Math.PI) / 180;
        this.passportGroup.rotation.x += (rx - this.passportGroup.rotation.x) * Math.min(1, dt * 14);
        this.passportGroup.rotation.z += (rz - this.passportGroup.rotation.z) * Math.min(1, dt * 14);
        const hold = this.holdProgress;
        const ring = 0.5 + hold * 0.7 + Math.sin(this.time * 6) * 0.06;
        this.okRing.scale.set(ring, ring, 1);
        this.okRing.material.opacity = hold > 0 ? 0.75 + hold * 0.25 : 0.5 + Math.sin(this.time * 5) * 0.4;
      }

      // Wand boxes hover & open lid animation
      if (this.wandCases) {
        this.wandCases.forEach(c => {
          const target = c.open > 0 ? -1.52 : c.hovered ? -.38 : 0;
          c.lidPivot.rotation.x += (target - c.lidPivot.rotation.x) * Math.min(1, dt * 8);
        });
      }

      // Practice 3D prop animation
      if (this.practiceGroup.visible) {
        this.stepPracticeShot(dt);
        this.animatePracticeProp(dt);
      }

      // Duel wizards: expressive full-body casting, off-hand balance, hat bounce, eye focus & cape billow!
      if (this.duelGroup.visible) {
        [this.wiz1, this.wiz2].forEach((wiz, i) => {
          const pose = wiz.pose;
          const idle = Math.sin(this.time * 2.1 + i * 1.6) * 0.065;
          wiz.armPivot.rotation.x = idle - pose.lift * 0.78 + (pose.shake ? Math.sin(this.time * 47 + i) * pose.shake : 0);
          wiz.armPivot.rotation.z = -pose.lift * 0.22 + pose.lean * 0.35;
          if (wiz.offArm) {
            wiz.offArm.rotation.x = -idle * 0.8 + pose.lift * 0.46 - pose.lean * 0.65;
            wiz.offArm.rotation.z = -0.10 - pose.lift * 0.34 - Math.abs(pose.lean) * 0.48;
          }
          if (wiz.head) {
            wiz.head.rotation.x = -pose.lift * 0.14 + pose.lean * 0.42;
            wiz.hatGroup.rotation.x = (wiz.isP1 ? -0.12 : -0.07) - pose.lift * 0.14 + pose.lean * 0.25 + idle * 0.2;
          }
          wiz.group.rotation.x = pose.lean * 1.18;
          wiz.cape.rotation.x = 0.19 + idle * 0.55 + pose.lift * 0.22 + Math.abs(pose.lean) * 0.28;
          wiz.cape.rotation.z = idle * 0.35 + pose.lean * 0.42;
          const target = wiz.chargeOn ? 0.68 + Math.sin(this.time * 7.5) * 0.26 : 0;
          wiz.charge.material.opacity += (target - wiz.charge.material.opacity) * Math.min(1, dt * 10);
          const s = 0.46 + (wiz.chargeOn ? Math.sin(this.time * 7.5) * 0.14 : 0);
          wiz.charge.scale.set(s, s, 1);
        });
      }

      // 3D expanding elemental impact shockwave rings
      if (this.shockRings) {
        for (let i = this.shockRings.length - 1; i >= 0; i--) {
          const r = this.shockRings[i];
          r.age += dt;
          const u = r.age / r.maxAge;
          if (u >= 1) {
            this.scene.remove(r.mesh);
            r.mat.dispose();
            this.shockRings.splice(i, 1);
            continue;
          }
          const ease = 1 - Math.pow(1 - u, 3);
          r.mesh.scale.setScalar(0.35 + r.scaleTo * ease);
          r.mat.opacity = 0.9 * (1 - u);
        }
      }

      // 3D particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        p.sprite.position.addScaledVector(p.vel, dt);
        p.vel.y -= (p.gravity ?? 4.2) * dt;
        p.sprite.material.opacity = Math.max(0, p.life / p.maxLife);
        if (p.life <= 0) {
          this.scene.remove(p.sprite);
          this.particles.splice(i, 1);
        }
      }

      this.lens.render(this.scene, this.camera);
    }

    stepTrials(dt) {
      const tw = this.trialWand;
      if (tw) {
        tw.t += dt;
        const m = tw.mesh;
        const lift = new T.Vector3(tw.home.x, tw.home.y + 0.62, tw.home.z + 0.25);
        if (tw.mode === "rise") {
          const k = Math.min(1, dt * 3.2);
          m.position.lerp(new T.Vector3(lift.x, lift.y + Math.sin(this.time * 2.4) * 0.05, lift.z), k);
          m.rotation.z = Math.sin(this.time * 1.7) * 0.06;
        } else if (tw.mode === "jitter") {
          const recoil = Math.exp(-3.9 * (tw.t % .31));
          m.position.set(lift.x - .13*recoil, lift.y + .06*Math.sin(tw.t*42), lift.z);
          m.rotation.z = .35*recoil + .11*Math.sin(tw.t*56);
          if (tw.t > .94) { tw.mode = "drop"; tw.t = 0; }
        } else if (tw.mode === "sag") {
          m.rotation.z = -.58 * smooth(tw.t/.62) - .08 * Math.sin(9*tw.t);
          m.position.y += (lift.y - m.position.y)*Math.min(1,dt*5);
          if (tw.t > 1.12) { tw.mode = "drop"; tw.t = 0; }
        } else if (tw.mode === "drop") {
          m.position.lerp(tw.home, Math.min(1, dt * 6));
          m.rotation.z *= Math.pow(0.05, dt);
          if (tw.t > .42) { this.wandCases[tw.idx].open = 0; m.visible = false; }
        } else if (tw.mode === "chosen") {
          const t = Math.min(1, tw.t / 1.6);
          const e = t * t * (3 - 2 * t);
          m.position.lerpVectors(tw.from, new T.Vector3(-.115, 2.05, .35), e);
          m.position.y += Math.sin(e * Math.PI) * 0.4;
          m.scale.setScalar(.62 + .51 * e);
          m.rotation.y = .29 * Math.sin(this.time * .79) * e;
          m.rotation.z += (0.18 - m.rotation.z) * Math.min(1, dt * 3);
          if (tw.t > 1.6) {
            this.wandCases[tw.idx].open = 0;
            this.revealedWand = m;
            this.trialWand = null;
          }
        }
      }

      const bond = this.bond;
      if (!bond) return;
      bond.age += dt;
      const t = bond.age;
      if (t >= 4.72) { this.clearBond(); return; }
      for (let j = 0; j < bond.positions.length; j += 3) {
        const i = j / 3;
        const a = i * 2.39996 + t * 0.42;
        const r = 0.08 + (1 - Math.min(1, t / 1.7)) * (0.48 + i % 7 * 0.085) + Math.max(0, t - 1.7) * 0.22;
        bond.positions[j] = r * Math.cos(a);
        bond.positions[j + 1] = r * Math.sin(a) * 0.64 + Math.max(0, t - 1.7) * (i % 5) * 0.02;
        bond.positions[j + 2] = r * Math.sin(i * 1.73 + t * 0.3) * 0.55;
      }
      bond.points.geometry.attributes.position.needsUpdate = true;
      const fade = Math.min(1, t / .45, (4.72 - t) / 1.1);
      bond.points.material.opacity = fade;
      bond.points.getWorldPosition(bond.tip);
      this.spellLight.position.copy(bond.tip);
      this.spellLight.intensity = 3.5 * fade * (1 + 0.18 * Math.sin(t * 3));
    }

    animatePracticeProp(dt) {
      const u = this.propHolder.userData || {};
      if (!this.propTriggered) {
        this.propHolder.rotation.y += dt * 0.35;
        if (u.bludger) {
          u.bludger.position.x = -2.4 + ((this.time * 1.4) % 2.1);
        }
        return;
      }
      this.propAnimT += dt;
      const t = this.propAnimT;
      if (t > 5.5) this.propTriggered = false;

      switch (this.activePropId) {
        case "terra":
          u.stones.children.forEach((s, i) => { s.position.y = 0.13 + Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * (0.3 + i % 3 * 0.15); });
          break;
        case "protego":
          if (u.shield) {
            u.shield.rotation.y += dt * 2.5;
            u.shield.material.opacity = 0.85;
          }
          if (u.bludger) {
            u.bludger.position.x = -1.2 - Math.abs(Math.sin(t * 3.5)) * 1.8;
          }
          break;
        case "stupefy":
          if (u.crystal && u.shards) {
            u.crystal.visible = false;
            u.shards.visible = true;
            u.shards.children.forEach(s => {
              s.position.addScaledVector(s.userData.vel, dt);
              s.userData.vel.y -= 6 * dt;
              s.rotation.x += dt * 6;
            });
          }
          break;
        case "expelliarmus":
          if (u.dummy) {
            u.dummy.wand.position.x = 0.22 + Math.min(2.8, t * 3.6);
            u.dummy.wand.position.y = -0.42 + Math.sin(Math.min(1, t) * Math.PI) * 1.6;
            u.dummy.wand.rotation.z += dt * 14;
          }
          break;
        case "patronum":
          if (u.dementor && u.stag) {
            u.dementor.scale.setScalar(Math.max(0.01, 1 - t * 0.55));
            u.stag.visible = true;
            u.stag.position.y = Math.sin(t * 3) * 0.18;
            u.stag.rotation.y = Math.sin(t * 1.2) * 0.35;
          }
          break;
      }
    }
  }

  root.MagicWorld3D = MagicWorld3D;
})(typeof window !== "undefined" ? window : globalThis);
