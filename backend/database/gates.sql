-- Additive demo-only tables. Session state always comes from parking_sessions.
CREATE TABLE IF NOT EXISTS gate_codes (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 digest TEXT NOT NULL UNIQUE,
 parking_id INTEGER NOT NULL REFERENCES parking_locations(id),
 direction TEXT NOT NULL CHECK(direction IN ('entry','exit')),
 issuer INTEGER NOT NULL REFERENCES users(id),
 expires INTEGER NOT NULL,
 UNIQUE(parking_id,direction)
);
CREATE TABLE IF NOT EXISTS gate_visits (
 session_id INTEGER PRIMARY KEY REFERENCES parking_sessions(id),
 driver_id INTEGER NOT NULL REFERENCES users(id),
 hourly_rate REAL NOT NULL CHECK(hourly_rate>=0)
);
CREATE INDEX IF NOT EXISTS gate_driver ON gate_visits(driver_id,session_id);
