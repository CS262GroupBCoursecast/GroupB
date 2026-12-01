import { createModelClient, ModelError, readModelText } from '../ai/model';
import { buildPrompt } from '../ai/syllabus-reading';

/**
 * The model client (issue #145). fetch is replaced here, so no service is
 * called and no key is needed.
 */

const ENV = {
  AI_BASE_URL: 'https://ai.example.test/api/v1/',
  AI_API_KEY: 'test-key-not-real',
  AI_MODEL: 'test-model',
};

/** The parts of a fetch Response the client reads. */
const reply = (body: string, status = 200) =>
  ({ ok: status < 400, status, text: async () => body }) as Response;

/** A streamed answer in the shape Calvin's service sends, split across lines. */
const streamed = (...pieces: string[]) =>
  [
    ...pieces.map((p) => `data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}`),
    'data: [DONE]',
    '',
  ].join('\n\n');

describe('readModelText', () => {
  it('joins the pieces of a streamed answer', () => {
    expect(readModelText(streamed('{"a":', '1}'))).toBe('{"a":1}');
  });

  it('understands CRLF line endings and ignores lines that are not data', () => {
    const body = ': keep-alive\r\n' + streamed('he', 'llo').replace(/\n/g, '\r\n');
    expect(readModelText('data: {"choices":[{"delta":{"role":"assistant"}}]}\r\n' + body)).toBe('hello');
  });

  it('skips a data line that is not JSON', () => {
    expect(readModelText(`data: not json\n\n${streamed('ok')}`)).toBe('ok');
  });

  it('reads a stream that opens with a comment line before any data', () => {
    expect(readModelText(': keep-alive\n\n: still working\n\n' + streamed('hel', 'lo'))).toBe('hello');
    expect(readModelText('\n\nevent: message\n' + streamed('ok'))).toBe('ok');
  });

  it('joins the data lines of one event with a newline', () => {
    const event = 'data: {"choices":[{"delta":\ndata: {"content":"hi"}}]}\n\n';
    expect(readModelText(event + 'data: [DONE]\n\n')).toBe('hi');
  });

  it('reads a stream that has no blank line between events', () => {
    const body = ['a', 'b'].map((p) => `data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}`).join('\n');
    expect(readModelText(body + '\ndata: [DONE]')).toBe('ab');
  });

  it('reads a plain, non-streamed answer', () => {
    const body = JSON.stringify({ choices: [{ message: { content: '{"a":1}' } }] });
    expect(readModelText(body)).toBe('{"a":1}');
  });

  it.each([['', 'nothing'], ['not json', 'not JSON'], ['{"choices":[]}', 'no choices'], [streamed(), 'a stream with no text']])(
    'rejects an empty answer (%#: %s)',
    (body) => {
      expect(() => readModelText(body)).toThrow(ModelError);
    }
  );
});

