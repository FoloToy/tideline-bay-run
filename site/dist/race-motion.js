/* What the physics does not say: suspension, tyres, plumes, sparks and the camera operator.
   All of it is cosmetic and follows interpolated race time, so pausing freezes every droplet. */
window.BayMotion = (() => {
  'use strict';
  const T = THREE, clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt), smooth = (a, b, x) => {const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t);};
  const wobble = (t, k) => Math.sin(t * 11.3 + k) * .5 + Math.sin(t * 23.7 + k * 2.1) * .3 + Math.sin(t * 41.9 + k * 3.7) * .2;

  /* ---------- chassis ---------- */

  // Damped springs carry roll, pitch and ride height; each wheel keeps the road while the body moves over it.
  class Chassis {
    constructor(seed = 0) {this.seed = seed; this.reset();}
    reset() {
      Object.assign(this, {roll: 0, rollV: 0, pitch: 0, pitchV: 0, heave: 0, heaveV: 0, yaw: 0, yawV: 0, slip: 0, steer: 0, spin: 0, speed: null, brake: 0, gas: 0, knock: 0, side: 0, grit: 0, accel: 0});
    }
    spring(name, target, stiff, damp, dt) {
      const v = name + 'V';
      for (let left = dt; left > 1e-6; left -= .008) {const h = Math.min(left, .008); this[v] += ((target - this[name]) * stiff * stiff - this[v] * 2 * damp * stiff) * h; this[name] += this[v] * h;}
    }
    step(car, dt, bend, time) {
      if (this.speed === null) {this.speed = car.speed; this.side = car.lateralSpeed || 0;}
      if (dt <= 0) return;
      const raw = clamp((car.speed - this.speed) / dt, -34, 34); this.speed = car.speed;
      this.accel += (raw - this.accel) * ease(14, dt);
      const lateral = car.lateralSpeed || 0, swerve = clamp((lateral - this.side) / dt, -60, 60); this.side = lateral;
      const pull = clamp(car.speed * car.speed * bend, -34, 34) - swerve * .35, fast = Math.min(1, car.speed / 44), edge = car.edgeLoad || 0;
      if ((car.impact || 0) > this.knock + .03) {
        const hit = car.impact - this.knock;
        this.rollV += (car.impactSide || 0) * hit * 2.6; this.yawV += -(car.impactSide || 0) * hit * 2.4 + (car.impactFore || 0) * hit * (this.seed % 2 ? .8 : -.8); this.pitchV += (car.impactFore || 0) * hit * 2.4; this.heaveV += hit * .55;
      }
      this.knock = car.impact || 0;
      this.spring('roll', clamp(pull * .00115, -.034, .034), 17, .42, dt);
      this.spring('pitch', clamp(this.accel * .0016, -.026, .020), 15, .45, dt);
      this.spring('heave', -.012 * fast * fast, 22, .4, dt);
      this.heaveV += wobble(time * (.6 + fast), this.seed * 7.1) * fast * dt * (.55 + edge * 9);
      this.rollV += wobble(time * 1.3, this.seed * 3.3 + 9) * edge * fast * dt * 7;
      const stun = car.stun > 0 ? Math.sin(time * 9 + this.seed) * Math.min(1, car.stun) * .34 : 0;
      this.slip += (clamp(pull * .0021 + (car.steer || 0) * .035 * fast, -.10, .10) - this.slip) * ease(5, dt);
      this.spring('yaw', -Math.atan2(lateral, Math.max(9, car.speed)) * .95 + (Math.abs(this.slip) > .001 ? this.slip * .8 : 0) + stun, 13, .62, dt);
      const lock = -(car.steer || 0) * .20 + bend * 3.1 - this.slip * 1.1;
      this.steer += (clamp(lock, -.34, .34) - this.steer) * ease(16, dt);
      this.brake += (smooth(1.2, 5, -this.accel) - this.brake) * ease(18, dt);
      this.gas += (smooth(-.5, 4, this.accel) - this.gas) * ease(9, dt);
      this.spin = (this.spin + car.speed * dt) % 1e4;
    }
    pose(mesh, frame, slope) {
      mesh.position.set(frame.x, frame.y + .004 + this.heave, frame.z);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.set(Math.atan(slope) + this.pitch, frame.heading + this.yaw, this.roll);
      const wheels = mesh.userData.wheels;
      if (!wheels) return;
      const quick = this.speed > 11, haste = smooth(7, 26, this.speed), veil = mesh.userData.spec?.materials?.whirl;
      if (veil) veil.opacity = haste;
      for (const w of wheels) {
        const front = w.axle === 0, x = w.x ??= w.mesh.position.x, y = w.y ??= w.mesh.position.y, z = w.z ??= w.mesh.position.z;
        // Undo the body's lean at each hub so tyres stay planted.
        w.mesh.position.y = y - this.heave - x * Math.sin(this.roll) + z * Math.sin(this.pitch);
        w.mesh.rotation.set((w.side < 0 ? 1 : -1) * this.spin / w.radius * (quick ? .37 : 1), w.base + (front ? this.steer : 0) , 0);
        const mats = mesh.userData.spec?.materials;
        w.blur ??= w.mesh.children.find((m) => m.name === 'whirl') || null; if (w.blur) w.blur.visible = haste > .02;
        if (mats && w.quick !== quick) {w.quick = quick; w.mesh.traverse((m) => {if (m.name === 'tyre') m.material = quick ? mats.smear : mats.tyre;});}
      }
    }
  }

  /* ---------- spray, sparks and shards ---------- */

  const rand = () => Math.random() - .5;
  class Plumes {
    constructor(storm) {
      this.S = storm; this.ring = storm.spray(2600, 1600, 500); this.last = null; this.scene = new T.Scene(); this.scene.add(this.ring.mesh); this.uniforms = this.ring.uniforms; this.debt = []; this.hits = [];
      const g = new T.BufferGeometry();
      // A splinter with a torn edge and some thickness.
      const rim = [[-.5, -.18], [-.12, -.30], [.5, -.10], [.34, .16], [.05, .10], [-.22, .30]], at = [];
      for (let k = 1; k < 5; k++) at.push(rim[0][0], .5, rim[0][1], rim[k + 1][0], .5, rim[k + 1][1], rim[k][0], .5, rim[k][1], rim[0][0], -.5, rim[0][1], rim[k][0], -.5, rim[k][1], rim[k + 1][0], -.5, rim[k + 1][1]);
      rim.forEach(([x, z], k) => {const [u, w] = rim[(k + 1) % 6]; at.push(x, -.5, z, x, .5, z, u, .5, w, x, -.5, z, u, .5, w, u, -.5, w);});
      g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.computeVertexNormals();
      this.shards = new T.InstancedMesh(g, storm.relight(new T.MeshStandardMaterial({color: 0xffffff, roughness: .34, metalness: .2, side: T.DoubleSide})), 64);
      this.shards.setColorAt(0, new T.Color(0x15181c));
      this.shards.frustumCulled = false; this.shards.name = '碎片'; this.chips = Array.from({length: 64}, () => ({born: -9, p: new T.Vector3(), v: new T.Vector3(), s: new T.Vector3(), q: 0})); this.chip = 0;
      this.dummy = new T.Object3D();
    }
    reset() {this.ring.reset(); this.last = null; this.debt = []; this.hits = []; for (const c of this.chips) c.born = -9;}
    // Basis of a car: f forward, r right, at metres from its centre.
    update(time, cars, vehicles, count, focus, density = 1) {
      if (this.last === null || time < this.last) {if (this.last !== null) this.ring.reset(); this.last = time;}
      const dt = Math.min(.1, time - this.last); this.last = time;
      if (dt > 0) cars.forEach((car, i) => this.car(time, dt, car, i, vehicles[i], count, focus, density));
      this.ring.flush(); this.fly(time);
    }
    car(time, dt, car, i, mesh, count, focus, density) {
      if (!mesh || car.finishTime != null && car.speed < 1) return;
      const h = mesh.rotation.y, fx = -Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h), v = car.speed, own = i < count, p = mesh.position, ring = this.ring;
      const hits = this.hits[i] ||= {impact: 0, stun: 0, scrape: 0}, away = focus ? Math.hypot(p.x - focus.x, p.z - focus.z) : 0, thin = density * (away > 95 ? .35 : away > 50 ? .7 : 1);
      const put = (along, side, up, va, vs, vu, life, kind, size, back = Math.random() * dt) =>
        ring.emit(time - back, p.x + fx * (along - v * back) + rx * side, p.y + up, p.z + fz * (along - v * back) + rz * side, fx * va + rx * vs, vu, fz * va + rz * vs, life, kind, size, i);
      const wheels = mesh.userData.wheels, f = wheels?.[0], r = wheels?.[2], ft = Math.abs(f?.x ?? f?.mesh.position.x ?? .7), rt = Math.abs(r?.x ?? r?.mesh.position.x ?? .74), fz0 = -(f?.z ?? f?.mesh.position.z ?? -1.45), rz0 = -(r?.z ?? r?.mesh.position.z ?? 1.45);
      const push = smooth(6, 42, v), debt = this.debt[i] ||= {mist: 0, sheet: 0, fine: 0, fan: 0};
      debt.mist += dt * 118 * push * thin * (own ? .8 : 1); debt.fan += dt * 100 * push * thin * (away > 60 ? 0 : 1); debt.sheet += dt * 130 * push * thin * (away > 60 ? 0 : 1); debt.fine += dt * 80 * push * thin * (away > 60 ? 0 : 1);
      while (debt.mist >= 1) {
        debt.mist--;
        const pick = Math.random();
        if (pick < .62) {const s = Math.random() < .5 ? -1 : 1; put(rz0 - .35 - Math.random() * .3, s * (rt + rand() * .26), .22 + Math.random() * .5, v * (.50 + .16 * rand()), s * (own ? 1.5 : .5) + rand() * 1.5, 2.3 + Math.random() * 3.1 * push, 1.5 + Math.random() * 1.2, 0, .40 + .32 * Math.random());}
        else if (pick < .84) put(rz0 - 1.05, rand() * .9, .28 + Math.random() * .2, v * (.42 + .16 * rand()), rand() * 1.8, 3.2 + Math.random() * 3.2 * push, 1.7 + Math.random() * 1.1, 0, .46 + .3 * Math.random());
        else {const s = Math.random() < .5 ? -1 : 1; put(fz0 - .4, s * (ft + .1), .15, v * (.62 + .1 * rand()), s * (1.8 + Math.random() * 1.6), 1. + Math.random() * 1.4, .9 + Math.random() * .6, 0, .24 + .16 * Math.random());}
      }
      // White water peels off both shoulders of every tyre before it breaks into mist.
      while (debt.fan >= 1) {
        debt.fan--;
        const s = Math.random() < .5 ? -1 : 1, rear = Math.random() < .55, out = Math.random();
        put((rear ? rz0 - .22 : fz0 - .05) - Math.random() * .25, s * ((rear ? rt : ft) + .06 + .1 * Math.random()), .05 + .10 * Math.random(), v * (rear ? .50 + .22 * Math.random() : .74 + .16 * Math.random()), s * (rear ? .5 + 2.2 * out : 1.6 + 3.2 * out), rear ? 1.8 + 3.6 * Math.random() * push : .7 + 1.9 * Math.random(), .22 + .26 * Math.random(), 4, rear ? .24 + .30 * Math.random() : .17 + .18 * Math.random());
      }
      while (debt.sheet >= 1) {
        debt.sheet--;
        const s = Math.random() < .5 ? -1 : 1, rear = Math.random() < .5;
        put(rear ? rz0 - .28 : fz0 - .12, s * ((rear ? rt : ft) + .10 + Math.random() * .12), .05 + Math.random() * .08, v * (.78 + .14 * rand()), s * (2.2 + 3.4 * Math.random()), 1.2 + 2.6 * Math.random(), .26 + .3 * Math.random(), 1, .010 + .016 * Math.random());
      }
      while (debt.fine >= 1) {
        debt.fine--;
        const s = Math.random() < .5 ? -1 : 1;
        put(rz0 - .32, s * (rt + rand() * .3), .35 + Math.random() * .4, v * (.60 + .3 * rand()), rand() * 1.6, 2.6 + 3.2 * Math.random(), .4 + .35 * Math.random(), 1, .007 + .010 * Math.random());
      }
      if ((car.edgeLoad || 0) > .45 && v > 9) for (let k = dt * 46 * car.edgeLoad * thin; k > Math.random(); k--) {
        const s = Math.sign(car.lane) || 1; put(rz0 - .3, s * rt, .1, v * .6, s * rand() * 2, 1 + 2 * Math.random(), .8 + .5 * Math.random(), 3, .16 + .12 * Math.random());
      }
      const impact = car.impact || 0;
      if (impact > hits.impact + .04 && car.impactFore !== undefined) {
        const side = -(car.impactSide || 0), fore = -(car.impactFore || 0), power = clamp((impact - hits.impact) * 1.6, .25, 1.4), n = Math.round(46 * power * density);
        const along = fore * 2.2, off = side * .9;
        for (let k = 0; k < n; k++) put(along + (side ? rand() * 2.6 : 0), off + (fore ? rand() * 1.4 : 0), .18 + Math.random() * .4, v * (.74 + .3 * rand()) + fore * 2, side * (1 + 5 * Math.random()) + rand() * 5, .6 + 4.2 * Math.random(), .28 + .55 * Math.random(), 2, .007 + .008 * Math.random(), 0);
        for (let k = 0; k < n * .45; k++) put(along + rand() * (side ? 2.4 : .4), off, .2 + .3 * Math.random(), v * (.66 + .2 * rand()), side * (2 + 3 * Math.random()) + rand() * 2, 1.5 + 2.6 * Math.random(), .7 + .7 * Math.random(), 0, .22 + .18 * Math.random(), 0);
        for (let k = 0; k < 40 * power; k++) put(along + rand() * (side ? 2.2 : .4), off, .3 + .4 * Math.random(), v * (.8 + .3 * rand()), side * (2 + 4 * Math.random()) + rand() * 4, 1.5 + 3.5 * Math.random(), .4 + .4 * Math.random(), 1, .008 + .012 * Math.random(), 0);
        if (power > .4) for (let k = 0; k < 11 * power; k++) this.shard(mesh.userData.paint, time, p.x + fx * along + rx * off, p.y + .4, p.z + fz * along + rz * off, fx * v * .8 + rx * side * 3 + rand() * 5, 2 + 3 * Math.random(), fz * v * .8 + rz * side * 3 + rand() * 5);
      }
      hits.impact = impact;
      if (car.stun > 0 && !(hits.stun > 0)) for (let k = 0; k < 60; k++) put(2.2, rand() * 1.4, .3 + Math.random() * .5, v * .6 + rand() * 8, rand() * 8, 1 + 5 * Math.random(), .4 + .6 * Math.random(), k % 3 ? 2 : 0, k % 3 ? .009 : .3, 0);
      hits.stun = car.stun || 0;
      // The plank kisses the road over crests and kerbs; under boost it trails sparks.
      const scrape = v > 36 && (car.boost > 0 || (car.edgeLoad || 0) > .5) ? 1 : 0;
      if (scrape) for (let k = dt * (car.boost > 0 ? 95 : 60) * density; k > Math.random(); k--) put(rz0 - .6, rand() * .5, .05, v * (.70 + .2 * rand()), rand() * 2.4, .8 + 2.4 * Math.random(), .3 + .45 * Math.random(), 2, .006 + .006 * Math.random());
    }
    // Half of what comes off is bare carbon, half still wears the car's paint.
    shard(paint, time, x, y, z, vx, vy, vz) {
      const n = this.chip++ % this.chips.length, c = this.chips[n], long = .05 + Math.random() ** 2 * .17; c.born = time; c.p.set(x, y, z); c.v.set(vx, vy, vz); c.q = Math.random() * 9; c.s.set(long, .006 + Math.random() * .010, long * (.35 + Math.random() * .5));
      this.shards.setColorAt(n, this.tone ||= new T.Color()); this.tone.set(paint && n % 2 ? paint : n % 3 ? 0x14171b : 0x3a4048); this.shards.setColorAt(n, this.tone); this.shards.instanceColor.needsUpdate = true;
    }
    fly(time) {
      const d = this.dummy; let any = false;
      this.chips.forEach((c, i) => {
        const t = time - c.born;
        if (t < 0 || t > 2.4) d.scale.setScalar(0);
        else {
          any = true;
          const slow = (1 - Math.exp(-1.6 * t)) / 1.6, fall = c.v.y * t - 4.9 * t * t, down = fall < -c.p.y * 0 - .36, y = down ? -.36 : fall;
          d.position.set(c.p.x + c.v.x * slow, c.p.y + y, c.p.z + c.v.z * slow); d.rotation.set(down ? 0 : c.q + t * 11, c.q + t * (down ? 0 : 7), down ? 0 : t * 9); d.scale.copy(c.s).multiplyScalar(t > 2 ? (2.4 - t) / .4 : 1);
        }
        d.updateMatrix(); this.shards.setMatrixAt(i, d.matrix);
      });
      this.shards.visible = any; this.shards.instanceMatrix.needsUpdate = true;
    }
  }

  return {Chassis, Plumes, clamp, ease, smooth, wobble};
})();
