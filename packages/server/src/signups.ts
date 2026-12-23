import type { Env } from './env';
import { hmac, HttpError, now } from './util';

/**
 * Guards on the public signup form. A signup sends an email to whatever
 * address was typed, so without limits anyone can make the blog mail
 * strangers, who then mark it as spam.
 */

/** Signups one network may make: enough for an office, useless for a bot. */
const PER_NETWORK = [
    { max: 5, ms: 60 * 60_000 },
    { max: 20, ms: 24 * 60 * 60_000 }
];
/** Confirmation emails one address may get. */
const PER_ADDRESS = [
    { max: 1, ms: 10 * 60_000 },
    { max: 3, ms: 24 * 60 * 60_000 }
];
const KEEP_MS = 7 * 24 * 60 * 60_000;
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const CHALLENGE_ACTION = 'subscribe';

/** Records one attempt under `key`, unless a limit is already reached. One statement per step, so racing requests cannot both slip under it by much. */
async function allow(db: D1Database, key: string, limits: { max: number; ms: number }[], at = Date.now()): Promise<boolean> {
    const since = (ms: number) => new Date(at - ms).toISOString();
    const conditions = limits.map(() => '(SELECT COUNT(*) FROM signup_attempts WHERE key = ? AND at > ?) < ?').join(' AND ');
    const res = await db
        .prepare(`INSERT INTO signup_attempts (key, at) SELECT ?, ? WHERE ${conditions}`)
        .bind(key, new Date(at).toISOString(), ...limits.flatMap(l => [key, since(l.ms), l.max]))
        .run();
    return res.meta.changes > 0;
}

/** Refuses a network that signs up too often. The address is stored only as a keyed hash, for a week (database backups keep it as long as they are kept). */
export async function limitNetwork(req: Request, env: Env, db: D1Database): Promise<void> {
    const ip = req.headers.get('cf-connecting-ip');
    if (!ip) return;
    // An IPv6 customer holds a whole /64, so that is the network.
    const network = ip.includes(':') ? ipv6Prefix(ip) : ip;
    if (!(await allow(db, `ip:${await hmac(env.SECRET, `signup-ip:${network}`)}`, PER_NETWORK))) throw new HttpError(429, 'Too many sign-ups from your network. Try again later.');
}

function ipv6Prefix(ip: string): string {
    const [head, tail] = ip.toLowerCase().split('::');
    const left = head ? head.split(':') : [];
    const right = tail ? tail.split(':') : [];
    const all = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
    return all.slice(0, 4).map(p => p.replace(/^0+(?=.)/, '')).join(':');
}

/** Whether this address may get another confirmation email now. */
export async function mayConfirm(db: D1Database, memberId: string): Promise<boolean> {
    return allow(db, `member:${memberId}`, PER_ADDRESS);
}

export async function pruneSignupAttempts(db: D1Database): Promise<void> {
    await db.prepare('DELETE FROM signup_attempts WHERE at < ?').bind(new Date(Date.parse(now()) - KEEP_MS).toISOString()).run();
}

/**
 * Cloudflare Turnstile, when its site key and secret are both set: the form
 * must bring a token. A secret alone is ignored, since no form could pass. If Cloudflare cannot be asked, the signup goes on under the limits.
 */
export async function verifyChallenge(req: Request, env: Env, token: unknown): Promise<void> {
    if (!env.TURNSTILE_SECRET) return;
    if (!env.TURNSTILE_SITE_KEY) {
        console.error('TURNSTILE_SECRET is set without TURNSTILE_SITE_KEY: signups are not checked');
        return;
    }
    if (typeof token !== 'string' || !token) throw new HttpError(403, 'Signing up needs a quick check that you are a person. Turn on JavaScript, reload the page and try again.');
    let result: { success?: boolean; action?: string; 'error-codes'?: string[] };
    try {
        const form = new FormData();
        form.append('secret', env.TURNSTILE_SECRET);
        form.append('response', token.slice(0, 2048));
        const ip = req.headers.get('cf-connecting-ip');
        if (ip) form.append('remoteip', ip);
        const res = await fetch(VERIFY_URL, { method: 'POST', body: form, signal: AbortSignal.timeout(5000) });
        result = await res.json();
    } catch (err: any) {
        console.warn(`signup challenge could not be checked: ${err?.message ?? err}`);
        return;
    }
    // A wrong secret is our mistake, not the reader's.
    if (result['error-codes']?.some(c => /^(missing|invalid)-input-secret$|^internal-error$/.test(c))) {
        console.error('signup challenge misconfigured or unavailable', result['error-codes']);
        return;
    }
    // Cloudflare's test keys answer without an action.
    if (!result.success || (result.action && result.action !== CHALLENGE_ACTION)) throw new HttpError(403, 'That check did not pass. Reload the page and try again.');
}
