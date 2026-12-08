import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const START = '<!-- advisories:start -->';
const END = '<!-- advisories:end -->';
const defaultPage = new URL('../../packages/foundry/SECURITY.md', import.meta.url);

export function renderAdvisories(receipt) {
  const lockfile = Array.isArray(receipt.rows) && receipt.builderSelfCertified === false;
  const date = new Date(lockfile ? receipt.checkedAt : receipt.queriedAt).toISOString().slice(0, 10);
  const matches = lockfile ? receipt.rows : receipt.matches;
  assert(lockfile || receipt.schema === 'oods-foundry-advisory-gate/v1', 'Expected an advisory gate receipt');
  assert(Array.isArray(matches), 'Advisory receipt must list its matches');
  const remaining = matches.filter(match => !match.blocking);
  const groups = new Map();
  for (const match of remaining) {
    assert(match.package && match.version && match.url && match.severity, 'Incomplete advisory match');
    const key = `${match.package}@${match.version}`;
    const group = groups.get(key) ?? { package: match.package, version: match.version, advisories: [] };
    group.advisories.push(match);
    groups.set(key, group);
  }
  const source = lockfile ? 'The runtime lockfile advisory check' : 'The runtime advisory gate';
  const count = remaining.length;
  const lines = [
    START,
    `${source} queried npm on ${date} (UTC). It reported ${count} ${count === 1 ? 'non-blocking match' : 'non-blocking matches'} below, including any explicit exceptions.`,
  ];
  if (groups.size) lines.push('');
  for (const [, group] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const advisories = group.advisories.sort((a, b) => a.url.localeCompare(b.url)).map(match => {
      const id = /\/((?:GHSA|CVE)-[a-zA-Z0-9-]+)\/?$/.exec(match.url)?.[1] ?? `npm advisory ${match.id}`;
      const exception = match.exceptedBecause ? ', excepted' : '';
      return `${id} (${match.severity}${exception})`;
    });
    lines.push(`- \`${group.package}\` ${group.version} — ${advisories.join(', ')}.`);
  }
  return [...lines, END].join('\n');
}

export function updateAdvisoryBlock(markdown, receipt) {
  const start = markdown.indexOf(START);
  const end = markdown.indexOf(END);
  assert(start >= 0 && end > start && start === markdown.lastIndexOf(START) && end === markdown.lastIndexOf(END),
    'SECURITY.md must have one advisory block with ordered start and end markers');
  return markdown.slice(0, start) + renderAdvisories(receipt) + markdown.slice(end + END.length);
}

export function checkAdvisoryBlock(markdown, receipt) {
  assert.equal(markdown, updateAdvisoryBlock(markdown, receipt), 'SECURITY.md advisory block differs from the advisory receipt');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, input, page = defaultPage] = process.argv.slice(2);
  try {
    assert((mode === '--write' || mode === '--check') && input, 'Usage: security-advisories.mjs --write|--check <advisory.json> [SECURITY.md]');
    const receipt = JSON.parse(fs.readFileSync(input, 'utf8'));
    const markdown = fs.readFileSync(page, 'utf8');
    if (mode === '--check') checkAdvisoryBlock(markdown, receipt);
    else fs.writeFileSync(page, updateAdvisoryBlock(markdown, receipt));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
