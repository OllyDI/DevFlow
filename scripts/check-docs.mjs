import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const files = [
  'AGENTS.md', 'README.md', 'PLAN.md', 'DESIGN.md',
  'SCREEN-SPEC.md', 'ENDPOINTS.md', 'DEVELOPMENT-HARNESS.md', 'PROGRESS.md',
];
const errors = [];
const documents = new Map();
const read = (file) => readFileSync(resolve(root, file), 'utf8');
const report = (file, line, message) =>
  errors.push(`${file}:${line}: ${message}`);

function visibleLines(source) {
  let fence = null;
  return source.split(/\r?\n/).map((text, index) => {
    const marker = text.match(/^\s{0,3}(\x60{3,}|~{3,})/);
    if (marker) {
      const token = marker[1];
      if (!fence) fence = token;
      else if (
        token[0] === fence[0] &&
        token.length >= fence.length &&
        text.trim() === token
      ) fence = null;
      return { text: '', line: index + 1 };
    }
    return { text: fence ? '' : text, line: index + 1 };
  });
}

for (const file of files) {
  if (!existsSync(resolve(root, file))) {
    report(file, 1, 'Required document is missing.');
    continue;
  }
  documents.set(file, visibleLines(read(file)));
}

function anchors(lines) {
  const result = new Set();
  for (const { text } of lines) {
    const match = text.match(/^#{1,6}\s+(.+?)\s*#*\s*$/);
    if (!match) continue;
    // Match the plain Markdown titles used by the project.
    const slug = match[1].toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Zs}_-]/gu, '')
      .replace(/ /g, '-');
    let unique = slug;
    for (let suffix = 1; result.has(unique); suffix++) unique = `${slug}-${suffix}`;
    result.add(unique);
  }
  return result;
}

let localLinks = 0;
for (const [file, lines] of documents) {
  for (const { text, line } of lines) {
    for (const [, href] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) continue;
      localLinks++;
      const [pathPart, fragment] = href.split('#', 2);
      let target;
      let anchor;
      try {
        target = pathPart
          ? resolve(root, dirname(file), decodeURIComponent(pathPart))
          : resolve(root, file);
        anchor = fragment && decodeURIComponent(fragment);
      } catch {
        report(file, line, `Invalid link encoding: ${href}`);
        continue;
      }
      if (!existsSync(target)) {
        report(file, line, `Local link target is missing: ${href}`);
      } else if (anchor && extname(target).toLowerCase() === '.md') {
        const targetFile = relative(root, target).replaceAll('\\', '/');
        const targetLines = documents.get(targetFile) ?? visibleLines(read(targetFile));
        if (!anchors(targetLines).has(anchor)) {
          report(file, line, `Markdown heading is missing: ${href}`);
        }
      }
    }
  }
}

function collect(file, pattern, description) {
  const ids = new Map();
  for (const { text, line } of documents.get(file) ?? []) {
    const match = text.match(pattern);
    if (!match) continue;
    const id = match[1];
    if (ids.has(id)) {
      report(file, line, `Duplicate ${description} ${id} (first defined at line ${ids.get(id)}).`);
    } else ids.set(id, line);
  }
  if (!ids.size) report(file, 1, `No ${description} found.`);
  return ids;
}

const requirements = collect('DESIGN.md', /^\|\s*([A-Z]+-\d{2})\s*\|/, 'requirement ID');
const endpoints = collect('ENDPOINTS.md', /^-\s+\*\*(EP-[A-Z]+-\d{2})\b/, 'endpoint ID');
const ui = collect('SCREEN-SPEC.md', /^\|\s*(?:\[[ xX]\]\s*)?(UI-\d{2})\s*\|/, 'UI ID');
const mapped = collect('SCREEN-SPEC.md', /^\|\s*[^|]+\|\s*(UI-\d{2})\s*\|/, 'UI mapping');

function checkRequirements(file, line, text) {
  for (const [, prefix, start, end] of text.matchAll(/\b([A-Z]+)-(\d{2})(?:~(\d{2}))?\b/g)) {
    const first = Number(start);
    const last = end === undefined ? first : Number(end);
    if (last < first) {
      report(file, line, `Invalid requirement range: ${prefix}-${start}~${end}`);
      continue;
    }
    for (let number = first; number <= last; number++) {
      const id = `${prefix}-${String(number).padStart(2, '0')}`;
      if (!requirements.has(id)) report(file, line, `Unknown requirement ID: ${id}`);
    }
  }
}

for (const { text, line } of documents.get('ENDPOINTS.md') ?? []) {
  const match = text.match(/^-\s+\*\*(EP-[A-Z]+-\d{2})\s+\(([^)]+)\)/);
  if (match) checkRequirements('ENDPOINTS.md', line, match[2]);
}

for (const { text, line } of documents.get('SCREEN-SPEC.md') ?? []) {
  const screen = text.match(/^\|\s*(?:\[[ xX]\]\s*)?UI-\d{2}\s*\|[^|]+\(([^)]+)\)\s*\|/);
  if (screen) checkRequirements('SCREEN-SPEC.md', line, screen[1]);

  const mapping = text.match(/^\|\s*[^|]+\|\s*(UI-\d{2})\s*\|\s*([^|]*)\|/);
  if (!mapping) continue;
  const [, id, targets] = mapping;
  if (!ui.has(id)) report('SCREEN-SPEC.md', line, `Undefined UI ID in mapping: ${id}`);
  const references = targets.match(/\bEP-[A-Z]+-\d{2}\b/g) ?? [];
  if (references.length === 0) report('SCREEN-SPEC.md', line, `No endpoint ID mapped to ${id}.`);
  for (const reference of references) {
    if (!endpoints.has(reference)) report('SCREEN-SPEC.md', line, `Unknown endpoint ID: ${reference}`);
  }
  checkRequirements('SCREEN-SPEC.md', line, targets.replace(/\bEP-[A-Z]+-\d{2}\b/g, ''));
}
for (const [id, line] of ui) {
  if (!mapped.has(id)) report('SCREEN-SPEC.md', line, `Missing endpoint mapping for ${id}.`);
}

function checkReferencedIds(file) {
  for (const { text, line } of documents.get(file) ?? []) {
    for (const [, group, start, end] of text.matchAll(/\bEP-([A-Z]+)-(\d{2})(?:~(\d{2}))?\b/g)) {
      const first = Number(start);
      const last = end === undefined ? first : Number(end);
      if (last < first) {
        report(file, line, `Invalid endpoint range: EP-${group}-${start}~${end}`);
        continue;
      }
      for (let number = first; number <= last; number++) {
        const id = `EP-${group}-${String(number).padStart(2, '0')}`;
        if (!endpoints.has(id)) report(file, line, `Unknown endpoint ID: ${id}`);
      }
    }
    for (const [, start, end] of text.matchAll(/\bUI-(\d{2})(?:~(\d{2}))?\b/g)) {
      const first = Number(start);
      const last = end === undefined ? first : Number(end);
      if (last < first) {
        report(file, line, `Invalid UI range: UI-${start}~${end}`);
        continue;
      }
      for (let number = first; number <= last; number++) {
        const id = `UI-${String(number).padStart(2, '0')}`;
        if (!ui.has(id)) report(file, line, `Unknown UI ID: ${id}`);
      }
    }
  }
}

for (const file of ['AGENTS.md', 'DEVELOPMENT-HARNESS.md', 'PROGRESS.md']) {
  checkReferencedIds(file);
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(
    `Documentation check passed: ${requirements.size} requirements, ${endpoints.size} endpoint checks, ` +
    `${mapped.size} UI mappings, ${localLinks} local links.`,
  );
}
