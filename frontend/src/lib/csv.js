import { api } from '../api/client.js';

/** Downloads the whole scan history as a CSV file, built in the browser. */
export async function exportHistoryCsv() {
  const rows = [['date', 'result', 'confidence', 'anemia_probability', 'simulated']];
  for (let page = 1; ; page += 1) {
    const { data, meta } = await api(`/scans?limit=50&page=${page}`);
    rows.push(...data.scans.map((s) => [s.createdAt, s.result, s.confidence ?? '', s.classConfidences.anemia ?? '', s.simulated]));
    if (!meta.hasNextPage) break;
  }
  const url = URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: 'anemia-check-history.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
