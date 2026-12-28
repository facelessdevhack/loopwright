import { describe, expect, it } from 'vitest';
import { readSkill } from './helpers.js';

const confirm = readSkill('plan').split('## 7.')[1]!.split('## Fix tasks')[0]!;

describe('the plan skill after the yes', () => {
  it.each([
    ['sets the plan confirmed', 'set plan confirmed'],
    ['updates the base commit', 'git rev-parse HEAD'],
  ])('%s before the fresh session offer, which moves the task on', (_what, step) => {
    const offer = confirm.indexOf('follows "Fresh session offer"');
    expect(offer).toBeGreaterThan(-1);
    expect(confirm.indexOf(step)).toBeGreaterThan(-1);
    expect(confirm.indexOf(step)).toBeLessThan(offer);
  });
});
