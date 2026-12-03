import { buildMatchPrompt, matchEventToTask, parseMatch, MatchError } from '../ai/descriptions';
import type { ModelClient } from '../ai/model';

/**
 * Issue #248 option c: the model only picks WHICH event matches an assignment.
 * It never writes the description. So the answer is checked against a fixed
 * shape here: an event id the model invented, or an unreadable answer, is
 * refused, and the caller falls back to no match.
 */

const candidates = [
  { eventId: 'e1', title: 'Lab 2: Layout is due' },
  { eventId: 'e2', title: 'Quiz 3 is due' },
];

describe('parseMatch', () => {
  it('keeps an event id that is one of the candidates', () => {
    expect(parseMatch('{"eventId":"e1"}', candidates)).toEqual({ eventId: 'e1' });
  });

  it('turns a null answer into no match', () => {
    expect(parseMatch('{"eventId":null}', candidates)).toEqual({ eventId: null });
  });

  it('refuses an event id the model invented', () => {
    expect(parseMatch('{"eventId":"made-up"}', candidates)).toEqual({ eventId: null });
  });

  it('reads an answer wrapped in prose or a code fence', () => {
    expect(parseMatch('The match is: {"eventId":"e2"}', candidates)).toEqual({ eventId: 'e2' });
    expect(parseMatch('```json\n{"eventId":"e1"}\n```', candidates)).toEqual({ eventId: 'e1' });
  });

  it('throws when the answer is not an object at all', () => {
    expect(() => parseMatch('e1', candidates)).toThrow(MatchError);
    expect(() => parseMatch('[{"eventId":"e1"}]', candidates)).toThrow(MatchError);
  });
});

describe('buildMatchPrompt', () => {
  it('names the assignment and every candidate id, and treats them as data', () => {
    const prompt = buildMatchPrompt({ title: 'Lab 2: Layout', candidates });
    expect(prompt).toContain('Lab 2: Layout');
    expect(prompt).toContain('e1: Lab 2: Layout is due');
    expect(prompt).toContain('e2: Quiz 3 is due');
  });
});

describe('matchEventToTask', () => {
  it('asks the model and returns the checked answer', async () => {
    const model: ModelClient = { complete: async () => '{"eventId":"e1"}' };
    await expect(matchEventToTask(model, { title: 'Lab 2: Layout', candidates })).resolves.toEqual({ eventId: 'e1' });
  });

  it('returns no match when the model names an unknown event', async () => {
    const model: ModelClient = { complete: async () => '{"eventId":"nope"}' };
    await expect(matchEventToTask(model, { title: 'Lab 2: Layout', candidates })).resolves.toEqual({ eventId: null });
  });
});
