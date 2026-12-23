import type { SearchEntry, ThemeContext } from '@masthead/core';
import { themeAssetsVersion } from '@masthead/render';
import { principal } from './auth';
import { siteSettings } from './content';
import { migrate } from './db';
import { analyticsConfig, capture, cleanAnalyticsId, distinctId } from './analytics';
import { webpVariant } from './images';
import { indexNowKey } from './indexnow';
import { confirmEmail } from './email';
import type { Ctx } from './env';
import { limitNetwork, mayConfirm, verifyChallenge } from './signups';
import { checkMemberToken, getMember, getMemberByExternalUuid, memberToken, requestSubscription, setStatus, type Attribution } from './members';
import { appUrl, mayEmail, recordEmailEvents, testMode } from './newsletter';
import { sequenceUnsubscribe } from './sequences';
import { SITE_PREFIX, edgeCache, edgeKey } from './publish';
import { redirectFor } from './redirects';
import { Router } from './router';
import { HttpError, body, escapeHtml as esc, html, isEmail, json, redirect } from './util';

export const MEDIA_PREFIX = 'media/';

const SECURITY_HEADERS = {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin'
};

/** Only the canonical host is indexable; previews and workers.dev answer with noindex. */
function robots(ctx: Ctx): Record<string, string> {
    return ctx.canonical ?? ctx.url.host === new URL(ctx.env.SITE_URL).host ? {} : { 'x-robots-tag': 'noindex, nofollow' };
}

/** Ghost-era address shapes that links and search engines still use, and where they live now. */
function legacyShape(path: string, base: string): string | null {
    if (!path.startsWith(base)) return null;
    const rest = path.slice(base.length);
    if (/^(tag|author)\/[^/]+\/rss\/?$/.test(rest)) return `${base}rss/`;
    const amp = rest.match(/^([^/]+)\/amp\/?$/);
    if (amp) return `${base}${amp[1]}/`;
    if (rest.endsWith('/index.html')) return `${base}${rest.slice(0, -'index.html'.length)}`;
    if (rest.endsWith('/') && /[A-Z]/.test(rest) && !rest.startsWith('assets/') && !rest.startsWith('content/')) return `${base}${rest.toLowerCase()}`;
    return null;
}

/** LinkedIn shows no image at all for a page with og:video, so its crawler gets the post without one, as the article it is. */
const LINKEDIN = /LinkedInBot/i;

export async function serveSite(req: Request, ctx: Ctx): Promise<Response> {
    const res = await siteFile(req, ctx);
    if (!res.body || !LINKEDIN.test(req.headers.get('user-agent') ?? '') || !(res.headers.get('content-type') ?? '').startsWith('text/html')) return res;
    return new HTMLRewriter()
        .on('meta[property^="og:video"]', {
            element(el) {
                el.remove();
            }
        })
        .on('meta[property="og:type"][content="video.other"]', {
            element(el) {
                el.setAttribute('content', 'article');
            }
        })
        .transform(res);
}

