import { clearSampleSemester } from './api';
import { hasSample } from './sample';
import { semester as sample } from '../data/semester';
import { wallSemester } from '../testing/fixtures';

/**
 * clearSampleSemester: POST /semester/sample/clear (#262), and hasSample,
 * which decides when the Clear sample banner shows. The server's side is
 * tested in server/src/__tests__/clear-sample.test.ts.
 */

const reply = (body: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => body }) as Response;

const fetchMock = jest.fn();
const realFetch = globalThis.fetch;
const emptied = { ...sample, courses: [], tasks: [] };

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = realFetch;
});

describe('clearSampleSemester', () => {
  it('POSTs to /semester/sample/clear and returns the semester left', async () => {
    fetchMock.mockResolvedValue(reply(emptied));
    await expect(clearSampleSemester()).resolves.toEqual(emptied);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/semester\/sample\/clear$/);
    expect(options.method).toBe('POST');
  });

  it('fetches the saved semester when it was already cleared (409)', async () => {
    fetchMock.mockResolvedValueOnce(reply({ error: 'There is no sample semester to clear' }, 409));
    fetchMock.mockResolvedValueOnce(reply(emptied));
    await expect(clearSampleSemester()).resolves.toEqual(emptied);
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/semester$/);
  });

  it('rejects with the server message on other errors', async () => {
    fetchMock.mockResolvedValue(reply({ error: 'Database unavailable' }, 503));
    await expect(clearSampleSemester()).rejects.toThrow('Database unavailable');
  });
});

describe('hasSample', () => {
  it('is true for the sample, false for a semester the student built', () => {
    expect(hasSample(sample)).toBe(true);
    expect(hasSample(wallSemester)).toBe(false);
    expect(hasSample(emptied)).toBe(false);
  });

  it('stays true while any sample task is left next to the student’s own', () => {
    const own = { ...sample.tasks[0], id: 'cs262-syl-1', title: 'My own essay' };
    expect(hasSample({ ...sample, tasks: [own, sample.tasks[1]] })).toBe(true);
    expect(hasSample({ ...sample, tasks: [own] })).toBe(false);
  });
});
