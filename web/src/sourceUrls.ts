import rules from '../../data/ca_2027_rules.json';

export const AGENCIES = [
  { name: 'DIR', host: 'dir.ca.gov' },
  { name: 'DHCS', host: 'dhcs.ca.gov' },
  { name: 'LAO', host: 'lao.ca.gov' },
];

/** Every URL in the rules file, so the list cannot drift from the data. */
function collectUrls(node: unknown, found = new Set<string>()): Set<string> {
  if (typeof node === 'string' && node.startsWith('https://')) found.add(node);
  else if (typeof node === 'object' && node !== null) Object.values(node).forEach((v) => collectUrls(v, found));
  return found;
}

export function agencyUrls(host: string): string[] {
  return [...collectUrls(rules)].filter((url) => new URL(url).hostname.replace(/^www\./, '') === host);
}
