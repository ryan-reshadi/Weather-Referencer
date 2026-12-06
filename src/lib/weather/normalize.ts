export function aggregateHumidity(
  time: string[],
  humidity: Array<number | null>,
): Map<string, number> {
  const buckets = new Map<string, number[]>();

  time.forEach((stamp, index) => {
    const value = humidity[index];
    if (value == null || !Number.isFinite(value)) return;
    const date = stamp.slice(0, 10);
    const values = buckets.get(date) ?? [];
    values.push(value);
    buckets.set(date, values);
  });

  return new Map(
    [...buckets.entries()].map(([date, values]) => [
      date,
      Math.round(values.reduce((sum, value) => sum + value, 0) / values.length),
    ]),
  );
}
