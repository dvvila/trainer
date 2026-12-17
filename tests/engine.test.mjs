import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Engine = require("../engine.js");

function approx(actual, expected, eps = 1e-6, msg = "") {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${msg ? msg + ": " : ""}expected ${actual} to be within ${eps} of ${expected}`
  );
}

describe("AthleticEngineV3 — Constants & Rank Ladder", () => {
  it("exposes V3 defaults and weights", () => {
    assert.equal(Engine.DEFAULTS.age, 32);
    assert.equal(Engine.DEFAULTS.heightCm, 174);
    assert.equal(Engine.DEFAULTS.restingHr, 58);
    assert.equal(Engine.DEFAULTS.confirmed5sPeakHr, 191);

    assert.deepEqual(Engine.WEIGHTS.pillars, { strength: 0.40, conditioning: 0.45, bodyComp: 0.15 });
    assert.deepEqual(Engine.WEIGHTS.conditioning, { aerobic: 22, anaerobic: 18, hrr60: 5, total: 45 });
  });

  it("enforces strict ascending 7-tier rank ordering with Elite II as max tier", () => {
    const names = Engine.RANK_LADDER.map(r => r.name);
    assert.deepEqual(names, [
      "Untrained",
      "Foundation I",
      "Foundation II",
      "Athlete I",
      "Athlete II",
      "Elite I",
      "Elite II"
    ]);
    for (let i = 1; i < Engine.RANK_LADDER.length; i++) {
      assert.ok(Engine.RANK_LADDER[i].threshold > Engine.RANK_LADDER[i - 1].threshold);
      assert.equal(Engine.RANK_LADDER[i].order, i);
    }
    assert.equal(Engine.RANK_LADDER[Engine.RANK_LADDER.length - 1].name, "Elite II");
    assert.equal(Engine.RANK_LADDER[Engine.RANK_LADDER.length - 1].threshold, 93);
    assert.equal(Engine.RANK_LADDER[Engine.RANK_LADDER.length - 1].minPillar, 78);
  });
});

describe("AthleticEngineV3 — HR_max & 5s Peak Filter", () => {
  it("uses confirmed 5s peak HR (191) over Tanaka (186) at age 32", () => {
    const info = Engine.computeHrMax(32, 191);
    assert.equal(info.tanaka, 186);
    assert.equal(info.hrMax, 191);
    assert.equal(info.overridden, true);
  });

  it("falls back to Tanaka when confirmed peak is lower or null", () => {
    const lower = Engine.computeHrMax(32, 180);
    assert.equal(lower.hrMax, 186);
    assert.equal(lower.overridden, false);

    const cleared = Engine.computeHrMax(32, null);
    assert.equal(cleared.hrMax, 186);
    assert.equal(cleared.overridden, false);
  });

  it("updates confirmed peak HR only if higher and sustained >= 5 seconds", () => {
    assert.deepEqual(Engine.updateConfirmedPeakHr(191, 195, 4.9), { updated: false, value: 191 });
    assert.deepEqual(Engine.updateConfirmedPeakHr(191, 190, 10), { updated: false, value: 191 });
    assert.deepEqual(Engine.updateConfirmedPeakHr(191, 195, 5), { updated: true, value: 195 });
  });
});

describe("AthleticEngineV3 — Pillar 1: Relative Strength", () => {
  it("enforces strict 5–10 clean rep gate on e1RM", () => {
    assert.equal(Engine.computeE1RM(100, 4).valid, false);
    assert.equal(Engine.computeE1RM(100, 5).valid, true);
    approx(Engine.computeE1RM(100, 5).e1RM, 100 * (1 + 5 / 30));
    assert.equal(Engine.computeE1RM(100, 10).valid, true);
    approx(Engine.computeE1RM(100, 10).e1RM, 100 * (1 + 10 / 30));
    assert.equal(Engine.computeE1RM(100, 11).valid, false);
    assert.equal(Engine.computeE1RM(0, 8).valid, false);
  });

  it("scores Flat Dumbbell Bench Press on V3 scale 0.45 -> 1.38", () => {
    const bw = 80;
    // e1RM = 0.45 * 80 = 36 -> 30 kg x 6 = 36
    approx(Engine.evaluateBench({ totalLoadKg: 30, cleanReps: 6 }, bw).score, 0);
    // e1RM = 1.38 * 80 = 110.4 -> 92 kg x 6 = 110.4
    approx(Engine.evaluateBench({ totalLoadKg: 92, cleanReps: 6 }, bw).score, 100);
    // Clamped above ceiling
    approx(Engine.evaluateBench({ totalLoadKg: 120, cleanReps: 8 }, bw).score, 100);
  });

  it("scores Strict Pull-Ups on V3 scale 0.65 -> 1.65", () => {
    const bw = 80;
    // totalLoad = 80 + 30 = 110, 6 reps -> e1RM = 132 -> ratio = 1.65
    approx(Engine.evaluatePullUp({ addedWeightKg: 30, assistanceKg: 0, cleanReps: 6 }, bw).score, 100);
    // assisted: totalLoad = 80 - 36.6667 -> 43.3333 * 1.2 = 52 -> ratio = 0.65
    approx(Engine.evaluatePullUp({ addedWeightKg: 0, assistanceKg: 80 - 52 / 1.2, cleanReps: 6 }, bw).score, 0);
  });

  it("scores Trap Bar Deadlift (High Handles) on V3 scale 0.85 -> 2.15", () => {
    const bw = 80;
    // Floor: 0.85 * 80 = 68 e1RM
    approx(Engine.evaluateTrapBar({ totalLoadKg: 68 / 1.2, cleanReps: 6 }, bw).score, 0);
    // Midpoint: 1.50 * 80 = 120 e1RM -> 100 kg x 6 = 120
    const mid = Engine.evaluateTrapBar({ totalLoadKg: 100, cleanReps: 6 }, bw);
    assert.equal(mid.valid, true);
    approx(mid.ratio, 1.50);
    approx(mid.score, 50);
    // Ceiling: 2.15 * 80 = 172 e1RM -> 172 / 1.2 x 6
    approx(Engine.evaluateTrapBar({ totalLoadKg: 172 / 1.2, cleanReps: 6 }, bw).score, 100);
    // Rejects reps outside 5-10
    assert.equal(Engine.evaluateTrapBar({ totalLoadKg: 140, cleanReps: 3 }, bw).valid, false);
    assert.equal(Engine.evaluateTrapBar({ totalLoadKg: 100, cleanReps: 12 }, bw).valid, false);
  });

  it("scores BSS on V3 scale 0.25 -> 1.05, uses weaker leg, and applies -5 pt penalty when asymmetry > 10%", () => {
    const bw = 80;
    // 9 vs 10 reps: asymmetry = 1/10 = 10% (NOT > 10%, so NO penalty)
    const balanced = Engine.evaluateBSS({ totalLoadKg: 40, repsLeft: 9, repsRight: 10 }, bw);
    assert.equal(balanced.valid, true);
    assert.equal(balanced.repsMin, 9);
    approx(balanced.asymmetryPct, 10);
    assert.equal(balanced.asymmetryAlert, false);
    const expectedBaseBalanced = ((40 * 1.3 / 80 - 0.25) / (1.05 - 0.25)) * 100;
    approx(balanced.score, expectedBaseBalanced);

    // 8 vs 9 reps: asymmetry = 1/9 = 11.11% (> 10%, so -5 pts)
    const asym = Engine.evaluateBSS({ totalLoadKg: 40, repsLeft: 8, repsRight: 9 }, bw);
    assert.equal(asym.valid, true);
    assert.equal(asym.repsMin, 8);
    assert.ok(asym.asymmetryPct > 10);
    assert.equal(asym.asymmetryAlert, true);
    const expectedBaseAsym = ((40 * (1 + 8 / 30) / 80 - 0.25) / (1.05 - 0.25)) * 100;
    approx(asym.baseScore, expectedBaseAsym);
    approx(asym.score, expectedBaseAsym - 5);

    // Invalid if either leg is outside 5-10
    assert.equal(Engine.evaluateBSS({ totalLoadKg: 40, repsLeft: 4, repsRight: 8 }, bw).valid, false);
    assert.equal(Engine.evaluateBSS({ totalLoadKg: 40, repsLeft: 8, repsRight: 11 }, bw).valid, false);
  });
});

describe("AthleticEngineV3 — Pillar 2: Conditioning", () => {
  it("enforces 133–142 bpm HR window and HRR normalization on BikeErg (1.20 -> 2.60 W/kg)", () => {
    const bw = 80;
    const restingHr = 58;
    assert.equal(Engine.evaluateAerobic({ avgWatts: 160, avgHrTotal: 132 }, bw, restingHr).valid, false);
    assert.equal(Engine.evaluateAerobic({ avgWatts: 160, avgHrTotal: 143 }, bw, restingHr).valid, false);
    assert.equal(Engine.evaluateAerobic({ avgWatts: 160, avgHrTotal: 133 }, bw, restingHr).valid, true);
    assert.equal(Engine.evaluateAerobic({ avgWatts: 160, avgHrTotal: 142 }, bw, restingHr).valid, true);

    // At avg HR = 140, hrr_factor = 1.0
    const atRef = Engine.evaluateAerobic(
      { avgWatts: 152, avgHrTotal: 140, avgHrFirstHalf: 138, avgHrSecondHalf: 142 },
      bw,
      restingHr
    );
    approx(atRef.hrrFactor, 1);
    approx(atRef.ratio, 1.90); // midpoint of 1.20..2.60
    approx(atRef.score, 50);
    assert.equal(atRef.driftStable, true); // 4/138 = 2.9% < 5%

    // Ceiling 2.60 W/kg = 208 W at 80 kg
    approx(Engine.evaluateAerobic({ avgWatts: 208, avgHrTotal: 140 }, bw, restingHr).score, 100);
  });

  it("scores AirBike 3x2 min on V3 scale 2.20 -> 5.15 W/kg with Assault (1.00) and Echo (1.11)", () => {
    const bw = 80;
    // Assault: avg = 294 W -> 294 / 80 = 3.675 W/kg (exact midpoint of 2.20..5.15)
    const assault = Engine.evaluateAnaerobic({ model: "assault", wattsR1: 300, wattsR2: 294, wattsR3: 288 }, bw);
    assert.equal(assault.valid, true);
    approx(assault.avgWatts3, 294);
    approx(assault.score, 50);

    // Echo: k = 1.11 -> 300 * 1.11 / 80 = 4.1625 W/kg
    const echo = Engine.evaluateAnaerobic({ model: "echo", wattsR1: 300, wattsR2: 300, wattsR3: 300 }, bw);
    approx(echo.kModel, 1.11);
    approx(echo.ratio, 333 / 80);
    approx(echo.score, ((333 / 80 - 2.20) / (5.15 - 2.20)) * 100);

    // Partial 3-round input is invalid
    assert.equal(Engine.evaluateAnaerobic({ model: "assault", wattsR1: 300, wattsR2: 290, wattsR3: null }, bw).valid, false);

    // Legacy single avgWatts still supported
    const legacy = Engine.evaluateAnaerobic({ model: "assault", avgWatts: 412 }, bw); // 5.15 W/kg
    approx(legacy.score, 100);
  });

  it("enforces 85% HR_max effort gate (162 bpm for 191 max) and scores HRR-60s on 12 -> 48 bpm", () => {
    const hrMax = 191;
    const fail = Engine.evaluateHRR60({ peakHrR3: 161, hrAfter60s: 120 }, hrMax);
    assert.equal(fail.valid, false);
    assert.equal(fail.minEffortHr, 162);

    const passBoundary = Engine.evaluateHRR60({ peakHrR3: 162, hrAfter60s: 132 }, hrMax);
    assert.equal(passBoundary.valid, true);
    assert.equal(passBoundary.hrr60, 30); // midpoint of 12..48
    approx(passBoundary.score, 50);

    approx(Engine.evaluateHRR60({ peakHrR3: 180, hrAfter60s: 168 }, hrMax).score, 0);
    approx(Engine.evaluateHRR60({ peakHrR3: 180, hrAfter60s: 132 }, hrMax).score, 100);
  });

  it("uses 22% BikeErg / 18% AirBike / 5% HRR-60s conditioning weights", () => {
    const res = Engine.evaluateAll({
      config: { age: 32, heightCm: 174, restingHr: 58, confirmed5sPeakHr: 191 },
      body: { weight: 80, waist: 79.0 }, // WHtR <= 0.455 -> 100
      metrics: {
        aerobic: { avgWatts: 208, avgHrTotal: 140 }, // 100 pts (weight 22)
        anaerobic: { model: "assault", wattsR1: 176, wattsR2: 176, wattsR3: 176 }, // 0 pts (weight 18)
        hrr60: { peakHrR3: 180, hrAfter60s: 132 } // 100 pts (weight 5)
      }
    });
    // Expected conditioning = (22*100 + 18*0 + 5*100) / 45 = 2700 / 45 = 60
    approx(res.pillars.conditioning, 60);
    // Expected global = 0.40*0 + 0.45*60 + 0.15*100 = 27 + 15 = 42
    approx(res.globalScore, 42);
  });
});

describe("AthleticEngineV3 — Pillar 3: Body Composition", () => {
  it("scores WHtR from 0.560 (0) to <= 0.455 (100)", () => {
    const h = 174;
    approx(Engine.evaluateBodyComp(0.560 * h, h).score, 0);
    approx(Engine.evaluateBodyComp(0.455 * h, h).score, 100);
    approx(Engine.evaluateBodyComp(0.420 * h, h).score, 100); // capped at 100
    approx(Engine.evaluateBodyComp(0.5075 * h, h).score, 50);
  });
});

describe("AthleticEngineV3 — Weakest-Link Rule & Rank Promotion", () => {
  it("demotes when any pillar lags > 15 pts behind tier threshold (>= 60)", () => {
    // Global = 80 (qualifies for Athlete II, threshold 73, needs minPillar >= 58)
    // Strength = 48 -> meets Athlete I (min 45) but NOT Athlete II (min 58)
    const r = Engine.evaluateRank(80, 48, 95, 100);
    assert.equal(r.globalQualifyingRank.name, "Athlete II");
    assert.equal(r.achievedRank.name, "Athlete I");
    assert.ok(r.bottleneck);
    assert.equal(r.bottleneck.nextRank, "Athlete II");
    assert.equal(r.bottleneck.blockers.length, 1);
    assert.equal(r.bottleneck.blockers[0].key, "strength");
    approx(r.bottleneck.blockers[0].pointsNeeded, 10);

    // Below 60: no weakest-link cap
    const rLow = Engine.evaluateRank(50, 0, 80, 100);
    assert.equal(rLow.achievedRank.name, "Foundation II");
    assert.equal(rLow.bottleneck, null);
  });

  it("promotes Elite I -> Elite II only when global >= 93 AND minPillar >= 78", () => {
    // Global 92.9, balanced -> Elite I
    const justBelow = Engine.evaluateRank(92.9, 92, 93, 95);
    assert.equal(justBelow.achievedRank.name, "Elite I");
    assert.equal(justBelow.nextRank.name, "Elite II");

    // Global 93.0, minPillar 77.9 -> capped at Elite I (needs +0.1 on bodyComp)
    const blocked = Engine.evaluateRank(93.0, 96, 95.5, 77.9);
    assert.equal(blocked.achievedRank.name, "Elite I");
    assert.equal(blocked.globalQualifyingRank.name, "Elite II");
    assert.ok(blocked.bottleneck);
    approx(blocked.bottleneck.blockers[0].pointsNeeded, 0.1);

    // Global 93.0, minPillar 78.0 -> Elite II (max rank, nextRank null)
    const elite2 = Engine.evaluateRank(93.0, 96, 95.5, 78.0);
    assert.equal(elite2.achievedRank.name, "Elite II");
    assert.equal(elite2.nextRank, null);
    assert.equal(elite2.bottleneck, null);
  });

  it("supports legacy rdl metric and sustained5sPeakHr config in evaluateAll", () => {
    const res = Engine.evaluateAll({
      config: { age: 32, heightCm: 174, restingHr: 58, sustained5sPeakHr: 194 },
      body: { weight: 80, waist: 88 },
      metrics: {
        rdl: { totalLoadKg: 100, cleanReps: 6 } // 120 e1RM = 1.50x BW -> 50 pts on Trap Bar scale
      }
    });
    assert.equal(res.hrInfo.hrMax, 194);
    assert.equal(res.tests.trap_bar.valid, true);
    approx(res.tests.trap_bar.score, 50);
  });

  it("computes next-rank gaps in physical units using V3 scales", () => {
    const res = Engine.evaluateAll({
      config: { age: 32, heightCm: 174, restingHr: 58, confirmed5sPeakHr: 191 },
      body: { weight: 80, waist: 95 },
      metrics: {}
    });
    assert.equal(res.rank.achievedRank.name, "Untrained");
    assert.equal(res.nextRankGaps.nextRankName, "Foundation I");
    assert.equal(res.nextRankGaps.targetScore, 30);
    assert.ok(res.nextRankGaps.trap_bar.text.includes("1.24× BW")); // 0.85 + 0.30*(2.15-0.85) = 1.24
    assert.ok(res.nextRankGaps.aerobic.text.includes("1.62 W/kg")); // 1.20 + 0.30*(2.60-1.20) = 1.62
    assert.ok(res.nextRankGaps.hrr60.text.includes("-23 bpm")); // ceil(12 + 0.30*36) = ceil(22.8) = 23
  });
});
