import { expect, it } from 'vitest';
import { expectNoTrouble, startPi } from './fake-pi.js';
import { buildTask } from './stop-gate-helpers.js';

// Node refuses these, so pi's own tool reports them: https://nodejs.org/api/url.html#urlfileurltopathurl-options
it.each(['file:///%zz', 'file:///test%2Ft.test.ts'])(
  '%s, which names no file, is left to pi without a warning, while a locked test stays blocked',
  async (path) => {
    const pi = await startPi(buildTask());
    for (const tool of ['edit', 'write']) {
      expect(await pi.toolCall(tool, path)).toBeNull();
      expect(await pi.toolCall(tool, 'test/t.test.ts')).toContain('locked acceptance test');
    }
    expectNoTrouble(pi);
  },
);
