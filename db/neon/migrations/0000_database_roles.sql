-- TOKO SAKALA: restricted database role for the Node.js API runtime.
-- Password must NEVER be stored in SQL, Git, or documentation.
-- Set the role password separately via Neon Console / admin session before
-- configuring NEON_DATABASE_URL for the API runtime.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'toko_sakala_api'
  ) THEN
    CREATE ROLE toko_sakala_api
      WITH LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOREPLICATION;
  ELSE
    ALTER ROLE toko_sakala_api
      WITH LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOREPLICATION;
  END IF;
END
$$;

COMMIT;