describe('createModelClient', () => {
  let warning: jest.SpyInstance;
  beforeEach(() => { warning = jest.spyOn(console, 'warn').mockImplementation(() => {}); });
  afterEach(() => { warning.mockRestore(); });

  it('logs the provider error message and status on 400, but throws only a safe ModelError', async () => {
    const fetchMock = jest.fn().mockResolvedValue(reply('{"error":{"message":"Model not found"}}', 400));
    const client = createModelClient(ENV as NodeJS.ProcessEnv, fetchMock as typeof fetch);
    await expect(client!.complete('Read this')).rejects.toThrow(ModelError);
    expect(warning).toHaveBeenCalledWith('[ai] provider answered 400: Model not found');
  });

  it.each([
    ['error string', '{"error":"Unsupported parameter response_format"}'],
    ['detail', '{"detail":"Unsupported parameter response_format"}'],
    ['top-level message', '{"message":"Unsupported parameter response_format"}'],
  ])('reads a provider reason from %s', async (_name, body) => {
    const client = createModelClient(ENV as NodeJS.ProcessEnv, jest.fn().mockResolvedValue(reply(body, 422)) as typeof fetch);
    await expect(client!.complete('Read this')).rejects.toThrow('422');
    expect(warning).toHaveBeenCalledWith('[ai] provider answered 422: Unsupported parameter response_format');
  });

  it.each([
    ['Model not found', 'Model not found'],
    [`The model \`${ENV.AI_MODEL}\` does not exist or you do not have access to it.`,
      'The model `[redacted]` does not exist or you do not have access to it.'],
  ])('preserves readable provider diagnostics with a real syllabus prompt: %s', async (message, expected) => {
    const prompt = buildPrompt('CS 262 Software Engineering\nQuizzes on Friday after class\nProject due in week 12');
    const client = createModelClient(ENV as NodeJS.ProcessEnv, jest.fn().mockResolvedValue(reply(JSON.stringify({ error: { message } }), 400)) as typeof fetch);
    await expect(client!.complete(prompt)).rejects.toThrow(ModelError);
    expect(warning).toHaveBeenCalledWith(`[ai] provider answered 400: ${expected}`);
  });

  it.each([
    ['QUiZZES on Friday AFTER class', '[redacted]'],
    ['Quizzes, on Friday; after', '[redacted]'],
    ['Quizzes on Friday', 'Quizzes on Friday'],
    ['Quizzes Friday after class', 'Quizzes Friday after class'],
    ['Quizzes on Friday after class; then Project due in week 12', '[redacted]; then [redacted]'],
  ])('redacts only consecutive prompt runs of at least four words: %s', async (echo, expected) => {
    const prompt = buildPrompt('CS 262 Software Engineering\nQuizzes on Friday after class\nProject due in week 12');
    const message = `Rejected input: ${echo}. Try again.`;
    const client = createModelClient(ENV as NodeJS.ProcessEnv, jest.fn().mockResolvedValue(reply(JSON.stringify({ error: { message } }), 400)) as typeof fetch);
    await expect(client!.complete(prompt)).rejects.toThrow(ModelError);
    expect(warning).toHaveBeenCalledWith(`[ai] provider answered 400: Rejected input: ${expected}. Try again.`);
  });

  it('redacts settings and echoed prompt fragments, flattens control characters and bounds the log', async () => {
    const prompt = 'Read private syllabus: ZEBRA987 quizzes on Friday';
    const message = `Rejected ${ENV.AI_API_KEY} ${ENV.AI_BASE_URL} ${ENV.AI_MODEL}\nZEBRA987 quizzes on Friday\u001b[31m ` + 'x'.repeat(800);
    const client = createModelClient(ENV as NodeJS.ProcessEnv, jest.fn().mockResolvedValue(reply(JSON.stringify({ error: { message } }), 400)) as typeof fetch);
    const error = await client!.complete(prompt).catch((e: Error) => e);
    expect(error).toBeInstanceOf(ModelError);
    const logged = warning.mock.calls[0]?.[0] as string;
    expect(logged).toContain('400');
    for (const text of [ENV.AI_API_KEY, ENV.AI_BASE_URL, ENV.AI_MODEL, 'ZEBRA987', 'Friday', '\n', '\u001b']) expect(logged).not.toContain(text);
    expect(logged.length).toBeLessThanOrEqual(540);
    expect((error as Error).message).not.toContain('Rejected');
  });

  it.each(['<html>proxy failure</html>', '{"error":{"message":17}}', 'null'])('does not log arbitrary bodies without a provider message (%s)', async (body) => {
    const client = createModelClient(ENV as NodeJS.ProcessEnv, jest.fn().mockResolvedValue(reply(body, 503)) as typeof fetch);
    await expect(client!.complete('Read this')).rejects.toThrow(ModelError);
    expect(warning).toHaveBeenCalledWith('[ai] provider answered 503: No provider error message available.');
  });

  it('still reports the status if the error body cannot be read', async () => {
    const broken = { ok: false, status: 502, text: async () => { throw new Error('private connection details'); } } as unknown as Response;
    const client = createModelClient(ENV as NodeJS.ProcessEnv, jest.fn().mockResolvedValue(broken) as typeof fetch);
    await expect(client!.complete('Read this')).rejects.toThrow('502');
    expect(warning).toHaveBeenCalledWith('[ai] provider answered 502: No provider error message available.');
  });

  it.each(['AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL'])('is null when %s is missing', (name) => {
    expect(createModelClient({ ...ENV, [name]: undefined } as NodeJS.ProcessEnv)).toBeNull();
    expect(createModelClient({ ...ENV, [name]: '  ' } as NodeJS.ProcessEnv)).toBeNull();
  });

  it('is null with no settings at all', () => {
    expect(createModelClient({} as NodeJS.ProcessEnv)).toBeNull();
  });

  it('sends the prompt to the chat-completions address with the key and the model', async () => {
    const fetchMock = jest.fn().mockResolvedValue(reply(streamed('{"ok":true}')));
    const client = createModelClient(ENV as NodeJS.ProcessEnv, fetchMock as typeof fetch);

    const answer = await client!.complete('Read this');

    expect(answer).toBe('{"ok":true}');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://ai.example.test/api/v1/chat/completions'); // trailing slash removed
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer test-key-not-real');
    expect(JSON.parse(init.body)).toEqual({
      model: 'test-model',
      messages: [{ role: 'user', content: 'Read this' }],
      stream: false,
      response_format: { type: 'json_object' },
    });
  });

  it('says the service could not be reached, without the address or the key', async () => {
    const fetchMock = jest.fn().mockRejectedValue(new Error('connect ECONNREFUSED ai.example.test test-key-not-real'));
    const client = createModelClient(ENV as NodeJS.ProcessEnv, fetchMock as typeof fetch);

    const error = await client!.complete('x').catch((e: Error) => e);

    expect(error).toBeInstanceOf(ModelError);
    expect((error as Error).message).toMatch(/could not be reached/);
    expect((error as Error).message).not.toContain('example.test');
    expect((error as Error).message).not.toContain('test-key-not-real');
  });

  it('turns an error while the body is read into a ModelError, without the address or the key', async () => {
    const dying = {
      ok: true,
      status: 200,
      text: async () => {
        throw new Error('terminated: socket hang up https://ai.example.test/api/v1 test-key-not-real');
      },
    } as unknown as Response;
    const fetchMock = jest.fn().mockResolvedValue(dying);
    const client = createModelClient(ENV as NodeJS.ProcessEnv, fetchMock as typeof fetch);

    const error = await client!.complete('x').catch((e: Error) => e);

    expect(error).toBeInstanceOf(ModelError);
    expect((error as Error).message).toMatch(/stopped answering/);
    expect((error as Error).message).not.toContain('example.test');
    expect((error as Error).message).not.toContain('test-key-not-real');
  });

  it('reports a refusal from the service with its status', async () => {
    const fetchMock = jest.fn().mockResolvedValue(reply('{"error":"bad key test-key-not-real"}', 401));
    const client = createModelClient(ENV as NodeJS.ProcessEnv, fetchMock as typeof fetch);

    const error = await client!.complete('x').catch((e: Error) => e);

    expect(error).toBeInstanceOf(ModelError);
    expect((error as Error).message).toContain('401');
    expect((error as Error).message).not.toContain('test-key-not-real'); // the body is never passed on
  });
});
