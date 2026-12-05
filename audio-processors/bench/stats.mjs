/**
 * Nonparametric timing statistics and paired A/B regression testing.
 */

/**
 * @param {number[]} values
 */
export function summarize(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const mid = n >> 1;
  const median = n % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const q1 = sorted[Math.floor(n / 4)];
  const q3 = sorted[Math.floor((3 * n) / 4)];
  return {
    median: round1(median),
    min: round1(sorted[0]),
    max: round1(sorted[n - 1]),
    iqr: round1(q3 - q1),
  };
}

/**
 * Exact one-sided Wilcoxon signed-rank p-value for H1: head > base (regression).
 * Works cleanly for small paired sample sizes (n <= 20) without normal approximation.
 *
 * @param {number[]} diffs - head[i] - base[i]
 */
export function wilcoxonGreaterPValue(diffs) {
  const nonZero = diffs.filter((d) => d !== 0);
  const n = nonZero.length;
  if (n === 0) {
    return 1;
  }

  // Rank by absolute magnitude, handling ties via average rank.
  const ranked = nonZero
    .map((d) => ({ sign: d > 0 ? 1 : -1, abs: Math.abs(d) }))
    .sort((a, b) => a.abs - b.abs);

  const ranks = new Array(n);
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && ranked[j + 1].abs === ranked[i].abs) {
      j++;
    }
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) {
      ranks[k] = avgRank;
    }
    i = j + 1;
  }

  let wPlus = 0;
  for (let k = 0; k < n; k++) {
    if (ranked[k].sign > 0) {
      wPlus += ranks[k];
    }
  }

  // Exact enumeration over 2^n sign assignments (n <= 20 is <= 1M, instant in JS; typical n is 5..11).
  if (n <= 18) {
    let countAtLeast = 0;
    const total = 1 << n;
    for (let mask = 0; mask < total; mask++) {
      let sum = 0;
      for (let bit = 0; bit < n; bit++) {
        if ((mask & (1 << bit)) !== 0) {
          sum += ranks[bit];
        }
      }
      if (sum >= wPlus - 1e-9) {
        countAtLeast++;
      }
    }
    return countAtLeast / total;
  }

  // Normal approximation fallback for very large n.
  const mean = (n * (n + 1)) / 4;
  const sd = Math.sqrt((n * (n + 1) * (2 * n + 1)) / 24);
  const z = (wPlus - 0.5 - mean) / sd;
  return 0.5 * erfc(z / Math.SQRT2);
}

/**
 * Evaluate paired interleaved timings (`baseTimes[i]` vs `headTimes[i]`).
 *
 * @param {number[]} baseTimes
 * @param {number[]} headTimes
 * @param {number} thresholdPct - regression failure threshold (e.g. 5 for +5%)
 */
export function evaluatePair(baseTimes, headTimes, thresholdPct) {
  const base = summarize(baseTimes);
  const head = summarize(headTimes);
  const n = Math.min(baseTimes.length, headTimes.length);
  const diffs = [];
  const pctDiffs = [];
  let slowerRounds = 0;
  for (let i = 0; i < n; i++) {
    const diff = headTimes[i] - baseTimes[i];
    diffs.push(diff);
    pctDiffs.push((headTimes[i] / baseTimes[i] - 1) * 100);
    if (diff > 0) {
      slowerRounds++;
    }
  }
  const pairedPct = summarize(pctDiffs);
  const pValue = wilcoxonGreaterPValue(diffs);
  const medianDeltaPct = round2((head.median / base.median - 1) * 100);
  const pairedDeltaPct = round2(pairedPct.median);
  const minDeltaPct = round2((head.min / base.min - 1) * 100);

  // Flag as regression only when effect size exceeds threshold AND paired test confirms consistency.
  const exceedsThreshold = pairedDeltaPct > thresholdPct;
  const significant = pValue < 0.05;
  const isCandidate = exceedsThreshold && slowerRounds >= Math.ceil(n * 0.6);
  const isRegression = exceedsThreshold && significant;

  return {
    runs: n,
    base,
    head,
    medianDeltaPct,
    pairedDeltaPct,
    minDeltaPct,
    slowerRounds,
    pValue: Number(pValue.toFixed(4)),
    isCandidate,
    isRegression,
  };
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

function erfc(x) {
  const t = 1 / (1 + 0.5 * Math.abs(x));
  const ans =
    t *
    Math.exp(
      -x * x -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? ans : 2 - ans;
}
