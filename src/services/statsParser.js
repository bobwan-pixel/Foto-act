function clean(value) {
  return String(value || '').replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim();
}
function find(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return clean(match[1]);
  }
  return 'UNREADABLE';
}
function parseStats(text) {
  const source = String(text || '').replace(/\r/g, '');
  const level = find(source, [/\bLevel\s*[:#-]?\s*(\d{1,4})/i]);
  const score = find(source, [/\bScore\s*[:#-]?\s*([\d,]+\s*\/\s*[\d,]+)/i, /\bScore\s*[:#-]?\s*([\d,]+)/i]);
  const storyRaw = find(source, [/\bStory\s*[:#-]?\s*(ACCEPTED|ON|OFF|PENDING|REJECTED)/i]);
  const warnings = find(source, [/\b(?:Warnings?|Warm)\s*[:#-]?\s*(\d{1,3})/i]);
  const icName = find(source, [/(?:Character\s*Name|IC\s*Name|Name)\s*[:#-]?\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ _'-]{2,45})/i]);
  const ucp = find(source, [/\bUCP\s*[:#-]?\s*([A-Za-z0-9_.-]{2,32})/i, /\bUsername\s*[:#-]?\s*([A-Za-z0-9_.-]{2,32})/i]);
  const registerDate = find(source, [/(?:Register(?:ed)?\s*Date)\s*[:#-]?\s*([\d./-]{6,12})/i]);
  const warningCount = warnings === 'UNREADABLE' ? null : Number(warnings);
  return {
    icName, ucp, level: level === 'UNREADABLE' ? null : Number(level),
    score, story: storyRaw === 'UNREADABLE' ? 'UNKNOWN' : storyRaw.toUpperCase(),
    warnings: warningCount, registerDate,
    rawText: source.slice(0, 12000)
  };
}
module.exports = { parseStats };
