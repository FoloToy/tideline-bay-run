(function (root) {
  "use strict";

  // In generating order. Two places ahead is the element this one overcomes.
  const elements = [
    { id: "wood", name: { zh: "木", en: "Wood" }, color: "#7fe3a8", spell: "protego" },
    { id: "fire", name: { zh: "火", en: "Fire" }, color: "#ff8c74", spell: "expelliarmus" },
    { id: "earth", name: { zh: "土", en: "Earth" }, color: "#e6b477", spell: "terra" },
    { id: "metal", name: { zh: "金", en: "Metal" }, color: "#e3e7f6", spell: "stupefy" },
    { id: "water", name: { zh: "水", en: "Water" }, color: "#7ccfff", spell: "patronum" }
  ];
  const byId = Object.fromEntries(elements.map(e => [e.id, e]));
  const bySpell = Object.fromEntries(elements.map(e => [e.spell, e]));
  const next = (id, steps = 1) => elements[(elements.indexOf(byId[id]) + steps) % elements.length].id;
  const HP = 8;
  const LIMIT = 20;
  // Starshield (wood) is the one defensive spell: it never strikes, and it soaks a neutral spell.
  const SHIELD = "wood";
  // The same spell on both sides locks into a clash: both wave to push the halo across.
  const CLASH_MS = 4000;
  const CLASH_DAMAGE = 2;
  const CLASH_DECISIVE = 12;
  const CLASH_RATE = 12;

  function initial(houses) {
    return { status: "playing", houses, hp: [HP, HP], ready: [false, false], round: 1, last: null, clash: null, winner: -1 };
  }

  // Damage `move` deals to the other caster before the chain bonus.
  function strike(move, foe) {
    if (next(move, 2) === foe) return 3;
    if (move === foe || next(foe, 2) === move || move === SHIELD || foe === SHIELD) return 0;
    return 1;
  }

  // How a pair plays out on screen; damage still comes from strike().
  function relation(move, foe) {
    if (move === foe) return "clash";
    if (next(move, 2) === foe) return move === SHIELD ? "reflect" : foe === SHIELD ? "pierce" : "counter";
    if (next(foe, 2) === move) return foe === SHIELD ? "reflected" : move === SHIELD ? "pierced" : "countered";
    if (move === SHIELD) return "block";
    if (foe === SHIELD) return "blocked";
    return "trade";
  }

  function finish(state, moves, damage, power) {
    const boosted = moves.map((move, seat) => damage[seat] > 0 && !!state.last && next(state.last.moves[seat]) === move);
    damage = damage.map((n, seat) => n + (boosted[seat] ? 1 : 0));
    const hp = state.hp.map((n, seat) => Math.max(0, n - damage[1 - seat]));
    const finished = hp.includes(0) || state.round >= LIMIT;
    const winner = finished && hp[0] !== hp[1] ? (hp[0] > hp[1] ? 0 : 1) : -1;
    return { ...state, hp, ready: [false, false], clash: null, status: finished ? "finished" : "playing", winner,
      round: state.round + (finished ? 0 : 1),
      last: { round: state.round, moves: [...moves], damage, boosted, clash: !!power, power: power ? [...power] : [0, 0] } };
  }

  // Both moves are revealed together. A matching pair opens a clash instead of a result.
  function resolve(state, moves) {
    if (moves[0] === moves[1]) {
      return { ...state, ready: [false, false], clash: { round: state.round, moves: [...moves], power: [0, 0], remainingMs: CLASH_MS } };
    }
    return finish(state, moves, moves.map((move, seat) => strike(move, moves[1 - seat])), null);
  }

  // The side that pushed the halo further wins the clash; an even push is a draw.
  function settleClash(state, power) {
    const damage = [0, 0];
    if (power[0] !== power[1]) damage[power[0] > power[1] ? 0 : 1] = CLASH_DAMAGE;
    return finish(state, state.clash.moves, damage, power);
  }

  // Commit the computer's spell at the beginning of the round, using public history only.
  function aiMove(rival, state, random = Math.random) {
    if (rival === "dummy") return elements[(state.round - 1) % elements.length].id;
    if (state.last && random() < 0.72) {
      return rival === "graves" ? next(state.last.moves[0], 4) : next(state.last.moves[1]);
    }
    return elements[Math.floor(random() * elements.length)].id;
  }

  // Clash pushes per second for each academy rival.
  const AI_PUSH = { dummy: 3.6, sebastian: 5.4, graves: 6.8 };

  root.MagicElements = Object.freeze({ elements, byId, bySpell, next, HP, LIMIT, SHIELD, CLASH_MS, CLASH_DAMAGE, CLASH_DECISIVE, CLASH_RATE, AI_PUSH,
    initial, strike, relation, resolve, settleClash, aiMove });
})(typeof window !== "undefined" ? window : globalThis);
