import { mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copiedTask } from './copied-task.js';
import { makeRepo } from './helpers.js';

describe('links in a copied sample task', () => {
  it('points an absolute link into the original at the copy, and leaves the original unchanged', () => {
    let built = '';
    const copy = copiedTask('links', () => {
      built = makeRepo();
      mkdirSync(join(built, 'sub'));
      writeFileSync(join(built, 'sub/a.txt'), basename(built));
      symlinkSync(join(built, 'sub/a.txt'), join(built, 'file-link'), 'file');
      symlinkSync(join(built, 'sub'), join(built, 'folder-link'), 'junction');
      return built;
    });

    for (const link of ['file-link', 'folder-link/a.txt']) {
      expect(realpathSync.native(join(copy, link))).toBe(join(copy, 'sub', 'a.txt'));
    }
    expect(readFileSync(join(built, 'sub/a.txt'), 'utf8')).toBe(basename(built));
  });
});
