import { readdir, readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';

const root = process.cwd();
const ignored = new Set(['node_modules', 'dist', '.git', '.gradle', 'target', 'coverage']);
const errors = [];

async function walk(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    if (item.isDirectory()) {
      if (!ignored.has(item.name)) await walk(join(dir, item.name));
      continue;
    }
    const path = join(dir, item.name);
    if (['.ts', '.tsx'].includes(extname(item.name)) || item.name === 'tsconfig.json') {
      errors.push(path.slice(root.length + 1));
    }
    // Do not scan this policy script's own regular-expression literal.
    if (path !== join(root, 'scripts', 'verify-no-ts.js') &&
        ['.vue', '.js', '.mjs', '.html'].includes(extname(item.name))) {
      const source = await readFile(path, 'utf8');
      if (/lang\s*=\s*["']ts["']/.test(source)) errors.push(path.slice(root.length + 1) + ' (lang="ts")');
    }
  }
}

await walk(root);
if (errors.length) {
  console.error('Zero-TypeScript policy failed:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('Zero-TypeScript policy passed.');
