CREATE TABLE IF NOT EXISTS trade_rooms (id uuid PRIMARY KEY, body jsonb NOT NULL);
REVOKE ALL ON trade_rooms FROM PUBLIC;

-- One row per UTC day. Counters use a daily keyed digest, never raw addresses.
CREATE TABLE IF NOT EXISTS trade_usage (
  day date PRIMARY KEY,
  total integer NOT NULL DEFAULT 0,
  clients jsonb NOT NULL DEFAULT '{}'
);
REVOKE ALL ON trade_usage FROM PUBLIC;
