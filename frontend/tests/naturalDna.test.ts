import { PROFILES, buildModel, fileToDna, dnaToFile, measure, naiveDna, basesToString } from "../lib/naturalDna.ts";

let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.error("FAIL", m); } };

let seed = 7;
const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8 & 255;
const text = new TextEncoder().encode("The quick brown fox jumps over the lazy dog. ".repeat(900));
const rand = Uint8Array.from({ length: 20000 }, rnd);

for (const p of PROFILES) {
  const m = buildModel(p);
  for (const [name, data] of [["text", text], ["random", rand], ["tiny", Uint8Array.of(1)], ["empty", new Uint8Array(0)], ["zeros", new Uint8Array(5000)]] as const) {
    const { bases } = fileToDna(data, "k1", p);
    const back = dnaToFile(bases, "k1", p);
    ok(back.length === data.length && back.every((v, i) => v === data[i]), `${p.id}/${name} roundtrip`);
    if (data.length >= 5000) {
      const me = measure(bases, m);
      ok(Math.abs(me.gc - p.gc) < 0.02, `${p.id}/${name} gc ${me.gc.toFixed(3)} vs ${p.gc}`);
      ok(me.maxRun <= 5 + 0 || me.maxRun <= 7, `${p.id}/${name} run ${me.maxRun}`);
      if (name === "text") console.log(p.id, "gc", me.gc.toFixed(3), "cpgOE", me.cpgOE.toFixed(2), "run", me.maxRun, "kl3", me.kl3.toFixed(4), "asym", me.asym.toFixed(4), "H", m.entropy.toFixed(3), "bases/byte", (bases.length / data.length).toFixed(3));
    }
  }
}
const naive = measure(naiveDna(text), buildModel(PROFILES[0]));
console.log("naive text gc", naive.gc.toFixed(3), "kl3", naive.kl3.toFixed(3), "run", naive.maxRun);
let threw = false;
try { dnaToFile(fileToDna(text, "k1", PROFILES[0]).bases, "wrong", PROFILES[0]); } catch { threw = true; }
ok(threw, "wrong key rejected");
console.log(basesToString(fileToDna(text, "k1", PROFILES[0]).bases, 0, 80));
console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
