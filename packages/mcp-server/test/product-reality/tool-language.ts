import fs from 'node:fs';

const surface = JSON.parse(fs.readFileSync(new URL('../../../mcp-adapter/tool-surface.json', import.meta.url), 'utf8'));
const retired = ['map.list', 'schema.save', 'schema.load', 'schema.list', 'schema.delete'];
const internal = [...Object.keys(surface).filter(name => name.includes('.')), ...retired].sort((left, right) => right.length - left.length);

export const internalToolName = new RegExp(
  `(?<![\\w/.-])(?:${internal.map(name => name.replaceAll('.', '\\.')).join('|')})(?![\\w-]|\\.[a-zA-Z0-9_])`,
);

export const withoutPreviewPrefix = (message: string): string => message.replace(/^design\.preview(?: action accept)?: /, '');
