CREATE TABLE IF NOT EXISTS trade_rooms (id uuid PRIMARY KEY, body jsonb NOT NULL);
REVOKE ALL ON trade_rooms FROM PUBLIC;
