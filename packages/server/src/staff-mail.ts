import type { EmailTransport } from '@masthead/core';
import type { Ctx } from './env';

/**
 * How mail reaches staff: sign-in links, invites and notices. EMAIL_FROM_STAFF gives it a sender of
 * its own, so a sign-in link does not depend on how mailboxes rate the newsletter's domain. Without
 * it, staff get their mail from EMAIL_FROM like everyone else. Null when email is not set up.
 */
export function staffMailer({ options, env }: Pick<Ctx, 'options' | 'env'>): { transport: EmailTransport; from: string } | null {
    const main = options.email?.(env) ?? null;
    const transport = env.EMAIL_FROM_STAFF ? (options.staffEmail?.(env) ?? main) : main;
    const from = env.EMAIL_FROM_STAFF || env.EMAIL_FROM;
    return transport && from ? { transport, from } : null;
}