async function siteFile(req: Request, ctx: Ctx): Promise<Response> {
    const base = ctx.basePath;
    let path = decodeURIComponent(ctx.url.pathname);
    if (path === base.replace(/\/$/, '')) return redirect(base, 301);
    if (path === `${base}rss`) return redirect(`${base}rss/`, 301);
    if (path === `${base}page/1/`) return redirect(base, 301);
    const moved = legacyShape(path, base);
    if (moved) return redirect(`${moved}${ctx.url.search}`, 301);
    // The IndexNow key file, which proves this site asked for its pages to be recrawled.
    if (/^[0-9a-f]{32}\.txt$/.test(path.slice(base.length)) && path.slice(base.length, -4) === (await indexNowKey(ctx.env, ctx.db))) {
        return new Response(path.slice(base.length, -4), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=86400' } });
    }

    // A post asked for as Markdown (Accept: text/markdown) gets its .md copy, the way agents ask for it.
    if ((req.method === 'GET' || req.method === 'HEAD') && path.endsWith('/') && wantsMarkdown(req.headers.get('accept'))) {
        const slug = path.slice(base.length, -1);
        if (slug && !slug.includes('/') && !['page', 'tag', 'author', 'search', 'rss'].includes(slug) && (await ctx.env.BUCKET.head(`${SITE_PREFIX}${base.slice(1)}${slug}.md`))) {
            const res = await fromStorage(ctx, `${base.slice(1)}${slug}.md`, !robots(ctx)['x-robots-tag'], req, null);
            const out = new Response(res.body, res);
            out.headers.set('vary', 'Accept');
            out.headers.set('content-location', `${base}${slug}.md`);
            return out;
        }
    }

    let key: string;
    if (path === `${base}rss/`) key = `${base}rss/index.xml`;
    else if (path.endsWith('/')) key = `${path}index.html`;
    else if (/\.[a-z0-9]+$/i.test(path)) key = path;
    else {
        // No trailing slash: redirect when the directory version exists, the way Ghost does.
        const dir = await ctx.env.BUCKET.head(`${SITE_PREFIX}${path.slice(1)}/index.html`);
        if (dir) return redirect(`${path}/${ctx.url.search}`, 301);
        key = path;
    }
    key = key.replace(/^\/+/, '');

    // Theme files are requested with ?v=<content hash>; each version is its own cache entry and never changes.
    const version = key.startsWith(`${base.slice(1)}assets/`) ? ctx.url.searchParams.get('v') : null;

    // Served from the edge cache when possible: fresh for a minute, then refreshed in the background.
    const canonical = !robots(ctx)['x-robots-tag'];
    const cache = edgeCache();
    const cacheKey = version ? `${key}?v=${version}` : key;
    if (cache && req.method === 'GET') {
        const hit = await cache.match(edgeKey(cacheKey, canonical));
        const age = hit ? Date.now() - Number(hit.headers.get(CACHED_AT) ?? 0) : Infinity;
        if (hit && (version || age < EDGE_MAX_STALE_MS)) {
            if (!version && age > EDGE_FRESH_MS) ctx.exec.waitUntil(fromStorage(ctx, key, canonical, null, null).catch(() => {}));
            return notModified(req, hit.headers) ?? toBrowser(hit);
        }
    }
    return fromStorage(ctx, key, canonical, req, version);
}

/** True when the reader asks for Markdown ahead of HTML: "text/markdown", or a higher q than text/html. */
function wantsMarkdown(accept: string | null): boolean {
    if (!accept) return false;
    const q = (type: string) => {
        for (const part of accept.split(',')) {
            const [t, ...params] = part.trim().split(';');
            if (t.trim().toLowerCase() !== type) continue;
            const w = params.map(x => x.trim()).find(x => x.startsWith('q='));
            return w ? Number(w.slice(2)) || 0 : 1;
        }
        return null;
    };
    const md = q('text/markdown');
    return md !== null && md > 0 && md >= (q('text/html') ?? 0);
}

const EDGE_FRESH_MS = 60_000;
const EDGE_MAX_STALE_MS = 3_600_000;
const CACHED_AT = 'x-masthead-cached-at';
const BROWSER_CC = 'x-masthead-cache-control';

/** Reads a site file from storage, answers the reader (when there is one) and refreshes the edge copy. */
async function fromStorage(ctx: Ctx, key: string, canonical: boolean, req: Request | null, version: string | null): Promise<Response> {
    // Revalidation: weak ETags survive Cloudflare's compression, and Last-Modified
    // covers HTML, whose ETag Cloudflare drops when it may rewrite the page.
    const cached = req?.headers.get('if-none-match')?.split(',')[0]?.trim().replace(/^W\//, '').replace(/"/g, '');
    const since = !cached && req?.headers.get('if-modified-since') ? new Date(req.headers.get('if-modified-since')!) : null;
    // HTTP dates have whole seconds; R2 upload times have milliseconds.
    const onlyIf = cached ? { etagDoesNotMatch: cached } : since && !Number.isNaN(since.getTime()) ? { uploadedAfter: new Date(since.getTime() + 999) } : undefined;
    const obj = await ctx.env.BUCKET.get(`${SITE_PREFIX}${key}`, onlyIf ? { onlyIf } : undefined);
    const cache = edgeCache();
    if (obj === null) {
        if (cache) ctx.exec.waitUntil(cache.delete(edgeKey(key, canonical)));
        // Nothing lives here: an editor's redirect may. (Real pages always win, so a redirect can never hide one.)
        if (req && (req.method === 'GET' || req.method === 'HEAD')) {
            const moved = await redirectFor(ctx, decodeURIComponent(ctx.url.pathname)).catch(() => null);
            if (moved) return redirect(moved.location, moved.status, { ...SECURITY_HEADERS, ...robots(ctx), 'cache-control': 'public, max-age=300' });
        }
        const missing = await ctx.env.BUCKET.get(`${SITE_PREFIX}${ctx.basePath.slice(1)}404.html`);
        return new Response(missing?.body ?? 'Not found', { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', ...SECURITY_HEADERS, ...robots(ctx) } });
    }
    const headers = new Headers({ ...SECURITY_HEADERS, ...robots(ctx) });
    obj.writeHttpMetadata(headers);
    headers.set('etag', `W/${obj.httpEtag}`);
    headers.set('last-modified', obj.uploaded.toUTCString());
    const isHtml = (headers.get('content-type') ?? '').startsWith('text/html');
    if (isHtml) {
        headers.set('vary', 'Accept');
        // A post page points agents at its Markdown copy.
        const slug = key.startsWith(ctx.basePath.slice(1)) && key.endsWith('/index.html') ? key.slice(ctx.basePath.length - 1, -'/index.html'.length) : '';
        if (slug && !slug.includes('/') && !['page', 'tag', 'author', 'search', 'rss'].includes(slug)) headers.set('link', `<${ctx.basePath}${slug}.md>; rel="alternate"; type="text/markdown"`);
    }
    headers.set('cache-control', version ? 'public, max-age=31536000, immutable' : isHtml || key.endsWith('.xml') || key.endsWith('.txt') || key.endsWith('.json') ? 'public, max-age=0, must-revalidate' : 'public, max-age=300');
    if (!('body' in obj)) return new Response(null, { status: 304, headers });

    let body: ReadableStream | null = obj.body;
    if (cache && (!req || req.method === 'GET')) {
        const [forReader, forCache] = req ? obj.body.tee() : [null, obj.body];
        const stored = new Response(forCache, { headers });
        stored.headers.set(BROWSER_CC, headers.get('cache-control')!);
        stored.headers.set('cache-control', 'public, max-age=86400');
        stored.headers.set(CACHED_AT, String(Date.now()));
        const put = cache.put(edgeKey(version ? `${key}?v=${version}` : key, canonical), stored);
        if (!req) {
            await put;
            return new Response(null, { status: 204 });
        }
        ctx.exec.waitUntil(put);
        body = forReader;
    }
    return new Response(req?.method === 'HEAD' ? null : body, { headers });
}

function toBrowser(hit: Response): Response {
    const res = new Response(hit.body, hit);
    res.headers.set('cache-control', hit.headers.get(BROWSER_CC) ?? 'public, max-age=0, must-revalidate');
    res.headers.delete(BROWSER_CC);
    res.headers.delete(CACHED_AT);
    return res;
}

/** A 304 when the reader's copy matches the cached one. */
function notModified(req: Request, cached: Headers): Response | null {
    const inm = req.headers.get('if-none-match');
    const ims = req.headers.get('if-modified-since');
    const etag = (cached.get('etag') ?? '').replace(/^W\//, '');
    const hit = inm ? inm.split(',').some(t => t.trim().replace(/^W\//, '') === etag) : ims ? new Date(ims).getTime() >= new Date(cached.get('last-modified') ?? 0).getTime() - 999 : false;
    if (!hit) return null;
    const headers = new Headers(cached);
    headers.set('cache-control', cached.get(BROWSER_CC) ?? 'public, max-age=0, must-revalidate');
    headers.delete(BROWSER_CC);
    headers.delete(CACHED_AT);
    return new Response(null, { status: 304, headers });
}

export async function serveMedia(req: Request, ctx: Ctx): Promise<Response> {
    let rel: string;
    try {
        rel = decodeURIComponent(ctx.url.pathname).slice(ctx.basePath.length);
    } catch {
        return new Response('Not found', { status: 404 });
    }
    let obj = await ctx.env.BUCKET.get(`${MEDIA_PREFIX}${rel}`, { onlyIf: req.headers, range: req.headers });
    // A share card no one has asked for yet: draw it now (loaded only here, it brings its own WebAssembly).
    const card = obj === null ? rel.match(/^content\/cards\/([\w-]{1,120})\.png$/) : null;
    if (card) {
        try {
            const { drawCard } = await import('./cards');
            const png = await drawCard(ctx, card[1]);
            if (png) return new Response(req.method === 'HEAD' ? null : png, { headers: { ...SECURITY_HEADERS, 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable' } });
        } catch (err) {
            console.error(`share card ${card[1]}`, err);
            return new Response('The share card could not be drawn right now.', { status: 503, headers: { ...SECURITY_HEADERS, 'retry-after': '60', 'cache-control': 'no-store' } });
        }
    }
    // A WebP copy for the theme's <picture> sources that doesn't exist yet: make it now.
    if (obj === null && rel.includes('/format/webp/')) {
        const webp = await webpVariant(ctx.env, rel).catch(err => (console.warn(`webp ${rel}: ${err?.message ?? err}`), null));
        if (webp) {
            const headers = new Headers(SECURITY_HEADERS);
            headers.set('content-type', 'image/webp');
            headers.set('cache-control', 'public, max-age=31536000, immutable');
            return new Response(req.method === 'HEAD' ? null : webp, { headers });
        }
    }
    // A resized variant that was never made (or a WebP copy that can't be, without the Images binding):
    // serve the original, briefly cached, until one exists. Browsers take any image format from a <source>.
    const variant = obj === null ? rel.match(/^content\/images\/size\/w\d+(?:h\d+)?\/(?:format\/[a-z0-9]+\/)?(.+)$/) : null;
    if (variant) obj = await ctx.env.BUCKET.get(`${MEDIA_PREFIX}content/images/${variant[1]}`, { onlyIf: req.headers, range: req.headers });
    if (obj === null) return new Response('Not found', { status: 404 });
    const headers = new Headers(SECURITY_HEADERS);
    obj.writeHttpMetadata(headers);
    headers.set('etag', obj.httpEtag);
    headers.set('cache-control', variant ? 'public, max-age=3600' : 'public, max-age=31536000, immutable');
    headers.set('accept-ranges', 'bytes');
    if (!('body' in obj)) return new Response(null, { status: 304, headers });
    if (req.headers.has('range') && obj.range && 'offset' in obj.range) {
        const start = obj.range.offset ?? 0;
        const end = start + (obj.range.length ?? obj.size) - 1;
        headers.set('content-range', `bytes ${start}-${end}/${obj.size}`);
        headers.set('content-length', String(end - start + 1));
        return new Response(obj.body, { status: 206, headers });
    }
    return new Response(req.method === 'HEAD' ? null : obj.body, { headers });
}

function wantsHtml(req: Request): boolean {
    return (req.headers.get('accept') ?? '').includes('text/html') || (req.headers.get('content-type') ?? '').includes('form');
}

/** What a theme needs to render a page that isn't part of the published site. */
export async function themeContext(ctx: Ctx): Promise<ThemeContext> {
    const site = await siteSettings(ctx.env, ctx.db);
    const base = ctx.basePath;
    const version = themeAssetsVersion(ctx.options.theme);
    return {
        site,
        basePath: base,
        cssHref: `${base}assets/masthead.css?v=${version}`,
        assetsVersion: version,
        rssHref: `${base}rss/`,
        assetsHref: `${base}assets/`,
        searchHref: `${base}search/`,
        searchIndexHref: `${base}search.json`,
        subscribeUrl: `${base}api/subscribe`,
        challengeKey: ctx.env.TURNSTILE_SITE_KEY,
        analytics: analyticsConfig(ctx.env)
    };
}

async function resultPage(ctx: Ctx, title: string, bodyHtml: string, status = 200): Promise<Response> {
    const theme = ctx.options.theme;
    const t = await themeContext(ctx);
    const main = theme.message ? theme.message(t, { title, html: bodyHtml }) : `<section><h1>${esc(title)}</h1>${bodyHtml}</section>`;
    const page = theme.document(t, { title: `${title} - ${t.site.title}`, description: t.site.description, canonical: t.site.url, head: '<meta name="robots" content="noindex">' }, main);
    return html(page, status, { ...SECURITY_HEADERS, 'x-robots-tag': 'noindex' });
}

/** Posts matching every word of the query, best first. The theme's search box scores the same way. */
export function searchEntries(all: SearchEntry[], query: string): SearchEntry[] {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    const scored: { e: SearchEntry; s: number }[] = [];
    for (const e of all) {
        const title = e.title.toLowerCase();
        const tags = e.tags.join(' ').toLowerCase();
        const text = `${e.excerpt} ${e.text} ${e.authors.join(' ')}`.toLowerCase();
        let s = 0;
        for (const q of terms) {
            let hit = false;
            const at = title.indexOf(q);
            if (at >= 0) (hit = true), (s += at === 0 || title[at - 1] === ' ' ? 12 : 6);
            if (tags.includes(q)) (hit = true), (s += 4);
            if (text.includes(q)) (hit = true), (s += 1);
            if (!hit) {
                s = 0;
                break;
            }
        }
        if (s > 0) scored.push({ e, s });
    }
    return scored.sort((a, b) => b.s - a.s || String(b.e.date).localeCompare(String(a.e.date))).map(x => x.e);
}

/** The search page: results rendered on the server, so search works without JavaScript. */
export async function serveSearch(_req: Request, ctx: Ctx): Promise<Response> {
    await migrate(ctx.db);
    const q = (ctx.url.searchParams.get('q') ?? '').trim().slice(0, 200);
    const theme = ctx.options.theme;
    const t = await themeContext(ctx);
    let results: SearchEntry[] = [];
    if (q) {
        const index = await ctx.env.BUCKET.get(`${SITE_PREFIX}${ctx.basePath.slice(1)}search.json`);
        results = searchEntries(index ? await index.json<SearchEntry[]>() : [], q).slice(0, 25);
    }
    if (!theme.search) return redirect(ctx.basePath, 302);
    const page = theme.document(
        t,
        { title: q ? `Search: ${q} - ${t.site.title}` : `Search - ${t.site.title}`, description: t.site.description, canonical: `${t.site.url}search/`, head: '<meta name="robots" content="noindex">' },
        theme.search(t, { query: q, results })
    );
    return html(page, 200, { ...SECURITY_HEADERS, ...robots(ctx), 'x-robots-tag': 'noindex', 'cache-control': 'no-store' });
}

export function publicRoutes(): Router<Ctx> {
    const r = new Router<Ctx>();

    r.post('/api/subscribe', async (req, ctx) => {
        const data = await body(req);
        // Bots fill every field, people never see this one.
        if (data.company) return wantsHtml(req) ? resultPage(ctx, 'Check your email', '<p class="dek">We sent you a link to confirm.</p>') : json({ ok: true });
        // An admin's key (automated checks) skips the limits; a person or a bot never has one.
        const caller = req.headers.get('authorization') ? await principal(req, ctx.env, ctx.db) : null;
        const admin = caller?.role === 'owner' || caller?.role === 'admin';
        // A typo gets its own answer below and does not use up the network's allowance.
        if (!admin && isEmail(String(data.email ?? '').trim().toLowerCase())) {
            try {
                await verifyChallenge(req, ctx.env, data.challenge ?? data['cf-turnstile-response']);
                await limitNetwork(req, ctx.env, ctx.db);
            } catch (err: any) {
                if (!(err instanceof HttpError) || !wantsHtml(req)) throw err;
                return resultPage(ctx, 'That did not work', `<p class="dek">${esc(err.message)}</p>`, err.status);
            }
        }
        const { member, needsConfirmation } = await requestSubscription(ctx.db, String(data.email ?? ''), data.name ? String(data.name) : null, signupOrigin(data));
        // The reader's browser analytics id: server events about this subscription then join their visit.
        const analyticsId = cleanAnalyticsId(data.analyticsId);
        if (analyticsId && !member.analyticsId) {
            await ctx.db.prepare('UPDATE members SET analytics_id = ? WHERE id = ? AND analytics_id IS NULL').bind(analyticsId, member.id).run();
            member.analyticsId = analyticsId;
        }
        const origin = { post_slug: typeof data.post === 'string' ? data.post.slice(0, 200) : null, placement: typeof data.placement === 'string' ? data.placement.slice(0, 40) : null, source: 'blog' };
        capture(ctx.env, p => ctx.exec.waitUntil(p), needsConfirmation ? 'newsletter_subscribe_requested' : 'newsletter_subscribe_repeated', distinctId(member), origin);
        let confirmUrl: string | undefined;
        let emailed = false;
        if (needsConfirmation) {
            confirmUrl = `${appUrl(ctx.env)}api/confirm?m=${member.id}&t=${await memberToken(ctx.env.SECRET, 'confirm', member.id)}`;
            const transport = ctx.options.email?.(ctx.env);
            // Test mode: confirmations reach only the team.
            if (transport && ctx.env.EMAIL_FROM && (await mayEmail(ctx.env, ctx.db, member.email))) {
                emailed = true;
                // The answer is the same either way: it must not tell a stranger what this address did before.
                if (member.suppressed !== 'complained' && (await mayConfirm(ctx.db, member.id))) {
                    const site = await siteSettings(ctx.env, ctx.db);
                    const mail = confirmEmail(site, confirmUrl);
                    ctx.exec.waitUntil(
                        transport.send([
                            {
                                to: member.email,
                                from: ctx.env.EMAIL_FROM,
                                subject: mail.subject,
                                html: mail.html,
                                text: mail.text,
                                idempotencyKey: `confirm:${member.id}:${Math.floor(Date.now() / 60_000)}`
                            }
                        ])
                    );
                }
            }
        }
        if (wantsHtml(req)) {
            return needsConfirmation
                ? resultPage(ctx, 'Check your email', '<p class="dek">We sent you a link to confirm your subscription.</p>')
                : resultPage(ctx, "You're already subscribed", `<p class="dek">You'll keep getting new posts. <a href="${esc(ctx.basePath)}">Back to the blog</a></p>`);
        }
        // Automated checks signed in as an admin get the link back in test mode, so they can confirm without an inbox.
        const reveal = Boolean(confirmUrl && testMode(ctx.env) && admin);
        return json({ ok: true, status: needsConfirmation ? 'pending' : 'subscribed', emailed, ...(reveal ? { confirmUrl } : {}) });
    });

    r.get('/api/confirm', async (req, ctx) => {
        const m = ctx.url.searchParams.get('m') ?? '';
        const t = ctx.url.searchParams.get('t') ?? '';
        const member = m ? await getMember(ctx.db, m) : null;
        if (!member || !(await checkMemberToken(ctx.env.SECRET, 'confirm', member.id, t))) return resultPage(ctx, 'This link is not valid', '<p class="dek">Try subscribing again.</p>', 400);
        if (member.status !== 'subscribed') {
            await setStatus(ctx.db, member, 'subscribed', 'member');
            // The link arrived, so an old bounce no longer holds.
            if (member.suppressed === 'bounced') await ctx.db.prepare('UPDATE members SET suppressed = NULL WHERE id = ?').bind(member.id).run();
            capture(ctx.env, p => ctx.exec.waitUntil(p), 'newsletter_subscribed', distinctId(member), { source: 'blog' }, { set: { newsletter_subscribed: true }, setOnce: { newsletter_subscribed_at: new Date().toISOString() } });
        }
        return resultPage(ctx, "You're subscribed", `<p class="dek">New posts will arrive by email. <a href="${esc(ctx.basePath)}">Read the latest</a></p>`);
    });

    const unsubscribePage = async (ctx: Ctx, memberId: string, token: string, sendId: string | null) =>
        resultPage(
            ctx,
            'Unsubscribe',
            `<p class="dek">Stop getting new posts by email?</p>
<form method="post" action="${esc(`${ctx.basePath}api/unsubscribe?m=${memberId}&t=${token}${sendId ? `&s=${sendId}` : ''}`)}" class="subscribe-form" style="margin-top:20px"><button type="submit">Unsubscribe</button></form>`
        );

    r.get('/api/unsubscribe', async (req, ctx) => {
        const m = ctx.url.searchParams.get('m') ?? '';
        const t = ctx.url.searchParams.get('t') ?? '';
        const member = m ? await getMember(ctx.db, m) : null;
        if (!member || !(await checkMemberToken(ctx.env.SECRET, 'unsubscribe', member.id, t))) return resultPage(ctx, 'This link is not valid', '<p class="dek">It may be incomplete. Try the link in a newer email.</p>', 400);
        if (member.status === 'unsubscribed') return resultPage(ctx, "You're unsubscribed", '<p class="dek">You won\'t get any more emails.</p>');
        return unsubscribePage(ctx, member.id, t, sendParam(ctx));
    });

    // Handles both the confirmation button and one-click unsubscribe from mail clients (RFC 8058).
    r.post('/api/unsubscribe', async (req, ctx) => {
        const m = ctx.url.searchParams.get('m') ?? '';
        const t = ctx.url.searchParams.get('t') ?? '';
        const member = m ? await getMember(ctx.db, m) : null;
        if (!member || !(await checkMemberToken(ctx.env.SECRET, 'unsubscribe', member.id, t))) throw new HttpError(400, 'This unsubscribe link is not valid.');
        if (member.status !== 'unsubscribed') capture(ctx.env, p => ctx.exec.waitUntil(p), 'newsletter_unsubscribed', distinctId(member), { source: 'blog' }, { set: { newsletter_subscribed: false } });
        // Counted against the newsletter the link came from, if they were sent it.
        const sendId = sendParam(ctx);
        const counted =
            member.status !== 'unsubscribed' && sendId
                ? (
                      await ctx.db
                          .prepare('UPDATE sends SET unsubscribed = unsubscribed + 1 WHERE id = ? AND EXISTS (SELECT 1 FROM send_recipients WHERE send_id = ? AND member_id = ?)')
                          .bind(sendId, sendId, member.id)
                          .run()
                  ).meta.changes > 0
                : false;
        // Or against the welcome series email it came from.
        const series = member.status !== 'unsubscribed' && sendId && !counted ? await sequenceUnsubscribe(ctx.db, sendId, member.id) : null;
        await setStatus(ctx.db, member, 'unsubscribed', 'member', counted ? { send: sendId } : (series ?? undefined));
        if (!wantsHtml(req)) return new Response('Unsubscribed', { status: 200 });
        return resultPage(ctx, "You're unsubscribed", '<p class="dek">You won\'t get any more emails.</p>');
    });

    r.post('/api/webhooks/email', async (req, ctx) => {
        const transport = ctx.options.email?.(ctx.env);
        if (!transport?.events) return json({ ok: false, error: 'No email provider is configured.' }, 404);
        if (!ctx.env.RESEND_WEBHOOK_SECRET) return json({ ok: false, error: 'Set RESEND_WEBHOOK_SECRET to accept webhooks.' }, 403);
        try {
            const events = await transport.events(req);
            return json({ ok: true, recorded: await recordEmailEvents(ctx.db, events) });
        } catch (err: any) {
            return json({ ok: false, error: err?.message ?? 'Rejected' }, err?.status ?? 400);
        }
    });

    return r;
}

/** The newsletter an unsubscribe link came from (?s=), when it names one. */
function sendParam(ctx: Ctx): string | null {
    const s = ctx.url.searchParams.get('s') ?? '';
    return /^[0-9a-f]{24}$/.test(s) ? s : null;
}

/** Where a signup through the form came from, as the theme's script reports it. Short, plain values only. */
function signupOrigin(data: Record<string, unknown>): Attribution {
    const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().replace(/[\u0000-\u001f]/g, '').slice(0, max) : null);
    const referrer = text(data.referrer, 253)?.toLowerCase().replace(/^www\./, '') ?? null;
    return {
        post: text(data.post, 200),
        placement: text(data.placement, 40),
        referrer: referrer && /^[a-z0-9.-]+$/.test(referrer) ? referrer : null,
        utmSource: text(data.utm_source, 100),
        utmMedium: text(data.utm_medium, 100),
        utmCampaign: text(data.utm_campaign, 200),
        at: new Date().toISOString()
    };
}

/** Old Ghost links in past newsletters. */
export async function legacyRoute(req: Request, ctx: Ctx): Promise<Response | null> {
    const base = ctx.basePath;
    const path = ctx.url.pathname;
    if (path === `${base}unsubscribe/` || path === `${base}unsubscribe`) {
        await migrate(ctx.db);
        const uuid = ctx.url.searchParams.get('uuid') ?? '';
        const member = uuid ? await getMemberByExternalUuid(ctx.db, uuid) : null;
        if (!member) return resultPage(ctx, 'This link is not valid', '<p class="dek">It may be from an old email.</p>', 404);
        const token = await memberToken(ctx.env.SECRET, 'unsubscribe', member.id);
        return redirect(`${base}api/unsubscribe?m=${member.id}&t=${token}`, 302);
    }
    if (path.startsWith(`${base}r/`)) return redirect(base, 302);
    if (path.startsWith(`${base}ghost/`) || path.startsWith(`${base}members/`)) return new Response('Gone', { status: 410 });
    return null;
}
