// =========================================================================
// ATHLETIC EVALUATION ENGINE (V3) — PURE SCORING & VALIDATION FUNCTIONS
// =========================================================================
// Compatible with both classic browser <script src="engine.js"> and Node.js.
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.AthleticEngineV3 = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION = "3.0.0";

  const DEFAULTS = Object.freeze({
    age: 32,
    heightCm: 174,
    restingHr: 58,
    confirmed5sPeakHr: 191,
    bodyweightKg: 82.5
  });

  const WEIGHTS = Object.freeze({
    pillars: Object.freeze({
      strength: 0.40,
      conditioning: 0.45,
      bodyComp: 0.15
    }),
    conditioning: Object.freeze({
      aerobic: 22,
      anaerobic: 18,
      hrr60: 5,
      total: 45
    })
  });

  const SCALES = Object.freeze({
    bench: Object.freeze({ floor: 0.45, ceiling: 1.38 }),
    pullup: Object.freeze({ floor: 0.65, ceiling: 1.65 }),
    bss: Object.freeze({ floor: 0.25, ceiling: 1.05 }),
    trap_bar: Object.freeze({ floor: 0.85, ceiling: 2.15 }),
    aerobic: Object.freeze({ floor: 1.20, ceiling: 2.60 }),
    anaerobic: Object.freeze({ floor: 2.20, ceiling: 5.15 }),
    hrr60: Object.freeze({ floor: 12, ceiling: 48 }),
    bodyComp: Object.freeze({ floor: 0.560, ceiling: 0.455 })
  });

  const GATES = Object.freeze({
    minCleanReps: 5,
    maxCleanReps: 10,
    bssAsymmetryMaxPct: 10,
    bssAsymmetryPenaltyPts: 5,
    aerobicHrMin: 133,
    aerobicHrMax: 142,
    aerobicHrRef: 140,
    cardiacDriftStablePct: 5,
    hrrEffortRatio: 0.85,
    minSustainedPeakSeconds: 5,
    weakestLinkStartScore: 60,
    weakestLinkMaxLag: 15
  });

  const AIRBIKE_MODELS = Object.freeze({
    assault: 1.00,
    echo: 1.11
  });

  // Strict ascending division order: Division II is ALWAYS higher than Division I.
  // Elite II is the maximum tier in the system (93-100 pts).
  const RANK_LADDER = Object.freeze([
    Object.freeze({ id: "untrained",     order: 0, name: "Untrained",     shortName: "Untr.",  threshold: 0,  minPillar: null, profile: "Detrained or baseline starting point." }),
    Object.freeze({ id: "contender_1",   order: 1, name: "Contender I",   shortName: "Cnt I",  threshold: 30, minPillar: null, profile: "Early conditioning and foundational habit building." }),
    Object.freeze({ id: "contender_2",   order: 2, name: "Contender II",  shortName: "Cnt II", threshold: 45, minPillar: null, profile: "Solid general fitness and above-average capacity." }),
    Object.freeze({ id: "athlete_1",     order: 3, name: "Athlete I",     shortName: "Ath I",  threshold: 60, minPillar: 45,   profile: "Well-rounded hybrid fitness across strength, engine, and lean mass." }),
    Object.freeze({ id: "athlete_2",     order: 4, name: "Athlete II",    shortName: "Ath II", threshold: 73, minPillar: 58,   profile: "Competitive amateur hybrid standard with strong relative output." }),
    Object.freeze({ id: "elite_1",       order: 5, name: "Elite I",       shortName: "Elt I",  threshold: 85, minPillar: 70,   profile: "High-performance natural athlete; strong muscular density and high aerobic/anaerobic capacity." }),
    Object.freeze({ id: "elite_2",       order: 6, name: "Elite II",      shortName: "Elt II", threshold: 93, minPillar: 78,   profile: "Maximum natural hybrid ceiling achievable on 1–2 h/day of disciplined training." })
  ]);

  function toNum(v) {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(String(v).replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }

  function linearScore(value, floor0, ceiling100) {
    if (value === null || value === undefined || !Number.isFinite(value)) return null;
    return Math.min(100, Math.max(0, ((value - floor0) / (ceiling100 - floor0)) * 100));
  }

  function valueForScore(targetScore, floor0, ceiling100) {
    return floor0 + (Math.min(100, Math.max(0, targetScore)) / 100) * (ceiling100 - floor0);
  }

  /**
   * Updates confirmed 5-second peak HR only when a higher Polar H10 reading
   * is sustained for at least 5 seconds.
   */
  function updateConfirmedPeakHr(currentPeak, candidatePeak, sustainedSeconds) {
    const cur = toNum(currentPeak);
    const cand = toNum(candidatePeak);
    const secs = toNum(sustainedSeconds);
    if (cand === null || secs === null || secs < GATES.minSustainedPeakSeconds) {
      return { updated: false, value: cur };
    }
    if (cur === null || cand > cur) {
      return { updated: true, value: cand };
    }
    return { updated: false, value: cur };
  }

  function computeHrMax(age = DEFAULTS.age, confirmed5sPeakHr = DEFAULTS.confirmed5sPeakHr) {
    const safeAge = toNum(age) ?? DEFAULTS.age;
    const tanaka = Math.round(208 - 0.7 * safeAge);
    const peak = toNum(confirmed5sPeakHr);
    const hrMax = peak !== null ? Math.max(tanaka, peak) : tanaka;
    return { hrMax, tanaka, confirmed5sPeakHr: peak, overridden: peak !== null && peak > tanaka };
  }

  function computeE1RM(totalLoadKg, cleanReps) {
    const load = toNum(totalLoadKg);
    const reps = toNum(cleanReps);
    if (load === null || reps === null) {
      return { status: "pending", valid: false, e1RM: null, reason: "Pending test" };
    }
    if (load <= 0) {
      return { status: "invalid", valid: false, e1RM: null, reason: "Total load must be > 0 kg" };
    }
    if (reps < GATES.minCleanReps || reps > GATES.maxCleanReps) {
      return {
        status: "invalid",
        valid: false,
        e1RM: null,
        reason: `Invalid reps (${reps}): re-test within ${GATES.minCleanReps}–${GATES.maxCleanReps} clean reps`
      };
    }
    return { status: "valid", valid: true, e1RM: load * (1 + reps / 30), reason: null };
  }

  function evaluateBench(input, bw) {
    if (!input || (toNum(input.totalLoadKg) === null && toNum(input.cleanReps) === null)) {
      return { status: "pending", valid: false, score: 0, e1RM: null, ratio: null, reason: "Pending 5–10 rep test" };
    }
    const calc = computeE1RM(input.totalLoadKg, input.cleanReps);
    if (!calc.valid) {
      return { status: calc.status, valid: false, score: 0, e1RM: null, ratio: null, reason: calc.reason };
    }
    const ratio = calc.e1RM / bw;
    const score = linearScore(ratio, SCALES.bench.floor, SCALES.bench.ceiling);
    return { status: "valid", valid: true, score, e1RM: calc.e1RM, ratio, reason: null };
  }

  function evaluatePullUp(input, bw) {
    if (!input || toNum(input.cleanReps) === null) {
      return { status: "pending", valid: false, score: 0, e1RM: null, ratio: null, totalLoadKg: null, reason: "Pending 5–10 rep test" };
    }
    const added = toNum(input.addedWeightKg) || 0;
    const assist = toNum(input.assistanceKg) || 0;
    const totalLoadKg = bw + added - assist;
    const calc = computeE1RM(totalLoadKg, input.cleanReps);
    if (!calc.valid) {
      return { status: calc.status, valid: false, score: 0, e1RM: null, ratio: null, totalLoadKg, reason: calc.reason };
    }
    const ratio = calc.e1RM / bw;
    const score = linearScore(ratio, SCALES.pullup.floor, SCALES.pullup.ceiling);
    return { status: "valid", valid: true, score, e1RM: calc.e1RM, ratio, totalLoadKg, reason: null };
  }

  function evaluateBSS(input, bw) {
    if (!input || (toNum(input.totalLoadKg) === null && toNum(input.repsLeft) === null && toNum(input.repsRight) === null)) {
      return { status: "pending", valid: false, score: 0, baseScore: 0, e1RM: null, ratio: null, asymmetryPct: null, asymmetryAlert: false, reason: "Pending L/R 5–10 rep test" };
    }
    const load = toNum(input.totalLoadKg);
    const rL = toNum(input.repsLeft);
    const rR = toNum(input.repsRight);
    if (load === null || rL === null || rR === null) {
      return { status: "invalid", valid: false, score: 0, baseScore: 0, e1RM: null, ratio: null, asymmetryPct: null, asymmetryAlert: false, reason: "Provide load, left reps, and right reps" };
    }
    if (load <= 0 || rL < GATES.minCleanReps || rL > GATES.maxCleanReps || rR < GATES.minCleanReps || rR > GATES.maxCleanReps) {
      return { status: "invalid", valid: false, score: 0, baseScore: 0, e1RM: null, ratio: null, asymmetryPct: null, asymmetryAlert: false, reason: `Invalid reps (L:${rL}, R:${rR}): both legs must be 5–10 clean reps` };
    }
    const repsMin = Math.min(rL, rR);
    const repsMax = Math.max(rL, rR);
    const asymmetryPct = ((repsMax - repsMin) / repsMax) * 100;
    const e1RM = load * (1 + repsMin / 30);
    const ratio = e1RM / bw;
    const baseScore = linearScore(ratio, SCALES.bss.floor, SCALES.bss.ceiling);
    const asymmetryAlert = asymmetryPct > GATES.bssAsymmetryMaxPct;
    const score = asymmetryAlert ? Math.max(0, baseScore - GATES.bssAsymmetryPenaltyPts) : baseScore;
    return { status: "valid", valid: true, score, baseScore, e1RM, ratio, repsMin, repsMax, asymmetryPct, asymmetryAlert, reason: null };
  }

  function evaluateTrapBar(input, bw) {
    if (!input || (toNum(input.totalLoadKg) === null && toNum(input.cleanReps) === null)) {
      return { status: "pending", valid: false, score: 0, e1RM: null, ratio: null, reason: "Pending 5–10 rep test" };
    }
    const calc = computeE1RM(input.totalLoadKg, input.cleanReps);
    if (!calc.valid) {
      return { status: calc.status, valid: false, score: 0, e1RM: null, ratio: null, reason: calc.reason };
    }
    const ratio = calc.e1RM / bw;
    const score = linearScore(ratio, SCALES.trap_bar.floor, SCALES.trap_bar.ceiling);
    return { status: "valid", valid: true, score, e1RM: calc.e1RM, ratio, reason: null };
  }

  function evaluateAerobic(input, bw, restingHr = DEFAULTS.restingHr) {
    if (!input || (toNum(input.avgWatts) === null && toNum(input.avgHrTotal) === null)) {
      return { status: "pending", valid: false, score: 0, effectiveWatts: null, ratio: null, hrrFactor: null, driftPct: null, driftStable: null, reason: "Pending 45-min BikeErg test" };
    }
    const watts = toNum(input.avgWatts);
    const hr = toNum(input.avgHrTotal);
    const hr1 = toNum(input.avgHrFirstHalf);
    const hr2 = toNum(input.avgHrSecondHalf);
    const driftPct = (hr1 !== null && hr2 !== null && hr1 > 0) ? ((hr2 - hr1) / hr1) * 100 : null;
    const driftStable = driftPct !== null ? driftPct < GATES.cardiacDriftStablePct : null;

    if (watts === null || hr === null || watts <= 0) {
      return { status: "invalid", valid: false, score: 0, effectiveWatts: null, ratio: null, hrrFactor: null, driftPct, driftStable, reason: "Provide average watts and average HR" };
    }
    if (hr < GATES.aerobicHrMin || hr > GATES.aerobicHrMax) {
      return { status: "invalid", valid: false, score: 0, effectiveWatts: null, ratio: null, hrrFactor: null, driftPct, driftStable, reason: `Invalid avg HR (${hr} bpm): must be strictly ${GATES.aerobicHrMin}–${GATES.aerobicHrMax} bpm` };
    }
    if (hr <= restingHr) {
      return { status: "invalid", valid: false, score: 0, effectiveWatts: null, ratio: null, hrrFactor: null, driftPct, driftStable, reason: "Avg HR must exceed resting HR" };
    }
    const hrrFactor = (GATES.aerobicHrRef - restingHr) / (hr - restingHr);
    const effectiveWatts = watts * hrrFactor;
    const ratio = effectiveWatts / bw;
    const score = linearScore(ratio, SCALES.aerobic.floor, SCALES.aerobic.ceiling);
    return { status: "valid", valid: true, score, effectiveWatts, ratio, hrrFactor, driftPct, driftStable, reason: null };
  }

  function evaluateAnaerobic(input, bw) {
    const w1 = input ? toNum(input.wattsR1) : null;
    const w2 = input ? toNum(input.wattsR2) : null;
    const w3 = input ? toNum(input.wattsR3) : null;
    const hasAnyRound = w1 !== null || w2 !== null || w3 !== null;
    const hasAvg = input ? toNum(input.avgWatts) !== null : false;

    if (!input || (!hasAnyRound && !hasAvg)) {
      return { status: "pending", valid: false, score: 0, avgWatts3: null, ratio: null, kModel: AIRBIKE_MODELS.assault, model: "assault", reason: "Pending 3×2 min AirBike test" };
    }
    const model = input.model === "echo" ? "echo" : "assault";
    const kModel = model === "echo" ? AIRBIKE_MODELS.echo : AIRBIKE_MODELS.assault;
    let avgWatts3 = null;

    if (hasAnyRound) {
      if (w1 === null || w2 === null || w3 === null || w1 <= 0 || w2 <= 0 || w3 <= 0) {
        return { status: "invalid", valid: false, score: 0, avgWatts3: null, ratio: null, kModel, model, reason: "Provide positive watts for all 3 rounds (R1, R2, R3)" };
      }
      avgWatts3 = (w1 + w2 + w3) / 3;
    } else {
      avgWatts3 = toNum(input.avgWatts);
      if (avgWatts3 === null || avgWatts3 <= 0) {
        return { status: "invalid", valid: false, score: 0, avgWatts3: null, ratio: null, kModel, model, reason: "Provide positive average watts" };
      }
    }

    const ratio = (avgWatts3 * kModel) / bw;
    const score = linearScore(ratio, SCALES.anaerobic.floor, SCALES.anaerobic.ceiling);
    return { status: "valid", valid: true, score, avgWatts3, ratio, kModel, model, reason: null };
  }

  function evaluateHRR60(input, hrMax) {
    // Rounded to nearest whole BPM to match integer ECG telemetry (e.g. 0.85 * 191 = 162.35 -> 162 bpm).
    const minEffortHr = Math.round(GATES.hrrEffortRatio * hrMax);
    if (!input || (toNum(input.peakHrR3) === null && toNum(input.hrAfter60s) === null)) {
      return { status: "pending", valid: false, score: 0, hrr60: null, minEffortHr, reason: "Pending post-R3 HRR-60s test" };
    }
    const peak = toNum(input.peakHrR3);
    const post = toNum(input.hrAfter60s);
    if (peak === null || post === null) {
      return { status: "invalid", valid: false, score: 0, hrr60: null, minEffortHr, reason: "Provide Round 3 peak HR and 60s HR" };
    }
    if (peak < minEffortHr) {
      return { status: "invalid", valid: false, score: 0, hrr60: peak - post, minEffortHr, reason: `Effort gate failed (${peak} bpm < ${minEffortHr} bpm / 85% HR_max)` };
    }
    const hrr60 = peak - post;
    const score = linearScore(hrr60, SCALES.hrr60.floor, SCALES.hrr60.ceiling);
    return { status: "valid", valid: true, score, hrr60, minEffortHr, reason: null };
  }

  function evaluateBodyComp(waistCm, heightCm = DEFAULTS.heightCm) {
    const w = toNum(waistCm);
    const h = toNum(heightCm) || DEFAULTS.heightCm;
    if (w === null || w <= 0) {
      return { status: "pending", valid: false, score: 0, whtr: null, reason: "Pending fasted waist measurement" };
    }
    const whtr = w / h;
    const score = Math.min(100, Math.max(0, ((SCALES.bodyComp.floor - whtr) / (SCALES.bodyComp.floor - SCALES.bodyComp.ceiling)) * 100));
    return { status: "valid", valid: true, score, whtr, reason: null };
  }

  function evaluateRank(globalScore, strengthScore, conditioningScore, bodyCompScore) {
    const pillars = [
      { key: "strength", label: "Relative Strength", score: strengthScore },
      { key: "conditioning", label: "Conditioning", score: conditioningScore },
      { key: "bodyComp", label: "Body Composition", score: bodyCompScore }
    ];
    const minPillarScore = Math.min(strengthScore, conditioningScore, bodyCompScore);

    let globalTierIdx = 0;
    let achievedTierIdx = 0;
    for (let i = 0; i < RANK_LADDER.length; i++) {
      const tier = RANK_LADDER[i];
      if (globalScore >= tier.threshold) {
        globalTierIdx = i;
        if (tier.minPillar === null || minPillarScore >= tier.minPillar) {
          achievedTierIdx = i;
        }
      }
    }

    const achievedRank = RANK_LADDER[achievedTierIdx];
    const nextRank = achievedTierIdx < RANK_LADDER.length - 1 ? RANK_LADDER[achievedTierIdx + 1] : null;
    const globalQualifyingRank = RANK_LADDER[globalTierIdx];
    let bottleneck = null;

    if (achievedTierIdx < globalTierIdx) {
      const nextBlockedRank = RANK_LADDER[achievedTierIdx + 1];
      const blockers = pillars
        .filter(p => p.score < nextBlockedRank.minPillar)
        .map(p => ({
          key: p.key,
          label: p.label,
          current: p.score,
          required: nextBlockedRank.minPillar,
          pointsNeeded: +(nextBlockedRank.minPillar - p.score).toFixed(1)
        }));
      bottleneck = {
        cappedAt: achievedRank.name,
        qualifiesByGlobalFor: globalQualifyingRank.name,
        nextRank: nextBlockedRank.name,
        requiredMinPillar: nextBlockedRank.minPillar,
        blockers
      };
    }

    return { achievedRank, achievedTierIdx, nextRank, globalQualifyingRank, bottleneck, minPillarScore };
  }

  function computeNextRankGaps(tests, rank, bw, heightCm) {
    const next = rank.nextRank;
    if (!next) return null;
    const targetScore = next.threshold;

    const ratioGap = (test, scale) => {
      const targetRatio = valueForScore(targetScore, scale.floor, scale.ceiling);
      const targetKg = targetRatio * bw;
      if (test.valid && test.score >= targetScore) {
        return { met: true, text: `✓ Meets ${next.name} (${targetScore} pts)` };
      }
      if (!test.valid || test.ratio === null) {
        return { met: false, text: `Target for ${next.name} (${targetScore} pts): ${targetRatio.toFixed(2)}× BW (${targetKg.toFixed(1)} kg e1RM)` };
      }
      const dRatio = Math.max(0, targetRatio - test.ratio);
      const dKg = Math.max(0, targetKg - test.e1RM);
      return { met: false, text: `Next (${next.name} · ${targetScore} pts): ${targetRatio.toFixed(2)}× BW (+${dRatio.toFixed(2)}× / +${dKg.toFixed(1)} kg e1RM)` };
    };

    const wattsGap = (test, scale, unitLabel) => {
      const targetRatio = valueForScore(targetScore, scale.floor, scale.ceiling);
      const targetW = targetRatio * bw;
      if (test.valid && test.score >= targetScore) {
        return { met: true, text: `✓ Meets ${next.name} (${targetScore} pts)` };
      }
      if (!test.valid || test.ratio === null) {
        return { met: false, text: `Target for ${next.name} (${targetScore} pts): ${targetRatio.toFixed(2)} W/kg (${Math.round(targetW)} ${unitLabel})` };
      }
      const dRatio = Math.max(0, targetRatio - test.ratio);
      const dW = Math.max(0, targetW - test.ratio * bw);
      return { met: false, text: `Next (${next.name} · ${targetScore} pts): ${targetRatio.toFixed(2)} W/kg (+${dRatio.toFixed(2)} W/kg / +${Math.round(dW)} ${unitLabel})` };
    };

    const hrrTarget = Math.ceil(valueForScore(targetScore, SCALES.hrr60.floor, SCALES.hrr60.ceiling));
    const hrrGap = (tests.hrr60.valid && tests.hrr60.score >= targetScore)
      ? { met: true, text: `✓ Meets ${next.name} (${targetScore} pts)` }
      : (!tests.hrr60.valid || tests.hrr60.hrr60 === null)
        ? { met: false, text: `Target for ${next.name} (${targetScore} pts): -${hrrTarget} bpm in 60s` }
        : { met: false, text: `Next (${next.name} · ${targetScore} pts): -${hrrTarget} bpm (+${Math.max(0, hrrTarget - tests.hrr60.hrr60)} bpm drop)` };

    const span = SCALES.bodyComp.floor - SCALES.bodyComp.ceiling;
    const targetWhtr = SCALES.bodyComp.floor - (targetScore / 100) * span;
    const targetWaist = targetWhtr * heightCm;
    const bodyCompGap = (tests.bodyComp.valid && tests.bodyComp.score >= targetScore)
      ? { met: true, text: `✓ Meets ${next.name} (${targetScore} pts)` }
      : (!tests.bodyComp.valid || tests.bodyComp.whtr === null)
        ? { met: false, text: `Target for ${next.name} (${targetScore} pts): WHtR ≤ ${targetWhtr.toFixed(3)} (≤ ${targetWaist.toFixed(1)} cm)` }
        : { met: false, text: `Next (${next.name} · ${targetScore} pts): WHtR ≤ ${targetWhtr.toFixed(3)} (≤ ${targetWaist.toFixed(1)} cm · -${Math.max(0, tests.bodyComp.whtr * heightCm - targetWaist).toFixed(1)} cm)` };

    return {
      nextRankName: next.name,
      targetScore,
      bench: ratioGap(tests.bench, SCALES.bench),
      pullup: ratioGap(tests.pullup, SCALES.pullup),
      bss: ratioGap(tests.bss, SCALES.bss),
      trap_bar: ratioGap(tests.trap_bar, SCALES.trap_bar),
      aerobic: wattsGap(tests.aerobic, SCALES.aerobic, "W eff."),
      anaerobic: wattsGap(tests.anaerobic, SCALES.anaerobic, "W norm."),
      hrr60: hrrGap,
      bodyComp: bodyCompGap
    };
  }

  function evaluateAll(state) {
    const cfg = (state && state.config) || {};
    const bw = toNum(state && state.body && state.body.weight) || DEFAULTS.bodyweightKg;
    const heightCm = toNum(cfg.heightCm) || DEFAULTS.heightCm;
    const restingHr = toNum(cfg.restingHr) || DEFAULTS.restingHr;
    const rawPeak = cfg.confirmed5sPeakHr !== undefined
      ? cfg.confirmed5sPeakHr
      : (cfg.sustained5sPeakHr !== undefined ? cfg.sustained5sPeakHr : DEFAULTS.confirmed5sPeakHr);
    const hrInfo = computeHrMax(cfg.age ?? DEFAULTS.age, rawPeak);

    const m = (state && state.metrics) || {};
    const trapBarInput = m.trap_bar !== undefined ? m.trap_bar : m.rdl;
    const bwFor = item => toNum(item && item.bodyweight) || bw;

    const benchBw = bwFor(m.bench);
    const pullupBw = bwFor(m.pullup);
    const bssBw = bwFor(m.bss);
    const trapBarBw = bwFor(trapBarInput);
    const aerobicBw = bwFor(m.aerobic);
    const anaerobicBw = bwFor(m.anaerobic);

    const bench = { ...evaluateBench(m.bench, benchBw), bwUsed: benchBw };
    const pullup = { ...evaluatePullUp(m.pullup, pullupBw), bwUsed: pullupBw };
    const bss = { ...evaluateBSS(m.bss, bssBw), bwUsed: bssBw };
    const trap_bar = { ...evaluateTrapBar(trapBarInput, trapBarBw), bwUsed: trapBarBw };

    const aerobic = { ...evaluateAerobic(m.aerobic, aerobicBw, restingHr), bwUsed: aerobicBw };
    const anaerobic = { ...evaluateAnaerobic(m.anaerobic, anaerobicBw), bwUsed: anaerobicBw };
    const hrr60 = evaluateHRR60(m.hrr60, hrInfo.hrMax);

    const bodyComp = evaluateBodyComp(state && state.body && state.body.waist, heightCm);

    const strengthScore = (bench.score + pullup.score + bss.score + trap_bar.score) / 4;
    const cw = WEIGHTS.conditioning;
    const conditioningScore = (cw.aerobic * aerobic.score + cw.anaerobic * anaerobic.score + cw.hrr60 * hrr60.score) / cw.total;
    const bodyCompScore = bodyComp.score;

    const pw = WEIGHTS.pillars;
    const globalScore = (pw.strength * strengthScore) + (pw.conditioning * conditioningScore) + (pw.bodyComp * bodyCompScore);

    const rank = evaluateRank(globalScore, strengthScore, conditioningScore, bodyCompScore);
    const tests = { bench, pullup, bss, trap_bar, aerobic, anaerobic, hrr60, bodyComp };
    const nextRankGaps = computeNextRankGaps(tests, rank, bw, heightCm);

    return {
      version: VERSION,
      hrInfo,
      bw,
      heightCm,
      restingHr,
      tests,
      pillars: { strength: strengthScore, conditioning: conditioningScore, bodyComp: bodyCompScore },
      globalScore,
      rank,
      nextRankGaps
    };
  }

  return {
    VERSION,
    DEFAULTS,
    WEIGHTS,
    SCALES,
    GATES,
    AIRBIKE_MODELS,
    RANK_LADDER,
    toNum,
    linearScore,
    valueForScore,
    updateConfirmedPeakHr,
    computeHrMax,
    computeE1RM,
    evaluateBench,
    evaluatePullUp,
    evaluateBSS,
    evaluateTrapBar,
    evaluateAerobic,
    evaluateAnaerobic,
    evaluateHRR60,
    evaluateBodyComp,
    evaluateRank,
    computeNextRankGaps,
    evaluateAll
  };
});
