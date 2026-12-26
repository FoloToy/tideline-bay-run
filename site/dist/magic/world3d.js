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

  root.AcademyMarble = makeMarbleTexture;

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
      this.gallerySpell = root.MagicCatalog.SPELLS[0];
      this.viewAngle = this.targetAngle = .24;
      this.spinStart = -4;
      this.calm = matchMedia("(prefers-reduced-motion: reduce)");
      this.drift = new T.Vector3();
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
      this.buildEmbers();
      this.buildSpellFx();
      this.resize();
    }

    setupLights() {
      this.hemi = new T.HemisphereLight(0xb2caff, 0x734365, 1.2);
      this.scene.add(this.hemi);
      // Only the principal light needs a depth pass. Fit its frustum to
      // the chosen actor in the hall or to the pair in the duelling court.
      const key = this.keyLight = new T.DirectionalLight(0xffdfbf, 2.24);
      key.position.set(-4.7,4.2,4.95);
      key.castShadow = true;
      key.shadow.mapSize.set(1536,1536);
      key.shadow.bias = -.00022;
      this.scene.add(key,key.target);
      this.portraitFill = new T.DirectionalLight(0xffe5d5, 0);
      this.portraitFill.position.set(1,1.6,7);
      this.scene.add(this.portraitFill);

      this.moonLight = new T.DirectionalLight(0x9cd6ff, 4.06);
      this.moonLight.position.set(8, 10, -10);
      this.scene.add(this.moonLight);

      this.heroSpot = new T.SpotLight(0xffdca0, 4.2, 24, 0.52, 0.5, 1.2);
      this.heroSpot.position.set(0, 7.5, 4.5);
      this.scene.add(this.heroSpot, this.heroSpot.target);

      this.spellLight = new T.PointLight(0xffdf9e, 0, 18, 1.5);
      this.spellLight.position.set(0, 2.5, 0);
      this.scene.add(this.spellLight);
    }

    buildSkyAndHall() {
      this.dialMap = starDial();
      root.MagicObservatory.backdrop(this);
    }

    buildCandlesAndDust() {
      root.MagicObservatory.architecture(this);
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
      this.removeWand(wizard.wand);
      root.AcademyActors.attach(wizard, next);
      wizard.look = key;
    }

    buildCeremonyStage() {
      this.ceremonyGroup = new T.Group();
      this.scene.add(this.ceremonyGroup);

      this.wandCases = root.AcademyWorkshop.counter(this.ceremonyGroup);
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

      this.practiceRig = root.AcademyWorkshop.build(this);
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
      this.practiceRig.show(spellId);
    }

    triggerPractice3D(spellId) {
      this.setPracticeProp(spellId);
      if (spellId === "protego") {
        this.propTriggered = true;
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
      if (spellId !== "protego") this.propAnimT = 0;
      const sp = root.MagicCatalog.byId(spellId);
      this.spellLight.color.set(sp?.color || "#ffe89e");
      this.spellLight.intensity = 9;
      const x = spellId === "protego" ? 1.09 : 2.2;
      this.spellLight.position.set(x, 2.4, 0.8);
      if (spellId === "patronum") this.ambientBoost = 0.8;
      this.shake = spellId === "expelliarmus" || spellId === "patronum" ? 0.16 : 0.07;
      this.spawn3DBurst(new T.Vector3(x, 2.1, 0.2), sp?.color || "#ffe89e", 45);
      this.candles.forEach(c => { c.sway = (Math.random() - 0.5) * 0.28; });
    }

    buildDuelStage() {
      this.duelGroup = new T.Group();
      this.duelGroup.visible = false;
      this.scene.add(this.duelGroup);
      this.cast = new Map();
      this.selectCast(0);
    }

    selectCast(index) {
      if (index === this.castIndex) return;
      this.castIndex = index;
      const names = ["Elara", "Corin", "Vesper", "Meridian"];
      for (const wiz of this.cast.values()) {
        wiz.group.visible = false;
        wiz.reflect(false);
      }
      const actor = (id, first) => {
        if (!this.cast.has(id)) {
          const actor = root.AcademyActors.build(this, names[id], first);
          actor.reflect = root.MagicObservatory.mirror(this, actor);
          this.duelGroup.add(actor.group);
          this.cast.set(id, actor);
        }
        const wiz = this.cast.get(id);
        wiz.isP1 = first;
        wiz.parts.boots.scale.x = first ? 1 : -1;
        wiz.group.visible = first || this.cameraMode !== "gallery";
        wiz.group.position.set(first ? -3.45 : 3.45, .36, 0);
        wiz.group.rotation.set(0, first ? 1.01 : -1.01, 0, "YXZ");
        return wiz;
      };
      this.wiz1 = actor(index, true);
      this.wiz2 = actor(index ^ 1, false);
      this.mirrors = [this.wiz1.reflect, this.wiz2.reflect];
      if (this.cameraMode === "gallery") {
        this.particles.length = 0;
        this.spellLight.intensity = 0;
        this.setCameraMode("gallery", true);
      }
    }

    // One draw for all the embers. Each point has its own age, so a dying
    // spark never changes the brightness of the rest of its burst.
    buildEmbers() {
      const cap = 256, geo = new T.BufferGeometry();
      for (const [name,width] of [["position",3],["dye",3],["pulse",2]]) {
        geo.setAttribute(name,new T.BufferAttribute(new Float32Array(cap*width),width).setUsage(T.DynamicDrawUsage));
      }
      const mat = new T.ShaderMaterial({
        transparent:true, blending:T.AdditiveBlending, depthWrite:false,
        uniforms:{ pixels:{ value:900 } },
        vertexShader:`
          uniform float pixels;
          attribute vec3 dye;
          attribute vec2 pulse;
          varying vec4 tint;
          void main() {
            vec4 eye=modelViewMatrix*vec4(position,1.);
            gl_Position=projectionMatrix*eye;
            gl_PointSize=clamp(pulse.x*pixels*projectionMatrix[1][1]*.5/max(.1,-eye.z), 2.,112.);
            tint=vec4(dye,pulse.y);
          }`,
        fragmentShader:`
          varying vec4 tint;
          void main(){
            vec2 p=gl_PointCoord*2.-1.;
            float r2=dot(p,p);
            float core=exp(-48.*r2);
            float ray=pow(max(0.,1.-length(p)),2.)*exp(-65.*abs(p.x*p.y));
            float glow=.31*exp(-5.9*r2);
            gl_FragColor=vec4(tint.rgb+core*vec3(.6,.52,.36),tint.a*(core+glow+ray*.74));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`
      });
      this.embers = new T.Points(geo,mat);
      this.embers.visible=false;
      this.embers.frustumCulled=false;
      this.scene.add(this.embers);
    }

    spawn3DBurst(origin, colorHex, count = 30, opts = {}) {
      const speed = opts.speed ?? 1, size = opts.size ?? .25;
      const color = new T.Color(colorHex), calm = this.calm.matches;
      count=Math.min(calm ? 4 : count, this.embers.geometry.attributes.position.count-this.particles.length);
      for (let i=0;i<count;i++) {
        const s=.16+Math.random()*size;
        const life=(calm?.28:opts.life ?? 1.05)*(.5+Math.random()*.5);
        this.particles.push({
          pos:origin.clone(), size:s, color, maxLife:life, life,
          vel:new T.Vector3((Math.random()-.5)*5.2,.5+Math.random()*4.2,(Math.random()-.5)*5.2).multiplyScalar(calm?.22:speed),
          gravity:opts.gravity ?? 4.2
        });
      }
    }

    stepEmbers(dt) {
      const sparks=this.particles, mesh=this.embers, geo=mesh.geometry;
      mesh.visible=sparks.length>0;
      if (!mesh.visible) return;
      const {position,dye,pulse}=geo.attributes;
      let n=0;
      for(const p of sparks) {
        p.life-=dt;
        if(p.life<=0) continue;
        p.pos.addScaledVector(p.vel,dt);
        p.vel.y-=p.gravity*dt;
        const k=p.life/p.maxLife;
        position.setXYZ(n,p.pos.x,p.pos.y,p.pos.z);
        dye.setXYZ(n,p.color.r,p.color.g,p.color.b);
        pulse.setXY(n,p.size*(.51+.49*k),smooth(k));
        sparks[n++]=p;
      }
      sparks.length=n;
      mesh.material.uniforms.pixels.value=this.lens.lastDraw?.height || this.canvas.height;
      position.needsUpdate=dye.needsUpdate=pulse.needsUpdate=true;
      geo.setDrawRange(0,n);
    }

    setCameraMode(mode, instant = false) {
      // Do not sweep the new set through the previous scene's lens. Only
      // the counter and wand share a set and support a continuous dolly.
      const counter=["hall","draw","wand_reveal"];
      const swap=this.cameraMode!==mode && !(counter.includes(mode)&&counter.includes(this.cameraMode));
      const settle=swap&&!instant&&!this.calm.matches&&mode!=="gallery";
      if (this.cameraMode !== mode) {
        this.particles.length=0;
        for (const ring of this.shockRings) {
          this.scene.remove(ring.mesh);
          ring.mat.dispose();
        }
        this.shockRings.length=0;
        instant ||= this.cameraMode === "gallery" || mode === "gallery";
        this.shake = 0;
        this.ambientBoost = 0;
        this.spellLight.intensity = 0;
        this.clearExchange();
        for (const wiz of [this.wiz1,this.wiz2]) {
          wiz.group.visible = true;
          wiz.group.scale.setScalar(1);
          wiz.charge.material.color.setHex(0xffe49e);
        }
      }
      this.cameraMode = mode;
      this.portraitFill.intensity = mode==="gallery" ? .713 : mode==="duel" ? .569 : 0;
      this.ceremonyGroup.visible = mode === "hall" || mode === "draw" || mode === "wand_reveal";
      this.passportGroup.visible = mode === "calibrate";
      this.practiceGroup.visible = mode === "practice";
      this.duelGroup.visible = mode === "duel" || mode === "gallery";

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
        this.targetCamPos.set(.42, 2.81, 7.14);
        this.targetCamLook.set(.42, 1.82, 0);
      } else if (mode === "duel") {
        // Balanced heroic duel framing: both wizards + capes + braziers stay 100% inside desktop & mobile frames while ~25% larger!
        this.targetCamPos.set(0, 2.30, 8.75);
        this.targetCamLook.set(0, 1.58, -0.25);
      }
      root.MagicObservatory.layout(this);
      if (instant || this.calm.matches || swap) {
        this.camPos.copy(this.targetCamPos);
        if(settle) this.camPos.z+=.095;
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
      this.wandCases.forEach(c => { c.open = 0; c.hovered = false; c.group.position.y = 1.125; });
    }

    presentTrialWand(idx, wand) {
      this.removeWand(this.trialWand?.mesh);
      this.wandCases.forEach((c, i) => { c.open = i === idx ? 1 : 0; c.hovered = false; });
      const box = this.wandCases[idx].group.position;
      box.y = 1.125;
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
      this.shockGeo = new T.PlaneGeometry(.91, .91);
    }

    spawnShockRing(origin, colorHex, scaleTo = 2.4, tilt = 0) {
      const mat = new T.MeshBasicMaterial({
        color: colorHex, transparent: true, opacity: 0.92,
        side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false
      });
      const ring = new T.Mesh(this.shockGeo, mat);
      ring.position.copy(origin);
      mat.map = this.dialMap;
      mat.forceSinglePass = true;
      ring.rotation.set(tilt, origin.x < 0 ? .74 : -.74, .27);
      ring.scale.setScalar(0.35);
      this.scene.add(ring);
      this.shockRings.push({ mesh: ring, mat, age: 0, maxAge: this.calm.matches ? .17 : .32, scaleTo });
    }

    makeFxSet(parent) {
      return root.AcademyArcana.create(parent);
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
              gl_FragColor=vec4(tint*1.76+vec3(.04,.04,.08),(.022+.49*braid+.57*arc)*flash);
              #include <colorspace_fragment>
            }`
        }));
        const spill = new T.PointLight(0xffffff, 3.4, 4.6, 1.7);
        beam.spill=spill;beam.threads=threads;
        group.add(beam.outer, beam.inner, threads, spill);
        return beam;
      });
      const ring = new T.Group();
      const ringMat = additive(0xffffff, 0.65);
      const big = new T.Mesh(new T.TorusGeometry(0.435, 0.013, 10, 48), ringMat);
      const small = new T.Mesh(new T.TorusGeometry(0.27, 0.012, 8, 36), ringMat);
      const glow = new T.Sprite(new T.SpriteMaterial({ map: this.glowTex, transparent: true, opacity: 0.64, blending: T.AdditiveBlending, depthWrite: false }));
      const compass = new T.Mesh(new T.PlaneGeometry(1.6, 1.6), new T.MeshBasicMaterial({
        map: this.dialMap, transparent: true, blending: T.AdditiveBlending, depthWrite: false
      }));
      big.add(compass);
      ring.add(big, small, glow);
      group.add(ring);
      return { group, beams, ring, big, small, glow, ringMat };
    }

    hideFxSet(set) {
      root.AcademyArcana.clear(set);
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
      set.shot = {spell, lane, f0, f, alpha};
    }

    // Joint transforms are final only after AcademyActors.animate has run.
    alignSpellTips() {
      for (let i=0; i<this.fxSets.length; i++) {
        const set=this.fxSets[i];
        if (set.shot && (i===2 ? this.practiceGroup.visible : this.cameraMode==="duel"))
          root.AcademyArcana.flight(this,set,i===2 ? null : i ? this.wiz2 : this.wiz1);
      }
      const cf = this.clashFx;
      if (!cf.group.visible) return;
      cf.beams.forEach((beam,i) => {
        if (!beam.spill.visible) return;
        const tip=(i ? this.wiz2 : this.wiz1).charge.getWorldPosition(this.fxTmp[i]);
        const end=this.fxTmp[2].lerpVectors(tip,cf.ring.position,cf.travel);
        this.placeBeam(beam.threads,tip,end,.189);
        this.placeBeam(beam.outer,tip,end,.062*beam.wobble);
        this.placeBeam(beam.inner,tip,end,.024);
        beam.spill.position.copy(tip);
        beam.spill.position.z+=.32;
      });
    }

    drawShield(set, x, k, flare, alpha) {
      root.AcademyArcana.shield(set.shield,x,k,flare,alpha,this.calm.matches ? 0 : this.time);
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
      const clock = this.calm.matches ? 0 : this.time;
      const centre = new T.Vector3(0, 1.85 + Math.sin(clock * 12) * 0.024, 0);
      let ringOn = true;
      cf.travel = 1;
      const beamOn = [true, true];
      if (t < lockAt) {
        cf.travel = smooth((t - FX.CAST) / FX.LOCK);
        ringOn = false;
      } else if (cl.endT == null || t < cl.endT) {
        centre.x = this.clashX(cl.pos);
      } else if (cl.winner >= 0) {
        const k = smooth((t - cl.endT) / 0.45);
        if (k >= 1) return;
        centre.x = this.clashX(cl.pos) + ((cl.winner === 0 ? FX.END_X : -FX.END_X) - this.clashX(cl.pos)) * k;
        centre.y = 1.85 - 0.3 * k;
        beamOn[1 - cl.winner] = false;
      } else return;
      cf.group.visible = true;
      cf.beams.forEach((beam, i) => {
        beam.threads.visible = beam.spill.visible = beam.outer.visible = beam.inner.visible = beamOn[i];
        if (!beamOn[i]) return;
        beam.outer.material.color.setHex(colors[i]).multiplyScalar(1.7);
        beam.threads.material.uniforms.tick.value=clock+i*.26;
        beam.threads.material.uniforms.tint.value.setHex(colors[i]);
        beam.spill.color.setHex(colors[i]);
        beam.spill.intensity = 2.04 + Math.sin(clock*11+i)*.49;
        beam.wobble = 1 + Math.sin(clock*17+i*2)*.11;
      });
      cf.ring.visible = ringOn;
      cf.ring.position.copy(centre);
      cf.ringMat.color.copy(color).multiplyScalar(1.12);
      cf.glow.material.color.copy(color);
      const pulse = 1 + Math.sin(clock * 10) * 0.12;
      cf.big.visible = cf.small.visible = ringOn;
      cf.big.rotation.z = clock * 1.84;
      cf.small.rotation.set(0.5, 0, -clock * 3);
      cf.ring.scale.setScalar(ringOn ? pulse : 0.55);
      cf.glow.scale.set(1.37 * pulse, 1.37 * pulse, 1);
      if (ringOn && !this.calm.matches && this.time - this.clashSparkAt > 0.092) {
        this.clashSparkAt = this.time;
        this.spawn3DBurst(centre, color, 5, { speed: 1.38, life: 0.63, size: 0.092, gravity: 1.65 });
      }
    }

    knockWand(wiz, dt) {
      const k = Math.min(1, dt / 0.85);
      this.homeWand(wiz);
      wiz.wand.position.y += Math.sin(k * Math.PI) * 1.54 - .48 * k;
      wiz.wand.position.z -= 1.64 * k;
      wiz.wand.rotation.set(Math.min(dt, 0.85) * 15, -Math.PI / 2, 0);
    }

    homeWand(wiz) {
      root.AcademyActors.seatWand(wiz);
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
          const lane = this.lane(i,spell), other = game.fighters[1-i];
          if (other.guardUntil > game.time && root.MagicElements.relation(f.shot.move,"wood") !== "pierce")
            lane.to.x = -sign * FX.SHIELD_FRONT;
          this.drawSpell(set, spell, lane, 0, progress, 1);
        } else if (f.guardUntil) {
          this.drawShield(set, sign * FX.SHIELD_X, smooth(age/95), 1-smooth(age/260), smooth((f.guardUntil-game.time)/200));
        }
        const lift = smooth(age/65) * (1-smooth((age-135)/210));
        const recoil = reduced ? 0 : (f.power >= 3 ? 1 : .58) * smooth((hit+22)/85) * (1-smooth((hit-65)/285));
        wiz.pose = { lift, kick: recoil, lean: .26*recoil - .1*lift, shake: 0 };
        wiz.group.position.x = sign * (3.45 + .52*recoil - (reduced || wiz.human ? 0 : .16*lift));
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
          else if (e.spell === "patronum" && dt < 0.75)
            root.AcademyArcana.wave(set,s ? 3.45 : -3.45,dt/.75,this.calm.matches ? 0 : this.time);
        }
        const locked = plan.clash && t >= FX.CAST + FX.LOCK && (spec.clash?.endT == null || t < spec.clash.endT);
        wiz.pose = { lift, lean, kick: -lean/.42, shake: locked ? 0.05 : 0 };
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
      set.shot = null;
      root.AcademyArcana.pillars(set,x,FX.FLOOR,k);
    }

    fireEvent(e, plan) {
      const color = id => this.fxColors[id === "clash" ? plan.moves[0] : id] || new T.Color(0xffe49e);
      const flash = (at, c, power) => {
        this.spellLight.color.copy(c);
        this.spellLight.position.copy(at).add(new T.Vector3(0, 0.6, 1));
        this.spellLight.intensity = Math.max(this.spellLight.intensity, power);
      };
      if (e.kind === "hit") {
        const at = new T.Vector3(e.side ? 3.45 : -3.45, 1.96, 0);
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
        wiz.chargeOn = wiz.drawing = false;
        wiz.rise = 0;
        wiz.won = false;
        wiz.finish = null;
        wiz.pose = { lift: 0, lean: 0, shake: 0 };
        this.homeWand(wiz);
      }
    }

    finishMatch(winner, me=0) {
      for (const [i,wiz] of [this.wiz1,this.wiz2].entries()) {
        if (wiz.finish !== null) continue;
        wiz.finish = this.time;
        wiz.won = winner === (i ? 1-me : me);
        wiz.chargeOn = wiz.drawing = false;
        wiz.pose = { lift:0, lean:0, shake:0 };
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
      const caster = (side ? this.wiz2 : this.wiz1).group;
      const v = new T.Vector3(caster.position.x+(side?1:-1)*.61*caster.scale.y,
        caster.position.y+2.87*caster.scale.y,0).project(this.camera);
      const r=this.region;
      return { x: ((v.x + 1) / 2-r.x)/r.w, y: ((1 - v.y) / 2-r.y)/r.h };
    }

    resize() {
      const rect = this.canvas.parentElement?.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      // Keep a Retina or 4K display from multiplying the full-screen GPU workload.
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1.28), 1.8, Math.sqrt(4500000 / (w * h)));
      this.renderer.setDrawingBufferSize(w, h, dpr);
      this.camera.aspect = w / h;
      root.MagicObservatory.layout(this);
      if (this.cameraMode === "gallery") {
        this.camLook.copy(this.targetCamLook);
        this.camPos.copy(this.targetCamPos);
      }
    }

    step(dt) {
      this.time += dt;
      this.ambientBoost = Math.max(0, this.ambientBoost - dt * .38);
      this.hemi.intensity = 1.2 + this.ambientBoost * .56;
      this.spellLight.intensity *= Math.exp(-dt * 5.4);
      this.shake *= Math.exp(-dt * 7.8);
      const t = this.calm.matches ? 0 : this.time;
      this.drift.copy(this.targetCamPos);
      this.drift.x += Math.sin(t * .28) * .026;
      this.drift.y += Math.cos(t * .22) * .014;
      this.camPos.lerp(this.drift, 1-Math.exp(-dt * 5.8));
      this.camLook.lerp(this.targetCamLook, 1-Math.exp(-dt * 6));
      this.camera.position.copy(this.camPos);
      if (this.shake > .001 && !this.calm.matches) {
        const kick = Math.min(.08, this.shake * .48);
        this.camera.position.x += Math.sin(t * 34) * kick * .47;
        this.camera.position.y += Math.cos(t * 26) * kick;
      }
      this.camera.lookAt(this.camLook);
      for (const c of this.candles) {
        const flick = Math.sin(t * 2.1 + c.phase) * .026;
        const size = c.haloSize * (1 + flick) + this.ambientBoost * .34;
        c.halo.scale.set(size, size, 1);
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
          const target = c.open > 0 ? -1.91 : c.hovered ? -.38 : 0;
          c.lidPivot.rotation.x += (target - c.lidPivot.rotation.x) * Math.min(1, dt * 8);
        });
      }

      // Practice 3D prop animation
      if (this.practiceGroup.visible) {
        this.stepPracticeShot(dt);
        this.animatePracticeProp(dt);
      }

      root.MagicObservatory.step(this,dt);
      this.alignSpellTips();
      this.filaments ||= root.AstralInk.ambience(this);
      this.filaments();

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

      this.stepEmbers(dt);
      this.lens.render(this.scene, this.camera);
    }

    stepTrials(dt) {
      const tw = this.trialWand;
      if (tw) {
        tw.t += dt;
        const m = tw.mesh;
        const lift = new T.Vector3(tw.home.x, tw.home.y + 1.006, tw.home.z + 0.25);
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
      if (this.propTriggered) this.propAnimT += dt;
      this.practiceRig.animate(this.activePropId, this.propTriggered ? this.propAnimT : -1);
      if (this.propAnimT > 2.36) this.propTriggered = false;
    }
  }

  root.MagicWorld3D = MagicWorld3D;
})(typeof window !== "undefined" ? window : globalThis);
