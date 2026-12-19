-- Persist scrypt password hashes in PostgreSQL so password verification is fail-closed across restarts and replicas.
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash text;
