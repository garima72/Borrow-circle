CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  department TEXT NOT NULL,
  study_year SMALLINT NOT NULL CHECK (study_year BETWEEN 1 AND 10),
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'rejected', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX users_status_created_idx ON users (verification_status, created_at);
