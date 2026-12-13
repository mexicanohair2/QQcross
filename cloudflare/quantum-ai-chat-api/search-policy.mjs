const RESTRICTED_QUERY_PATTERNS = [
  /(?:\b|\s)(?:firearm|gun|ammunition|explosive|grenade|detonator|silencer)(?:\b|\s)/i,
  /(?:\b|\s)(?:knife|switchblade|taser|pepper\s*spray)(?:\b|\s)/i,
  /(?:\b|\s)(?:cocaine|heroin|methamphetamine|fentanyl|marijuana|cannabis|vape|nicotine)(?:\b|\s)/i,
  /(?:\b|\s)(?:sports?\s*betting|online\s*casino|gambling|bookmaker|prediction\s*market)(?:\b|\s)/i,
  /(?:\b|\s)(?:suicide|self[- ]?harm|self[- ]?injury)(?:\b|\s)/i
];

export function isAllowedCloudletQuery(query) {
  if (typeof query !== "string" || !query.trim()) return false;
  return !RESTRICTED_QUERY_PATTERNS.some((pattern) => pattern.test(query));
}
