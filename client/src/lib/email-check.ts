const KNOWN_DOMAINS = ['calvin.edu', 'gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'icloud.com'];
const COMMON_ENDINGS = new Set(['edu', 'com', 'org', 'net', 'gov', 'mil', 'io', 'us', 'co', 'me', 'info', 'app', 'dev', 'ai']);

export type EmailCheck = { kind: 'suggestion'; domain: string } | { kind: 'ending'; ending: string };

/** Levenshtein distance: insertion, deletion or substitution, each costing one. */
function distance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/** A suggestion, never an email-validity rule. The form validates before calling. */
export function checkEmail(email: string): EmailCheck | null {
  const domain = email.trim().split('@')[1]?.toLowerCase();
  if (!domain || KNOWN_DOMAINS.includes(domain)) return null;
  let nearest: string | null = null;
  let edits = 3;
  for (const known of KNOWN_DOMAINS) {
    if (Math.abs(domain.length - known.length) > 2) continue;
    const candidate = distance(domain, known);
    if (candidate < edits) { nearest = known; edits = candidate; }
  }
  if (nearest !== null) return { kind: 'suggestion', domain: nearest };
  const ending = domain.split('.').at(-1)!;
  return COMMON_ENDINGS.has(ending) || /^[a-z]{2}$/.test(ending) ? null : { kind: 'ending', ending };
}
