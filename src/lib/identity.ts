import type { User } from '@supabase/supabase-js';

/**
 * Who the account belongs to, as Settings names them. Apple and Google hand over a name; an email
 * account has none, so the part before the @ stands in for it. With Apple's private relay that part
 * is random letters, which is why the handed-over name comes first.
 */
export function describeUser(user: User | null) {
  const email = user?.email ?? '';
  const handle = email.split('@')[0] ?? '';
  const metadata = user?.user_metadata as { full_name?: unknown } | undefined;
  const fullName = typeof metadata?.full_name === 'string' ? metadata.full_name.trim() : '';
  return {
    name: fullName || (handle ? handle.charAt(0).toUpperCase() + handle.slice(1) : 'Your account'),
    email,
    monogram: (fullName || handle || '?').charAt(0).toUpperCase(),
  };
}

/**
 * Whether the account signs in with a password. One made with Apple or Google has none, so there is
 * nothing for "Change password" to change. An account that doesn't say how it signs in is taken to
 * have one: a row too many is a smaller fault than no way to change a password.
 */
export function hasPassword(user: User | null): boolean {
  const providers = user?.app_metadata.providers as unknown;
  return !Array.isArray(providers) || providers.length === 0 || providers.includes('email');
}
