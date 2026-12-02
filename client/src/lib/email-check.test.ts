import { checkEmail } from './email-check';

describe('email domain checks', () => {
  it.each([
    ['student@calvin.rxu', 'calvin.edu'],
    ['student@gmial.com', 'gmail.com'],
    ['student@GMAIL.CMO', 'gmail.com'],
    ['student@mail.com', 'gmail.com'],
  ])('suggests the nearest known domain for %s', (email, domain) => {
    expect(checkEmail(email)).toEqual({ kind: 'suggestion', domain });
  });

  it.each(['calvin.edu', 'gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'icloud.com', 'school.org', 'school.uk', 'school.de', 'school.ai', 'students.calvin.edu'])('does not warn for %s', (domain) => {
    expect(checkEmail(`student@${domain}`)).toBeNull();
  });

  it('warns about an uncommon ending when no known domain is close', () => {
    expect(checkEmail('student@odd.tld')).toEqual({ kind: 'ending', ending: 'tld' });
  });
});
