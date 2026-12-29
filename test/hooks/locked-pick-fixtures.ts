import { write } from './lw-write-helpers.js';

export const LABEL = '🔒 [locked-test]';

/** A work item for a picked finding inside a locked test; `whole` is the scope on a large task. */
export function addPickedItem(s: { repo: string; scope?: 'whole' }, text: string) {
  const slice = s.scope ? ['--slice', s.scope] : [];
  write(s.repo, ['add', 'work-item', '--tag', 'locked-test', '--from', 'Reviewer', ...slice], `${text}\n`);
}
