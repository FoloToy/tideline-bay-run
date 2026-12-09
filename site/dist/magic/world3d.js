(function (root) {
  "use strict";

  const T = root.THREE;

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

  class MagicWorld3D {
    constructor(canvas) {
      this.canvas = canvas;
      this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
      this.renderer.outputColorSpace = T.SRGBColorSpace;
      this.renderer.toneMapping = T.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.15;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = T.PCFSoftShadowMap;

      this.scene = new T.Scene();
      this.scene.background = new T.Color(0x05070d);
      this.scene.fog = new T.FogExp2(0x070b14, 0.028);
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
      this.duelBolts = [];
      this.resize();
    }

    setupLights() {
      this.hemi = new T.HemisphereLight(0x88b4ff, 0x261a12, 0.65);
      this.scene.add(this.hemi);

      this.moonLight = new T.DirectionalLight(0xaad2ff, 1.4);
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

      // Far Sanctuary Wall + 3 Tall Arched Stained Glass Lancet Windows + Soft Volumetric Moonlight
      const backWall = new T.Mesh(new T.BoxGeometry(52, 16, 0.8), this.matStone);
      backWall.position.set(0, 7.5, -13.2);
      this.scene.add(backWall);

      const sideWallL = new T.Mesh(new T.BoxGeometry(0.8, 16, 36), this.matStone);
      sideWallL.position.set(-13.5, 7.5, 0);
      const sideWallR = sideWallL.clone();
      sideWallR.position.x = 13.5;
      this.scene.add(sideWallL, sideWallR);

      const glassMat = new T.ShaderMaterial({
        transparent: true,
        uniforms: { uTime: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec2 vUv;
          void main(){
            vec2 p = vUv;
            float arch = p.y >= 0.75 ? length((p - vec2(0.5, 0.75)) * vec2(2.0, 4.0)) : abs(p.x - 0.5) * 2.0;
            float mask = 1.0 - smoothstep(0.95, 1.0, arch);
            vec3 base = mix(vec3(0.08, 0.14, 0.28), vec3(0.45, 0.65, 0.92), p.y * 0.85);
            float diamond = abs(fract(p.x * 5.0 + p.y * 8.0) - 0.5) + abs(fract(p.x * 5.0 - p.y * 8.0) - 0.5);
            float lead = smoothstep(0.06, 0.12, abs(diamond - 0.5));
            float mullion = smoothstep(0.02, 0.045, abs(p.x - 0.5)) * smoothstep(0.015, 0.035, abs(p.y - 0.52));
            vec3 col = base * (0.45 + 0.55 * lead * mullion);
            gl_FragColor = vec4(col, 0.78 * mask);
          }
        `
      });
      this.stainedGlassMat = glassMat;

      const shaftMat = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        vertexShader: `varying vec2 vUv; varying vec3 vNormal; varying vec3 vView; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vNormal = normalize(normalMatrix * normal); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `
          varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
          void main(){
            float edge = pow(abs(dot(vNormal, vView)), 1.7);
            float fade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
            gl_FragColor = vec4(0.58, 0.78, 1.0, 0.11 * edge * fade);
          }
        `
      });

      [-4.2, 0, 4.2].forEach((wx, idx) => {
        const frame = new T.Mesh(new T.BoxGeometry(2.15, 6.4, 0.35), this.matGold);
        frame.position.set(wx, 4.7, -12.75);
        this.scene.add(frame);

        const glass = new T.Mesh(new T.PlaneGeometry(1.85, 6.0), glassMat);
        glass.position.set(wx, 4.7, -12.54);
        this.scene.add(glass);

        const shaft = new T.Mesh(new T.ConeGeometry(2.7, 13.5, 24, 1, true), shaftMat);
        shaft.position.set(wx * 0.72, 2.7, -6.4);
        shaft.rotation.x = Math.PI * 0.34;
        this.scene.add(shaft);
      });
    }

    buildCandlesAndDust() {
      this.candles = [];
      const waxGeo = new T.CylinderGeometry(0.055, 0.06, 0.55, 8);
      const waxMat = new T.MeshStandardMaterial({ color: 0xf1e6cc, roughness: 0.7 });
      const flameGeo = new T.ConeGeometry(0.045, 0.14, 8);
      const flameMat = new T.MeshBasicMaterial({ color: 0xffe49e });

      for (let i = 0; i < 32; i++) {
        const g = new T.Group();
        const wax = new T.Mesh(waxGeo, waxMat);
        const flame = new T.Mesh(flameGeo, flameMat);
        flame.position.y = 0.36;
        const halo = new T.Sprite(new T.SpriteMaterial({
          map: this.glowTex,
          color: 0xffc66e,
          transparent: true,
          opacity: 0.7,
          blending: T.AdditiveBlending,
          depthWrite: false
        }));
        halo.scale.set(0.65, 0.65, 1);
        halo.position.y = 0.37;
        g.add(wax, flame, halo);

        const x = ((i % 8) - 3.5) * 1.55 + Math.sin(i * 2.3) * 0.4;
        const y = 3.8 + (i % 5) * 0.65;
        const z = -9.5 + Math.floor(i / 8) * 4.8 + Math.cos(i * 1.7) * 0.8;
        g.position.set(x, y, z);
        this.scene.add(g);
        this.candles.push({ group: g, halo, baseY: y, phase: i * 0.9, sway: 0 });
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

    buildWandMesh(woodHex = 0x7c4a2d, coreHex = 0xffcf70) {
      const g = new T.Group();
      const woodMat = new T.MeshStandardMaterial({ color: woodHex, roughness: 0.38, metalness: 0.12 });
      // Handle
      const handle = new T.Mesh(new T.CylinderGeometry(0.055, 0.085, 0.65, 16), woodMat);
      handle.rotation.z = Math.PI / 2;
      handle.position.x = -0.75;
      // Brass collar
      const collar = new T.Mesh(new T.TorusGeometry(0.062, 0.015, 10, 20), this.matGold);
      collar.rotation.y = Math.PI / 2;
      collar.position.x = -0.42;
      // Tapered shaft
      const shaft = new T.Mesh(new T.CylinderGeometry(0.022, 0.052, 1.55, 16), woodMat);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.x = 0.36;
      // Pommel jewel
      const pommel = new T.Mesh(new T.OctahedronGeometry(0.08, 0), this.matGold);
      pommel.position.x = -1.1;
      // Glowing core tip
      const tipMat = new T.MeshBasicMaterial({ color: coreHex });
      const tip = new T.Mesh(new T.SphereGeometry(0.04, 12, 12), tipMat);
      tip.position.x = 1.15;
      const tipHalo = new T.Sprite(new T.SpriteMaterial({
        map: this.glowTex, color: coreHex, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false
      }));
      tipHalo.scale.set(0.6, 0.6, 1);
      tipHalo.position.x = 1.15;

      g.add(handle, collar, shaft, pommel, tip, tipHalo);
      g.traverse(m => { if (m.isMesh) m.castShadow = true; });
      return g;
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
    }

    showRevealedWand(woodHex, coreHex) {
      if (this.revealedWand) {
        this.ceremonyGroup.remove(this.revealedWand);
      }
      this.revealedWand = this.buildWandMesh(woodHex, coreHex);
      this.revealedWand.position.set(0, 2.05, 0.35);
      this.revealedWand.scale.setScalar(1.35);
      this.ceremonyGroup.add(this.revealedWand);
    }

    buildPassportModel() {
      this.passportGroup = new T.Group();
      this.passportGroup.position.set(0, 1.9, 0.4);
      this.passportGroup.visible = false;
      this.scene.add(this.passportGroup);

      // Chassis (resembling AI PASSPORT pocket rounded slab)
      const bodyMat = new T.MeshStandardMaterial({ color: 0x1c2029, metalness: 0.5, roughness: 0.35 });
      const body = new T.Mesh(new T.BoxGeometry(1.05, 1.55, 0.22), bodyMat);
      const bezel = new T.Mesh(new T.BoxGeometry(0.92, 1.18, 0.23), new T.MeshStandardMaterial({ color: 0x090c12, metalness: 0.2, roughness: 0.2 }));
      bezel.position.set(0, 0.1, 0);

      // Live screen CanvasTexture
      this.lcdCanvas = document.createElement("canvas");
      this.lcdCanvas.width = 240;
      this.lcdCanvas.height = 320;
      this.lcdTex = new T.CanvasTexture(this.lcdCanvas);
      this.lcdTex.colorSpace = T.SRGBColorSpace;
      this.updatePassportLCD("HOLD LIKE WAND", "USB-C 朝前 · 拇指按中键");

      const screen = new T.Mesh(
        new T.PlaneGeometry(0.84, 1.1),
        new T.MeshBasicMaterial({ map: this.lcdTex })
      );
      screen.position.set(0, 0.1, 0.12);

      // 3 bottom buttons
      [-0.26, 0, 0.26].forEach((bx, idx) => {
        const btn = new T.Mesh(
          new T.CylinderGeometry(0.06, 0.06, 0.04, 16),
          idx === 1 ? this.matGold : new T.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.4 })
        );
        btn.rotation.x = Math.PI / 2;
        btn.position.set(bx, -0.6, 0.11);
        this.passportGroup.add(btn);
      });

      // Glowing Wand Emitter Cone from top USB-C port
      const beam = new T.Mesh(
        new T.ConeGeometry(0.18, 1.3, 16, 1, true),
        new T.MeshBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.28, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })
      );
      beam.position.set(0, 1.45, 0);
      beam.rotation.x = Math.PI;
      const tipOrb = new T.Sprite(new T.SpriteMaterial({ map: this.glowTex, color: 0xffe49e, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }));
      tipOrb.scale.set(0.55, 0.55, 1);
      tipOrb.position.set(0, 0.85, 0);

      this.passportGroup.add(body, bezel, screen, beam, tipOrb);
      // Natural ~40 deg tilt toward user
      this.passportGroup.rotation.x = -0.78;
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
      while (this.propHolder.children.length) {
        this.propHolder.remove(this.propHolder.children[0]);
      }

      const g = this.propHolder;
      switch (spellId) {
        case "lumos": {
          const ring = new T.Mesh(new T.TorusGeometry(0.85, 0.08, 12, 32), this.matGold);
          ring.scale.set(0.78, 1.18, 1);
          ring.position.y = 1.15;
          const mirror = new T.Mesh(
            new T.CircleGeometry(0.82, 32),
            new T.MeshStandardMaterial({ color: 0x16243a, metalness: 0.92, roughness: 0.12 })
          );
          mirror.scale.set(0.78, 1.18, 1);
          mirror.position.set(0, 1.15, 0.02);
          const runeRing = new T.Mesh(
            new T.RingGeometry(0.42, 0.48, 24),
            new T.MeshBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.15, side: T.DoubleSide })
          );
          runeRing.position.set(0, 1.15, 0.04);
          g.add(ring, mirror, runeRing);
          g.userData = { runeRing, mirror };
          break;
        }
        case "leviosa": {
          // Cast-iron Cauldron + Quill Feather
          const pts = [new T.Vector2(0, 0), new T.Vector2(0.55, 0.05), new T.Vector2(0.75, 0.45), new T.Vector2(0.68, 0.85), new T.Vector2(0.54, 0.95)];
          const cauldron = new T.Mesh(new T.LatheGeometry(pts, 20), new T.MeshStandardMaterial({ color: 0x1e222b, metalness: 0.72, roughness: 0.35 }));
          const brew = new T.Mesh(new T.CircleGeometry(0.56, 20), new T.MeshBasicMaterial({ color: 0x4cc9f0 }));
          brew.rotation.x = -Math.PI / 2;
          brew.position.y = 0.82;
          const feather = new T.Mesh(new T.ConeGeometry(0.14, 0.75, 6), new T.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.6 }));
          feather.rotation.z = 0.9;
          feather.position.set(-0.75, 0.35, 0.35);
          const wrap = new T.Group();
          wrap.add(cauldron, brew);
          g.add(wrap, feather);
          g.userData = { wrap, feather };
          break;
        }
        case "alohomora": {
          // Oak & Brass Chest + Articulated Lid + Coins
          const chest = new T.Group();
          const base = new T.Mesh(new T.BoxGeometry(1.3, 0.65, 0.85), this.matWood);
          base.position.y = 0.32;
          const straps = new T.Mesh(new T.BoxGeometry(1.34, 0.1, 0.89), this.matGold);
          straps.position.y = 0.58;
          const lidPivot = new T.Group();
          lidPivot.position.set(0, 0.65, -0.42);
          const lid = new T.Mesh(new T.BoxGeometry(1.32, 0.25, 0.86), this.matWood);
          lid.position.set(0, 0.12, 0.42);
          lidPivot.add(lid);
          const lock = new T.Mesh(new T.TorusGeometry(0.12, 0.035, 8, 18), this.matGold);
          lock.position.set(0, 0.56, 0.46);
          const coins = new T.Group();
          for (let i = 0; i < 8; i++) {
            const coin = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.025, 14), this.matGold);
            coin.position.set((Math.random() - 0.5) * 0.7, 0.6, (Math.random() - 0.5) * 0.4);
            coin.rotation.set(Math.random(), Math.random(), 0);
            coins.add(coin);
          }
          coins.visible = false;
          chest.add(base, straps, lidPivot, lock, coins);
          g.add(chest);
          g.userData = { lidPivot, lock, coins };
          break;
        }
        case "verto": {
          // Silver Goblet -> 3D Sculpted Snowy Owl
          const gPts = [new T.Vector2(0, 0), new T.Vector2(0.32, 0.02), new T.Vector2(0.08, 0.25), new T.Vector2(0.07, 0.6), new T.Vector2(0.42, 0.95), new T.Vector2(0.38, 1.32)];
          const goblet = new T.Mesh(new T.LatheGeometry(gPts, 24), this.matSilver);
          const owl = new T.Group();
          const owlMat = new T.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.5 });
          const body = new T.Mesh(new T.SphereGeometry(0.38, 16, 14), owlMat);
          body.scale.set(0.85, 1.25, 0.85);
          body.position.y = 0.55;
          const head = new T.Mesh(new T.SphereGeometry(0.28, 14, 12), owlMat);
          head.position.y = 1.08;
          const beak = new T.Mesh(new T.ConeGeometry(0.06, 0.14, 6), this.matGold);
          beak.rotation.x = Math.PI / 2;
          beak.position.set(0, 1.04, 0.28);
          const eyeMat = new T.MeshBasicMaterial({ color: 0xffb703 });
          const eL = new T.Mesh(new T.SphereGeometry(0.045, 8, 8), eyeMat);
          eL.position.set(-0.1, 1.12, 0.23);
          const eR = eL.clone();
          eR.position.x = 0.1;
          const wL = new T.Mesh(new T.BoxGeometry(0.65, 0.06, 0.34), owlMat);
          wL.position.set(-0.45, 0.72, 0);
          const wR = wL.clone();
          wR.position.x = 0.45;
          owl.add(body, head, beak, eL, eR, wL, wR);
          owl.visible = false;
          g.add(goblet, owl);
          g.userData = { goblet, owl, wL, wR };
          break;
        }
        case "protego": {
          const bludger = new T.Mesh(new T.SphereGeometry(0.26, 18, 16), new T.MeshStandardMaterial({ color: 0x3b1f1a, metalness: 0.8, roughness: 0.3 }));
          bludger.position.set(-2.4, 0.9, 0.2);
          const shield = new T.Mesh(
            new T.IcosahedronGeometry(1.15, 1),
            new T.MeshBasicMaterial({ color: 0x69d2ff, wireframe: true, transparent: true, opacity: 0.25 })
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
      this.propTriggered = true;
      this.propAnimT = 0;
      const sp = root.MagicCatalog.byId(spellId);
      this.spellLight.color.set(sp?.color || "#ffe89e");
      this.spellLight.intensity = 9;
      this.spellLight.position.set(2.2, 2.4, 0.8);
      if (spellId === "lumos") this.ambientBoost = 1.0;
      this.shake = spellId === "expelliarmus" || spellId === "patronum" ? 0.16 : 0.07;
      this.spawn3DBurst(new T.Vector3(2.2, 2.1, 0.2), sp?.color || "#ffe89e", 45);
      this.candles.forEach(c => { c.sway = (Math.random() - 0.5) * 0.28; });
    }

    buildWizardModel(accentHex = 0xe86a4a, isDummy = false) {
      const g = new T.Group();
      const robeMat = new T.MeshStandardMaterial({ color: isDummy ? 0x6b4728 : 0x121624, roughness: 0.7 });
      const accentMat = new T.MeshStandardMaterial({ color: accentHex, roughness: 0.4, metalness: 0.35 });

      const robe = new T.Mesh(new T.ConeGeometry(0.48, 1.55, 16), robeMat);
      robe.position.y = 0.78;
      robe.castShadow = true;

      const sash = new T.Mesh(new T.TorusGeometry(0.22, 0.03, 10, 20), accentMat);
      sash.rotation.x = Math.PI / 2;
      sash.position.y = 1.08;

      const head = new T.Mesh(new T.SphereGeometry(0.22, 16, 14), new T.MeshStandardMaterial({ color: isDummy ? 0xa37850 : 0xebd9c3, roughness: 0.6 }));
      head.position.y = 1.72;
      head.castShadow = true;

      const hatGroup = new T.Group();
      if (!isDummy) {
        const brim = new T.Mesh(new T.CylinderGeometry(0.42, 0.44, 0.04, 18), robeMat);
        const cone = new T.Mesh(new T.ConeGeometry(0.24, 0.68, 14), robeMat);
        cone.position.y = 0.34;
        cone.rotation.z = -0.1;
        const band = new T.Mesh(new T.TorusGeometry(0.23, 0.03, 8, 16), accentMat);
        band.rotation.x = Math.PI / 2;
        band.position.y = 0.04;
        hatGroup.add(brim, cone, band);
        hatGroup.position.y = 1.88;
      }

      const armPivot = new T.Group();
      armPivot.position.set(0.32, 1.38, 0.12);
      const sleeve = new T.Mesh(new T.CylinderGeometry(0.08, 0.12, 0.55, 10), robeMat);
      sleeve.position.set(0, -0.22, 0);
      const wand = this.buildWandMesh(0x5c3d2e, accentHex);
      wand.scale.setScalar(0.55);
      wand.position.set(0.22, -0.42, 0.32);
      wand.rotation.y = -Math.PI / 2;
      armPivot.add(sleeve, wand);

      const shield = new T.Mesh(
        new T.IcosahedronGeometry(1.18, 1),
        new T.MeshBasicMaterial({ color: 0x69d2ff, wireframe: true, transparent: true, opacity: 0.55 })
      );
      shield.position.y = 1.1;
      shield.visible = false;

      const duck = new T.Mesh(new T.SphereGeometry(0.25, 12, 10), new T.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.4 }));
      duck.position.set(0.35, 1.35, 0.45);
      duck.visible = false;

      g.add(robe, sash, head, hatGroup, armPivot, shield, duck);
      return { group: g, armPivot, wand, shield, duck, robe, sash, castAnim: 0, hitAnim: 0 };
    }

    buildDuelStage() {
      this.duelGroup = new T.Group();
      this.duelGroup.visible = false;
      this.scene.add(this.duelGroup);

      // Raised Dueling Dais
      const dais = new T.Mesh(new T.BoxGeometry(11.5, 0.32, 3.2), this.matStone);
      dais.position.set(0, 0.16, 0);
      dais.receiveShadow = true;
      const daisTrim = new T.Mesh(new T.BoxGeometry(11.6, 0.08, 3.3), this.matGold);
      daisTrim.position.set(0, 0.33, 0);
      this.duelGroup.add(dais, daisTrim);

      this.wiz1 = this.buildWizardModel(0xe86a4a);
      this.wiz1.group.position.set(-4.1, 0.35, 0);
      this.wiz1.group.rotation.y = Math.PI / 2;

      this.wiz2 = this.buildWizardModel(0x57d99a);
      this.wiz2.group.position.set(4.1, 0.35, 0);
      this.wiz2.group.rotation.y = -Math.PI / 2;

      // Priori Incantatem 3D Energy Clash Beams + Core
      this.clashGroup = new T.Group();
      this.clashGroup.visible = false;
      this.beam1 = new T.Mesh(
        new T.CylinderGeometry(0.08, 0.08, 1, 12),
        new T.MeshBasicMaterial({ color: 0xff5a4a })
      );
      this.beam1.rotation.z = Math.PI / 2;
      this.beam2 = new T.Mesh(
        new T.CylinderGeometry(0.08, 0.08, 1, 12),
        new T.MeshBasicMaterial({ color: 0x57d99a })
      );
      this.beam2.rotation.z = Math.PI / 2;
      this.clashOrb = new T.Mesh(new T.SphereGeometry(0.38, 16, 16), new T.MeshBasicMaterial({ color: 0xfff5d6 }));
      const orbHalo = new T.Sprite(new T.SpriteMaterial({ map: this.glowTex, color: 0xffd070, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false }));
      orbHalo.scale.set(2.4, 2.4, 1);
      this.clashOrb.add(orbHalo);
      this.clashGroup.add(this.beam1, this.beam2, this.clashOrb);

      this.duelGroup.add(this.wiz1.group, this.wiz2.group, this.clashGroup);
    }

    spawn3DBurst(origin, colorHex, count = 30) {
      const mat = new T.SpriteMaterial({ map: this.glowTex, color: colorHex, transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false });
      for (let i = 0; i < count; i++) {
        const sp = new T.Sprite(mat);
        const s = 0.16 + Math.random() * 0.25;
        sp.scale.set(s, s, 1);
        sp.position.copy(origin);
        this.scene.add(sp);
        this.particles.push({
          sprite: sp,
          vel: new T.Vector3((Math.random() - 0.5) * 5.2, 0.5 + Math.random() * 4.2, (Math.random() - 0.5) * 5.2),
          life: 0.5 + Math.random() * 0.55,
          maxLife: 1.05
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
        this.targetCamPos.set(0, 3.15, 9.6);
        this.targetCamLook.set(0, 1.4, 0);
      }
      if (instant) {
        this.camPos.copy(this.targetCamPos);
        this.camLook.copy(this.targetCamLook);
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLook);
      }
    }

    syncPassportOrientation(roll, pitch) {
      if (!this.passportGroup.visible) return;
      const targetRx = -0.78 + ((roll - 25) * Math.PI) / 180 * 0.85;
      const targetRz = (-pitch * Math.PI) / 180 * 0.75;
      this.passportGroup.rotation.x += (targetRx - this.passportGroup.rotation.x) * 0.22;
      this.passportGroup.rotation.z += (targetRz - this.passportGroup.rotation.z) * 0.22;
    }

    syncDuel(duelState) {
      if (!duelState) return;
      const now = duelState.now || performance.now();
      this.wiz1.shield.visible = duelState.p1.shieldUntil > now;
      this.wiz2.shield.visible = duelState.p2.shieldUntil > now;
      this.wiz1.duck.visible = duelState.p1.polymorphUntil > now;
      this.wiz2.duck.visible = duelState.p2.polymorphUntil > now;
      this.wiz1.wand.visible = duelState.p1.disarmedUntil <= now && duelState.p1.polymorphUntil <= now;
      this.wiz2.wand.visible = duelState.p2.disarmedUntil <= now && duelState.p2.polymorphUntil <= now;

      // Sync flying bolt meshes
      while (this.duelBolts.length < duelState.projectiles.length) {
        const grp = new T.Group();
        const orb = new T.Mesh(new T.SphereGeometry(0.22, 12, 12), new T.MeshBasicMaterial({ color: 0xffffff }));
        const halo = new T.Sprite(new T.SpriteMaterial({ map: this.glowTex, color: 0xff6b6b, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
        halo.scale.set(1.6, 1.6, 1);
        const light = new T.PointLight(0xff6b6b, 4.5, 6);
        grp.add(orb, halo, light);
        this.duelGroup.add(grp);
        this.duelBolts.push({ grp, orb, halo, light });
      }
      this.duelBolts.forEach((b, i) => {
        const p = duelState.projectiles[i];
        if (!p) {
          b.grp.visible = false;
          return;
        }
        b.grp.visible = true;
        const x = -3.7 + p.progress * 7.4;
        const y = 1.45 + Math.sin(p.progress * Math.PI) * (p.spell.id === "leviosa" ? 1.4 : 0.25);
        b.grp.position.set(x, y, 0.15);
        b.halo.material.color.set(p.spell.color);
        b.light.color.set(p.spell.color);
      });

      // Clash beam sync
      if (duelState.clash) {
        this.clashGroup.visible = true;
        const clashX = -3.6 + duelState.clash.pos * 7.2;
        this.clashOrb.position.set(clashX, 1.45, 0.15);
        const len1 = Math.max(0.2, clashX - -3.6);
        const len2 = Math.max(0.2, 3.6 - clashX);
        this.beam1.scale.set(1, len1, 1);
        this.beam1.position.set(-3.6 + len1 / 2, 1.45, 0.15);
        this.beam1.material.color.set(duelState.clash.p1Color);
        this.beam2.scale.set(1, len2, 1);
        this.beam2.position.set(3.6 - len2 / 2, 1.45, 0.15);
        this.beam2.material.color.set(duelState.clash.p2Color);
        this.spellLight.color.set(0xffe088);
        this.spellLight.intensity = 8 + Math.sin(this.time * 24) * 2.5;
        this.spellLight.position.set(clashX, 1.6, 0.5);
      } else {
        this.clashGroup.visible = false;
      }
    }

    resize() {
      const rect = this.canvas.parentElement?.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect?.width || window.innerWidth));
      const h = Math.max(240, Math.floor(rect?.height || window.innerHeight));
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    step(dt) {
      this.time += dt;
      this.skyMat.uniforms.uTime.value = this.time;
      this.ambientBoost = Math.max(0, this.ambientBoost - dt * 0.08);
      this.skyMat.uniforms.uBoost.value = this.ambientBoost;
      this.hemi.intensity = 0.65 + this.ambientBoost * 1.1;
      this.spellLight.intensity = Math.max(0, this.spellLight.intensity - dt * 6);
      this.shake *= Math.pow(0.02, dt);

      // Gentle breathing camera + mode interpolation
      const driftX = Math.sin(this.time * 0.45) * 0.18;
      const driftY = Math.cos(this.time * 0.35) * 0.09;
      this.camPos.lerp(new T.Vector3(this.targetCamPos.x + driftX, this.targetCamPos.y + driftY, this.targetCamPos.z), Math.min(1, dt * 4.5));
      this.camLook.lerp(this.targetCamLook, Math.min(1, dt * 5));
      this.camera.position.copy(this.camPos);
      if (this.shake > 0.005) {
        this.camera.position.x += (Math.random() - 0.5) * this.shake;
        this.camera.position.y += (Math.random() - 0.5) * this.shake;
      }
      this.camera.lookAt(this.camLook);

      this.astroTicks.rotation.y = this.time * 0.09;

      // Candles & dust
      for (const c of this.candles) {
        c.sway *= Math.pow(0.1, dt);
        c.group.position.y = c.baseY + Math.sin(this.time * 1.5 + c.phase) * 0.14;
        c.group.rotation.z = c.sway + Math.sin(this.time * 2 + c.phase) * 0.03;
        const s = 0.58 + Math.sin(this.time * 11 + c.phase) * 0.08 + this.ambientBoost * 0.4;
        c.halo.scale.set(s, s, 1);
      }

      // Revealed Wand turntable
      if (this.revealedWand) {
        this.revealedWand.rotation.y += dt * 0.9;
        this.revealedWand.position.y = 2.05 + Math.sin(this.time * 2.2) * 0.08;
      }

      // Wand boxes hover & open lid animation
      if (this.wandCases) {
        this.wandCases.forEach(c => {
          const target = c.open > 0 ? 1.35 : c.hovered ? 0.38 : 0;
          c.lidPivot.rotation.x += (target - c.lidPivot.rotation.x) * Math.min(1, dt * 8);
        });
      }

      // Practice 3D prop animation
      if (this.practiceGroup.visible) {
        this.animatePracticeProp(dt);
      }

      // Duel wizard idle & shield spin
      if (this.duelGroup.visible) {
        this.wiz1.shield.rotation.y += dt * 1.4;
        this.wiz2.shield.rotation.y -= dt * 1.4;
        this.wiz1.armPivot.rotation.x = Math.sin(this.time * 2) * 0.06;
        this.wiz2.armPivot.rotation.x = Math.cos(this.time * 2) * 0.06;
      }

      // 3D particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        p.sprite.position.addScaledVector(p.vel, dt);
        p.vel.y -= 4.2 * dt;
        p.sprite.material.opacity = Math.max(0, p.life / p.maxLife);
        if (p.life <= 0) {
          this.scene.remove(p.sprite);
          this.particles.splice(i, 1);
        }
      }

      this.renderer.render(this.scene, this.camera);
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
        case "lumos":
          if (u.runeRing) {
            u.runeRing.material.opacity = 0.85;
            u.runeRing.rotation.z = t * 1.4;
          }
          break;
        case "leviosa":
          if (u.wrap) u.wrap.position.y = 0.75 + Math.sin(t * 2.4) * 0.14;
          if (u.feather) {
            u.feather.position.y = 1.25 + Math.sin(t * 2.8) * 0.2;
            u.feather.rotation.y = t * 1.1;
          }
          break;
        case "alohomora":
          if (u.lidPivot) u.lidPivot.rotation.x = -Math.min(1.1, t * 2.6);
          if (u.lock) u.lock.position.y = 0.56 + Math.min(0.6, t * 1.8);
          if (u.coins) {
            u.coins.visible = true;
            u.coins.rotation.y = t * 2.2;
            u.coins.position.y = Math.sin(Math.min(1, t) * Math.PI) * 0.55;
          }
          break;
        case "verto":
          if (u.goblet && u.owl) {
            u.goblet.visible = false;
            u.owl.visible = true;
            u.owl.position.y = Math.abs(Math.sin(t * 3)) * 0.28;
            u.wL.rotation.z = Math.sin(t * 14) * 0.45;
            u.wR.rotation.z = -Math.sin(t * 14) * 0.45;
          }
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
