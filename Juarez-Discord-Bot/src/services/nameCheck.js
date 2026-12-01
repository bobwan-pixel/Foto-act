const fs = require('node:fs');
const path = require('node:path');
const rules = JSON.parse(fs.readFileSync(path.join(__dirname, '../../config/name-rules.json'), 'utf8'));
const { setting } = require('../database/db');

function normalize(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[_-]+/g, ' ').replace(/[^a-z\s]/g, ' ')
    .trim().replace(/\s+/g, ' ');
}
const first = new Set(rules.firstNames.map(normalize));
const family = new Set(rules.familyNames.map(normalize));
const englishFirst = new Set(rules.englishFirstNames.map(normalize));
const englishFamily = new Set(rules.englishFamilyNames.map(normalize));

function checkName(raw) {
  const name = normalize(raw);
  const parts = name.split(' ').filter(Boolean);
  if (parts.length < 2 || parts.length > 4) {
    return { result: 'NEEDS REVIEW', reason: 'Name format is incomplete or outside configured patterns.' };
  }
  const firstName = parts[0];
  const lastName = parts[parts.length - 1];
  const hasMexFirst = first.has(firstName);
  const hasMexFamily = family.has(lastName);
  const hasEnglishFirst = englishFirst.has(firstName);
  const hasEnglishFamily = englishFamily.has(lastName);

  if ((hasMexFirst && hasEnglishFamily) || (hasEnglishFirst && hasMexFamily)) {
    return { result: 'PASS / MATCH', reason: 'Configured Mexican-American RP first-name and family-name combination.' };
  }
  if (hasMexFirst && hasMexFamily) {
    return { result: 'PASS / MATCH', reason: 'Configured Mexican-origin RP name pattern; this is a pattern match, not proof of identity.' };
  }
  if (hasEnglishFirst && hasEnglishFamily) {
    return { result: 'NOT MATCH', reason: 'Both name parts match the configured English-name pattern; staff review may override.' };
  }
  const mode = setting('name_mode', process.env.NAME_MODE || 'review');
  return mode === 'strict'
    ? { result: 'NOT MATCH', reason: 'No configured RP name-pattern match in strict mode.' }
    : { result: 'NEEDS REVIEW', reason: 'Insufficient match in editable RP name rules. No automatic conclusion.' };
}
module.exports = { checkName, normalize };