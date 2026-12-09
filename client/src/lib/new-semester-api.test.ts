import { startNewSemester } from './api';
import { wallSemester } from '../testing/fixtures';

const empty = { ...wallSemester, courses: [], tasks: [], weekHours: [], semesterStartDate: null };
const fetchMock = jest.fn();
const originalFetch = globalThis.fetch;
const reply = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as Response;
beforeEach(() => { fetchMock.mockReset(); globalThis.fetch = fetchMock; });
afterAll(() => { globalThis.fetch = originalFetch; });

test('posts explicit confirmation and adopts the returned empty semester', async () => {
  fetchMock.mockResolvedValue(reply(empty));
  await expect(startNewSemester()).resolves.toEqual(empty);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toMatch(/\/semester\/new$/);
  expect(options.method).toBe('POST');
  expect(JSON.parse(options.body)).toEqual({ confirm: true });
});

test.each([
  wallSemester,
  { ...empty, semesterStartDate: '2026-09-01' },
  { ...empty, weekHours: [{ week: 4, hours: 5 }] },
  { ...empty, weekHours: undefined },
  {},
])('does not adopt an unconfirmed or malformed reset response', async body => {
  fetchMock.mockResolvedValue(reply(body));
  await expect(startNewSemester()).rejects.toThrow();
});

test('reports a server failure without retrying or clearing locally', async () => {
  fetchMock.mockResolvedValue(reply({ error: 'Reset unavailable' }, 503));
  await expect(startNewSemester()).rejects.toThrow('Reset unavailable');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('propagates an unreachable server', async () => {
  fetchMock.mockRejectedValue(new Error('Offline'));
  await expect(startNewSemester()).rejects.toThrow('Could not reach the server');
});
