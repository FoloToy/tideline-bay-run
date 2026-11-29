/* The road, shoulders and scenery are generated from the same closed centreline. */
window.BayCircuit = (() => {
  'use strict';

  const TAU = Math.PI * 2;
  const HALF_WIDTH = 7.25;
  const CONTROL_POINTS = [
    [60, 65], [60, 34], [60, -3], [62, -36], [73, -63], [63, -93],
    [37, -108], [6, -106], [-21, -88], [-49, -88], [-78, -75],
    [-91, -49], [-78, -23], [-47, -9], [-36, 15], [-47, 39],
    [-73, 56], [-76, 79], [-50, 99], [-19, 92], [10, 86],
    [37, 100], [56, 91]
  ];

  function create() {
    const curve = new THREE.CatmullRomCurve3(
      CONTROL_POINTS.map(([x,z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal'
    );
    curve.arcLengthDivisions = 6000;
    const length = curve.getLength();
    const samples = 2048;
    const centers = Array.from({ length: samples }, (_, i) => {
      const t = i / samples;
      const p = curve.getPointAt(t);
      const dir = curve.getTangentAt(t);
      const hill = Math.max(0, Math.cos(TAU * (t - 0.47)));
      const y = 2.4 + 5.3 * hill * hill + 0.65 * Math.sin(TAU * t * 2);
      return { x:p.x, y, z:p.z, nx:-dir.z, nz:dir.x };
    });

    function sample(distance, lateral = 0) {
      const phase = ((distance % length + length) % length) * samples / length;
      const index = Math.floor(phase) % samples;
      const t = phase - Math.floor(phase);
      const a = centers[index], b = centers[(index + 1) % samples];
      let nx = a.nx + (b.nx - a.nx) * t, nz = a.nz + (b.nz - a.nz) * t;
      const inv = 1 / Math.hypot(nx, nz);
      nx *= inv;
      nz *= inv;
      return {
        x: a.x + (b.x - a.x) * t + nx * lateral,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t + nz * lateral,
        heading: Math.atan2(-nz, nx)
      };
    }

    const mapPoints = Array.from({ length: 160 }, (_,i) => {
      const { x,z } = sample(i * length / 160);
      return { x,z };
    });

    return { length, halfWidth: HALF_WIDTH, sample, mapPoints };
  }

  return { create };
})();
