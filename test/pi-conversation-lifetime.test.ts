import { describe, expect, it } from 'vitest';
import { expectNoTrouble, type PiSession } from './hooks/fake-pi.js';
import { conversationPi, holds, inherited } from './pi-conversation-fixtures.js';

async function session(): Promise<PiSession> {
  const pi = await conversationPi();
  holds(pi, 100_000);
  return pi;
}

describe('the size a main pi session reports', () => {
  it.each(['update', 'end'] as const)('is taken away at the first %s of the bash command', async (phase) => {
    const pi = await session();
    await pi.toolCall('bash', '', 'first');
    await pi.toolExecution(phase, 'bash', 'first');
    expect(inherited()).toBeUndefined();
    expectNoTrouble(pi);
  });

  it('stays until each bash command of one reply has started or ended', async () => {
    const pi = await session();
    for (const id of ['first', 'second', 'blocked']) await pi.toolCall('bash', '', id);
    await pi.toolExecution('end', 'bash', 'blocked');
    await pi.toolExecution('update', 'bash', 'first');
    await pi.toolExecution('end', 'bash', 'first');
    expect(inherited()).toBeDefined();
    await pi.toolExecution('update', 'bash', 'second');
    expect(inherited()).toBeUndefined();
    expectNoTrouble(pi);
  });

  it('stays for a bash command that has not started when another tool runs', async () => {
    const pi = await session();
    await pi.toolCall('bash', '', 'first');
    await pi.toolExecution('update', 'subagent', 'other');
    await pi.toolExecution('end', 'subagent', 'other');
    expect(inherited()).toBeDefined();
  });

  it('says how often the conversation was compacted', async () => {
    const pi = await session();
    pi.branch = [{ type: 'compaction' }, { type: 'message' }, { type: 'compaction' }];
    await pi.toolCall('bash', '');
    expect(inherited()).toMatchObject({ compactions: 2 });
    expectNoTrouble(pi);
  });
});
