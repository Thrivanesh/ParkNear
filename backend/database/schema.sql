CREATE TABLE IF NOT EXISTS settings(mode TEXT PRIMARY KEY CHECK(mode IN ('demo','real')));
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE, password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('driver','attendant','admin')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 mobile TEXT, enabled INTEGER NOT NULL DEFAULT 1, fixture INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS auth_sessions (
 digest TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_expiry ON auth_sessions(expires);

CREATE TABLE IF NOT EXISTS parking_locations (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL, area TEXT NOT NULL, address TEXT NOT NULL,
 latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 total_slots INTEGER NOT NULL CHECK(total_slots>=0),
 available_slots INTEGER NOT NULL CHECK(available_slots BETWEEN 0 AND total_slots),
 price_per_hour REAL NOT NULL CHECK(price_per_hour>=0),
 vehicle_type TEXT NOT NULL DEFAULT 'Car & Bike',
 is_verified INTEGER NOT NULL DEFAULT 0 CHECK(is_verified IN (0,1)),
 verification_status TEXT NOT NULL DEFAULT 'pending' CHECK(verification_status IN ('pending','verified','rejected')),
 is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 image_url TEXT, image_source_url TEXT, image_attribution TEXT, image_license TEXT,
 image_type TEXT NOT NULL DEFAULT 'unavailable' CHECK(image_type IN ('representative','actual','unavailable')),
 photo_verified_at TEXT, hours TEXT DEFAULT '', rules TEXT DEFAULT '', side_lane INTEGER DEFAULT 1,
 source TEXT NOT NULL DEFAULT 'Authorized administrator', revision INTEGER NOT NULL DEFAULT 0,
 CHECK(is_verified=(verification_status='verified'))
);
CREATE TABLE IF NOT EXISTS attendant_assignments (
 parking_id INTEGER PRIMARY KEY REFERENCES parking_locations(id),
 attendant_id INTEGER NOT NULL REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS assignments_user ON attendant_assignments(attendant_id);
CREATE TABLE IF NOT EXISTS parking_sessions (
 id INTEGER PRIMARY KEY AUTOINCREMENT, parking_id INTEGER NOT NULL REFERENCES parking_locations(id),
 vehicle_number TEXT NOT NULL, vehicle_type TEXT NOT NULL,
 check_in TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, check_out TEXT,
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','cancelled')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS active_plate ON parking_sessions(upper(replace(replace(vehicle_number,' ',''),'-',''))) WHERE status='active';
CREATE INDEX IF NOT EXISTS idx_sessions_parking ON parking_sessions(parking_id,status);
CREATE TABLE IF NOT EXISTS availability_logs (
 id INTEGER PRIMARY KEY AUTOINCREMENT, parking_id INTEGER NOT NULL REFERENCES parking_locations(id),
 previous_available_slots INTEGER NOT NULL, new_available_slots INTEGER NOT NULL,
 updated_by INTEGER REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 reason TEXT NOT NULL DEFAULT 'Legacy update'
);
CREATE INDEX IF NOT EXISTS idx_parking_area ON parking_locations(area);
CREATE INDEX IF NOT EXISTS idx_parking_active ON parking_locations(is_active);
CREATE INDEX IF NOT EXISTS idx_logs_parking ON availability_logs(parking_id);
CREATE TABLE IF NOT EXISTS parking_reports (
 id INTEGER PRIMARY KEY, parking_id INTEGER NOT NULL REFERENCES parking_locations(id),
 driver_id INTEGER NOT NULL REFERENCES users(id), reason TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, reviewed_at TEXT, reviewed_by INTEGER REFERENCES users(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS pending_report ON parking_reports(driver_id,parking_id,reason) WHERE reviewed_at IS NULL;
CREATE TABLE IF NOT EXISTS parking_verifications (
 id INTEGER PRIMARY KEY, parking_id INTEGER NOT NULL REFERENCES parking_locations(id),
 reviewer_id INTEGER NOT NULL REFERENCES users(id), status TEXT NOT NULL CHECK(status IN ('pending','verified','rejected')),
 evidence TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS search_sessions (
 id INTEGER PRIMARY KEY, driver_id INTEGER NOT NULL REFERENCES users(id),
 parking_id INTEGER REFERENCES parking_locations(id), started_at TEXT, arrived_at TEXT, cancelled_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS one_timer ON search_sessions(driver_id) WHERE arrived_at IS NULL AND cancelled_at IS NULL;
CREATE INDEX IF NOT EXISTS driver_history ON search_sessions(driver_id,arrived_at);
CREATE TABLE IF NOT EXISTS field_study_measurements (
 id INTEGER PRIMARY KEY, area TEXT NOT NULL, observed_on TEXT NOT NULL, phase TEXT NOT NULL CHECK(phase IN ('before','after')),
 main_road_count INTEGER NOT NULL CHECK(main_road_count>=0),
 search_minutes REAL NOT NULL CHECK(search_minutes>=0), utilization REAL NOT NULL CHECK(utilization BETWEEN 0 AND 100),
 notes TEXT NOT NULL, recorded_by INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
