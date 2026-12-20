// Archived five-game benchmark for offline comparisons only.
const average = (a) => a.reduce((s, x) => s + x, 0) / a.length;

// Newest first. The target itself and newer observations never enter its forecast.
function backtest(values) {
  const errors = [],
    naive = [];
  for (let i = 0; i + 5 < values.length; i++) {
    const sample = values.slice(i, i + 6);
    if (!sample.every(Number.isFinite)) continue;
    errors.push(Math.abs(sample[0] - average(sample.slice(1))));
    naive.push(Math.abs(sample[0] - sample[1]));
  }
  if (errors.length < 10 || !values.slice(0, 5).every(Number.isFinite))
    return null;
  return {
    count: errors.length,
    mae: average(errors),
    benchmark: average(naive),
    estimate: average(values.slice(0, 5)),
  };
}

module.exports = { backtest };
