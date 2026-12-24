CREATE TABLE IF NOT EXISTS radar_posts (
 id uuid PRIMARY KEY, owner text NOT NULL, client text NOT NULL, body jsonb NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), visible boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS posts_latest ON radar_posts (created DESC);
CREATE INDEX IF NOT EXISTS posts_creator ON radar_posts (owner);
CREATE TABLE IF NOT EXISTS radar_photos (
 post_id uuid REFERENCES radar_posts ON DELETE CASCADE, slot text NOT NULL,
 content bytea NOT NULL, PRIMARY KEY(post_id, slot)
);
CREATE TABLE IF NOT EXISTS radar_inquiries (
 id uuid PRIMARY KEY, post_id uuid NOT NULL REFERENCES radar_posts ON DELETE CASCADE,
 sender text NOT NULL, client text NOT NULL, body jsonb NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), room uuid REFERENCES trade_rooms,
 dismissed boolean NOT NULL DEFAULT false, UNIQUE(post_id, sender)
);
CREATE INDEX IF NOT EXISTS inquiries_recipient ON radar_inquiries (post_id,created DESC);
CREATE TABLE IF NOT EXISTS radar_reports (
 post_id uuid REFERENCES radar_posts ON DELETE CASCADE, client text NOT NULL, created timestamptz DEFAULT now(),
 PRIMARY KEY(post_id, client)
);
REVOKE ALL ON radar_posts,radar_photos,radar_inquiries,radar_reports FROM PUBLIC;
GRANT SELECT,INSERT,UPDATE ON radar_posts,radar_inquiries TO radar_runtime;
GRANT SELECT,INSERT,DELETE ON radar_photos TO radar_runtime;
GRANT SELECT,INSERT ON radar_reports TO radar_runtime;

CREATE TABLE IF NOT EXISTS radar_publish_grants (
 owner text PRIMARY KEY, token_hash text UNIQUE NOT NULL, expires timestamptz NOT NULL
);
REVOKE ALL ON radar_publish_grants FROM PUBLIC;
GRANT SELECT,INSERT,UPDATE,DELETE ON radar_publish_grants TO radar_runtime;
