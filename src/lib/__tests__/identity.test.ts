import { describe, expect, it } from '@jest/globals';

import { describeUser, hasPassword } from '@/lib/identity';

import type { User } from '@supabase/supabase-js';

const user = (fields: Partial<User>) => ({ app_metadata: {}, user_metadata: {}, ...fields }) as User;

describe('describeUser', () => {
  it('uses the name Apple or Google handed over', () => {
    const relayed = user({ email: 'x7k2q@privaterelay.appleid.com', user_metadata: { full_name: ' Maryam Ali ' } });
    expect(describeUser(relayed)).toEqual({
      name: 'Maryam Ali',
      email: 'x7k2q@privaterelay.appleid.com',
      monogram: 'M',
    });
  });

  it('falls back to the address, and then to a plain label', () => {
    expect(describeUser(user({ email: 'maryam@example.com' }))).toMatchObject({ name: 'Maryam', monogram: 'M' });
    expect(describeUser(user({ user_metadata: { full_name: 7 } }))).toEqual({ name: 'Your account', email: '', monogram: '?' });
    expect(describeUser(null)).toMatchObject({ name: 'Your account' });
  });
});

describe('hasPassword', () => {
  it('is false only for an account made with Apple or Google alone', () => {
    expect(hasPassword(user({ app_metadata: { providers: ['google'] } }))).toBe(false);
    expect(hasPassword(user({ app_metadata: { providers: ['apple', 'google'] } }))).toBe(false);
    expect(hasPassword(user({ app_metadata: { providers: ['email'] } }))).toBe(true);
    expect(hasPassword(user({ app_metadata: { providers: ['google', 'email'] } }))).toBe(true);
  });

  it('keeps the row when the account does not say', () => {
    expect(hasPassword(user({}))).toBe(true);
    expect(hasPassword(user({ app_metadata: { providers: [] } }))).toBe(true);
  });
});
