import fs from 'node:fs';

const surface = JSON.parse(fs.readFileSync(new URL('../../../mcp-adapter/tool-surface.json', import.meta.url), 'utf8'));
const retired = ['map.list', 'schema.save', 'schema.load', 'schema.list', 'schema.delete'];
// The handlers a grouped tool dispatches to (src/tools/<tool>.<action>.ts, each exporting handle): a caller reaches each
// one only as an action of its tool.
const tools = new URL('../../src/tools/', import.meta.url);
const handlers = fs.readdirSync(tools).filter(file => /^(?:map|object|repl)\.[a-z]+\.ts$/.test(file)
  && /export (?:async )?(?:function|const) handle\b/.test(fs.readFileSync(new URL(file, tools), 'utf8'))).map(file => file.slice(0, -'.ts'.length));
const internal = [...new Set([...Object.keys(surface).filter(name => name.includes('.')), ...retired, ...handlers])].sort((left, right) => right.length - left.length);

// s261 (next step 1932): a grouped tool named by its bare internal name, as in "the object tool" or "schema (action=save)".
const groups = Object.keys(surface).filter(name => !name.includes('.'));
export const bareToolName = new RegExp(
  `\\b(?:the|The|current) \`?(?:${groups.join('|')})\`? tool\\b|(?<![\\w.\`/-])(?:${groups.join('|')}) \\(action[:=]`,
);

export const internalToolName = new RegExp(
  `(?<![\\w/.-])(?:${internal.map(name => name.replaceAll('.', '\\.')).join('|')})(?![\\w-]|\\.[a-zA-Z0-9_])`,
);

// s262 (next step 1953): an internal name written with a space for its dot, as in "schema load" or "repl render". Both
// of Sprint 261's late misses were spaced, which the dotted pattern cannot see.
export const spacedToolName = new RegExp(
  `(?<![\\w/.-])(?:${internal.map(name => name.replaceAll('.', ' ')).join('|')})(?![\\w-])`,
);
