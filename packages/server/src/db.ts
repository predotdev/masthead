/**
 * Schema and migrations. Each migration is a list of single statements run
 * as one D1 batch, so a migration applies completely or not at all.
 */
const MIGRATIONS: string[][] = [
    [
        `CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
        `CREATE TABLE staff (
            id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
            role TEXT NOT NULL CHECK (role IN ('owner','admin','editor','author','contributor')),
            status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','invited','suspended')),
            bio TEXT, profile_image TEXT, website TEXT, twitter TEXT, linkedin TEXT,
            created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_seen_at TEXT)`,
        `CREATE TABLE tags (
            id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, description TEXT,
            visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','internal')),
            created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
        `CREATE TABLE posts (
            id TEXT PRIMARY KEY, type TEXT NOT NULL DEFAULT 'post' CHECK (type IN ('post','page')),
            slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','published')),
            body_format TEXT NOT NULL DEFAULT 'markdown' CHECK (body_format IN ('markdown','html')),
            markdown TEXT, html TEXT, custom_excerpt TEXT,
            feature_image TEXT, feature_image_alt TEXT, feature_image_caption TEXT,
            meta_title TEXT, meta_description TEXT, og_title TEXT, og_description TEXT, og_image TEXT,
            twitter_title TEXT, twitter_description TEXT, twitter_image TEXT, canonical_url TEXT,
            featured INTEGER NOT NULL DEFAULT 0, newsletter TEXT,
            published_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
        `CREATE INDEX posts_listing ON posts (type, status, published_at)`,
        `CREATE TABLE post_tags (post_id TEXT NOT NULL, tag_id TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (post_id, tag_id))`,
        `CREATE TABLE post_authors (post_id TEXT NOT NULL, staff_id TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (post_id, staff_id))`,
        `CREATE TABLE members (
            id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT,
            status TEXT NOT NULL CHECK (status IN ('pending','subscribed','unsubscribed')),
            status_source TEXT NOT NULL DEFAULT 'import',
            suppressed TEXT CHECK (suppressed IN ('bounced','complained')),
            labels TEXT NOT NULL DEFAULT '[]', flags TEXT NOT NULL DEFAULT '[]', source TEXT NOT NULL, note TEXT,
            external_id TEXT, external_uuid TEXT,
            email_count INTEGER NOT NULL DEFAULT 0, opened_count INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_emailed_at TEXT)`,
        `CREATE INDEX members_status ON members (status, suppressed)`,
        `CREATE INDEX members_uuid ON members (external_uuid)`,
        `CREATE TABLE member_events (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id TEXT NOT NULL, type TEXT NOT NULL, source TEXT NOT NULL, at TEXT NOT NULL, data TEXT)`,
        `CREATE INDEX member_events_member ON member_events (member_id, at)`,
        `CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, staff_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)`,
        `CREATE TABLE login_tokens (token_hash TEXT PRIMARY KEY, staff_id TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT)`,
        `CREATE TABLE api_keys (id TEXT PRIMARY KEY, name TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE, prefix TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'admin', created_by TEXT, created_at TEXT NOT NULL, last_used_at TEXT)`,
        `CREATE TABLE sends (
            id TEXT PRIMARY KEY, post_id TEXT NOT NULL, subject TEXT NOT NULL, segment TEXT NOT NULL,
            status TEXT NOT NULL CHECK (status IN ('queued','sending','sent','failed','cancelled')),
            total INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0,
            delivered INTEGER NOT NULL DEFAULT 0, opened INTEGER NOT NULL DEFAULT 0, clicked INTEGER NOT NULL DEFAULT 0,
            bounced INTEGER NOT NULL DEFAULT 0, complained INTEGER NOT NULL DEFAULT 0,
            test_mode INTEGER NOT NULL DEFAULT 0, error TEXT, created_by TEXT,
            created_at TEXT NOT NULL, started_at TEXT, finished_at TEXT)`,
        `CREATE TABLE send_recipients (
            send_id TEXT NOT NULL, member_id TEXT NOT NULL, email TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
            provider_id TEXT, error TEXT, updated_at TEXT, PRIMARY KEY (send_id, member_id))`,
        `CREATE INDEX send_recipients_pending ON send_recipients (send_id, status)`,
        `CREATE INDEX send_recipients_provider ON send_recipients (provider_id)`,
        `CREATE TABLE email_events (id INTEGER PRIMARY KEY AUTOINCREMENT, send_id TEXT, member_id TEXT, type TEXT NOT NULL, provider_id TEXT, at TEXT NOT NULL)`,
        `CREATE TABLE media (key TEXT PRIMARY KEY, content_type TEXT, size INTEGER, source_url TEXT, created_at TEXT NOT NULL)`,
        `CREATE TABLE site_files (path TEXT PRIMARY KEY, hash TEXT NOT NULL, content_type TEXT NOT NULL, updated_at TEXT NOT NULL)`,
        `CREATE TABLE ideas (
            id TEXT PRIMARY KEY, title TEXT NOT NULL, angle TEXT, series TEXT, sources TEXT NOT NULL DEFAULT '[]',
            status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','drafted','dismissed')),
            score REAL, post_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`
    ],
    // v2: one worker at a time per send (the cron and a manual "process now" can overlap).
    [`ALTER TABLE sends ADD COLUMN lease_until TEXT`],
    // v3: the members list is newest first.
    [`CREATE INDEX members_created ON members (created_at)`],
    // v4: what the editor's AI knows, and long-running AI jobs (video).
    [
        `CREATE TABLE knowledge (id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL, title TEXT NOT NULL, url TEXT, chunk TEXT NOT NULL, hash TEXT NOT NULL, vector TEXT, updated_at TEXT NOT NULL)`,
        `CREATE INDEX knowledge_source ON knowledge (source, hash)`,
        `CREATE INDEX knowledge_pending ON knowledge (id) WHERE vector IS NULL`,
        `CREATE TABLE ai_jobs (id TEXT PRIMARY KEY, kind TEXT NOT NULL, provider_id TEXT, status TEXT NOT NULL, prompt TEXT, model TEXT, url TEXT, error TEXT, created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`
    ],
    // v5: the reader's analytics id (server events join their visit); post history; image sizes.
    [
        `ALTER TABLE members ADD COLUMN analytics_id TEXT`,
        `CREATE TABLE post_revisions (id INTEGER PRIMARY KEY AUTOINCREMENT, post_id TEXT NOT NULL, title TEXT NOT NULL, body_format TEXT NOT NULL, markdown TEXT, html TEXT, feature_image TEXT, saved_by TEXT, reason TEXT NOT NULL, created_at TEXT NOT NULL)`,
        `CREATE INDEX post_revisions_post ON post_revisions (post_id, id)`,
        `ALTER TABLE media ADD COLUMN width INTEGER`,
        `ALTER TABLE media ADD COLUMN height INTEGER`
    ],
    // v6: tags the server picked for a post by itself (JSON ids; NULL when it never tried).
    [`ALTER TABLE posts ADD COLUMN auto_tags TEXT`],
    // v7: analytics. Where a signup came from (post, placement, referrer, campaign); the link a
    // click was on; each send's unique opens and clicks and its unsubscribes; growth over time;
    // PostHog answers kept for a few minutes.
    [
        `ALTER TABLE members ADD COLUMN attribution TEXT`,
        `ALTER TABLE email_events ADD COLUMN url TEXT`,
        `ALTER TABLE sends ADD COLUMN unique_opens INTEGER NOT NULL DEFAULT 0`,
        `ALTER TABLE sends ADD COLUMN unique_clicks INTEGER NOT NULL DEFAULT 0`,
        `ALTER TABLE sends ADD COLUMN unsubscribed INTEGER NOT NULL DEFAULT 0`,
        `CREATE INDEX email_events_send ON email_events (send_id, type, member_id)`,
        `CREATE INDEX member_events_at ON member_events (at)`,
        `UPDATE sends SET
            unique_opens = (SELECT COUNT(DISTINCT member_id) FROM email_events e WHERE e.send_id = sends.id AND e.type = 'opened'),
            unique_clicks = (SELECT COUNT(DISTINCT member_id) FROM email_events e WHERE e.send_id = sends.id AND e.type = 'clicked')`,
        `CREATE TABLE analytics_cache (key TEXT PRIMARY KEY, data TEXT NOT NULL, fetched_at TEXT NOT NULL)`
    ],
    // v8: the welcome series. Email sequences (steps as JSON; `cursor` is the last member_events id looked at
    // for new subscribers), who is in each one, and every email a sequence sent, one row per person and step.
    [
        `CREATE TABLE sequences (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0, enabled_at TEXT,
            steps TEXT NOT NULL DEFAULT '[]', cursor INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
        `CREATE TABLE sequence_members (
            sequence_id TEXT NOT NULL, member_id TEXT NOT NULL,
            status TEXT NOT NULL CHECK (status IN ('active','done','stopped')), reason TEXT,
            enrolled_at TEXT NOT NULL, next_at TEXT, updated_at TEXT NOT NULL, PRIMARY KEY (sequence_id, member_id))`,
        `CREATE INDEX sequence_members_due ON sequence_members (status, next_at)`,
        `CREATE INDEX sequence_members_member ON sequence_members (member_id)`,
        `CREATE TABLE sequence_sends (
            id TEXT PRIMARY KEY, sequence_id TEXT NOT NULL, step_id TEXT NOT NULL, member_id TEXT NOT NULL, email TEXT NOT NULL,
            subject TEXT NOT NULL, posts TEXT NOT NULL DEFAULT '[]',
            status TEXT NOT NULL CHECK (status IN ('sending','sent','failed','skipped')),
            batch TEXT, provider_id TEXT, error TEXT, test_mode INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL, tried_at TEXT, sent_at TEXT, unsubscribed_at TEXT,
            UNIQUE (sequence_id, step_id, member_id))`,
        `CREATE INDEX sequence_sends_member ON sequence_sends (member_id)`,
        `CREATE INDEX sequence_sends_provider ON sequence_sends (provider_id)`,
        `CREATE INDEX sequence_sends_pending ON sequence_sends (status, tried_at)`
    ],
    // v9: related posts by meaning: each post's closest posts (JSON [id, similarity] pairs), and the
    // fingerprint of the post's vector they were found for.
    [`CREATE TABLE related_posts (post_id TEXT PRIMARY KEY, vector_key TEXT NOT NULL, related TEXT NOT NULL, updated_at TEXT NOT NULL)`],
    // v10: review before publishing, staff comments and the content calendar: a draft's planned day; review
    // requests and each reviewer's answer (with a hash of what they approved); comment threads, anchored
    // to text by position and quote (the post body never holds them); the admin's notifications.
    [
        `ALTER TABLE posts ADD COLUMN target_date TEXT`,
        `CREATE INDEX posts_target ON posts (target_date) WHERE target_date IS NOT NULL`,
        `CREATE TABLE post_reviews (
            post_id TEXT PRIMARY KEY, status TEXT NOT NULL CHECK (status IN ('in_review','approved','changes_requested')),
            requested_by TEXT, requested_by_name TEXT, note TEXT, requested_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
        `CREATE INDEX post_reviews_status ON post_reviews (status)`,
        `CREATE TABLE post_reviewers (
            post_id TEXT NOT NULL, staff_id TEXT NOT NULL,
            state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','approved','changes_requested')),
            note TEXT, decided_at TEXT, content_hash TEXT, PRIMARY KEY (post_id, staff_id))`,
        `CREATE TABLE comment_threads (
            id TEXT PRIMARY KEY, post_id TEXT NOT NULL, quote TEXT, anchor_from INTEGER, anchor_to INTEGER, anchor_prefix TEXT, anchor_suffix TEXT,
            status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')), resolved_by TEXT, resolved_at TEXT,
            created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
        `CREATE INDEX comment_threads_post ON comment_threads (post_id, status)`,
        `CREATE TABLE comments (
            id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, post_id TEXT NOT NULL, author_id TEXT, author_name TEXT NOT NULL,
            body TEXT NOT NULL, mentions TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL, edited_at TEXT)`,
        `CREATE INDEX comments_thread ON comments (thread_id, created_at)`,
        `CREATE TABLE notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT, staff_id TEXT NOT NULL, kind TEXT NOT NULL, post_id TEXT, thread_id TEXT,
            actor_id TEXT, actor_name TEXT, text TEXT, created_at TEXT NOT NULL, read_at TEXT)`,
        `CREATE INDEX notifications_staff ON notifications (staff_id, id)`
    ],
    // v11: URL redirects an editor manages (exact paths and regular expressions), with hit counts.
    [
        `CREATE TABLE redirects (
            id TEXT PRIMARY KEY, from_path TEXT NOT NULL UNIQUE, to_url TEXT NOT NULL,
            status INTEGER NOT NULL DEFAULT 301 CHECK (status IN (301,302,307,308)),
            kind TEXT NOT NULL DEFAULT 'path' CHECK (kind IN ('path','regex')),
            hits INTEGER NOT NULL DEFAULT 0, last_hit_at TEXT, note TEXT, created_by TEXT, created_at TEXT NOT NULL)`
    ],
    // v12: search and share data for topic and author pages, the same fields a post has: meta title and
    // description, share card text and image, canonical address, noindex; a topic also has a cover image.
    [
        `ALTER TABLE tags ADD COLUMN meta_title TEXT`,
        `ALTER TABLE tags ADD COLUMN meta_description TEXT`,
        `ALTER TABLE tags ADD COLUMN og_title TEXT`,
        `ALTER TABLE tags ADD COLUMN og_description TEXT`,
        `ALTER TABLE tags ADD COLUMN og_image TEXT`,
        `ALTER TABLE tags ADD COLUMN twitter_title TEXT`,
        `ALTER TABLE tags ADD COLUMN twitter_description TEXT`,
        `ALTER TABLE tags ADD COLUMN twitter_image TEXT`,
        `ALTER TABLE tags ADD COLUMN canonical_url TEXT`,
        `ALTER TABLE tags ADD COLUMN feature_image TEXT`,
        `ALTER TABLE tags ADD COLUMN feature_image_alt TEXT`,
        `ALTER TABLE tags ADD COLUMN noindex INTEGER NOT NULL DEFAULT 0`,
        `ALTER TABLE staff ADD COLUMN meta_title TEXT`,
        `ALTER TABLE staff ADD COLUMN meta_description TEXT`,
        `ALTER TABLE staff ADD COLUMN og_image TEXT`,
        `ALTER TABLE staff ADD COLUMN noindex INTEGER NOT NULL DEFAULT 0`
    ],
    // v13: a post's share video (og:video), for the link previews that play one.
    [`ALTER TABLE posts ADD COLUMN og_video TEXT`],
    // v14: recent signup attempts by network and by member, for the form's limits (signups.ts).
    [`CREATE TABLE signup_attempts (key TEXT NOT NULL, at TEXT NOT NULL)`, `CREATE INDEX signup_attempts_key ON signup_attempts (key, at)`, `CREATE INDEX signup_attempts_at ON signup_attempts (at)`]
];

let migrated: Promise<void> | null = null;

/** Applies pending migrations once per isolate. */
export function migrate(db: D1Database): Promise<void> {
    migrated ??= (async () => {
        await db.prepare('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)').run();
        const { results } = await db.prepare('SELECT version FROM schema_migrations').all<{ version: number }>();
        const done = new Set(results.map(r => r.version));
        for (let i = 0; i < MIGRATIONS.length; i++) {
            const version = i + 1;
            if (done.has(version)) continue;
            await db.batch([
                ...MIGRATIONS[i].map(sql => db.prepare(sql.replace(/\s+/g, ' '))),
                db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').bind(version, new Date().toISOString())
            ]);
        }
    })().catch(err => {
        migrated = null;
        throw err;
    });
    return migrated;
}

/** Runs statements in D1 batches of a safe size. */
export async function batched(db: D1Database, statements: D1PreparedStatement[], size = 100): Promise<void> {
    for (let i = 0; i < statements.length; i += size) await db.batch(statements.slice(i, i + size));
}

/** The schema version this code migrates to. */
export const SCHEMA_VERSION = MIGRATIONS.length;

/** The schema version the database is at (0 before the first migration). */
export async function schemaVersion(db: D1Database): Promise<number> {
    const row = await db.prepare('SELECT MAX(version) AS v FROM schema_migrations').first<{ v: number | null }>();
    return Number(row?.v ?? 0);
}

/**
 * The data changes (UPDATE, INSERT, DELETE) of migrations after `version`. A restore
 * loads an older backup into tables that are already current and runs these on its
 * rows, as if they had lived through those migrations.
 */
export function dataStatements(version: number): string[] {
    return MIGRATIONS.slice(Math.max(0, version))
        .flat()
        .filter(sql => /^\s*(UPDATE|INSERT|DELETE|REPLACE)\b/i.test(sql))
        .map(sql => sql.replace(/\s+/g, ' '));
}
