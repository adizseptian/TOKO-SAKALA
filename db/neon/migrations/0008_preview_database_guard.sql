-- Preview-only database identity guard.
-- Apply this migration only to a dedicated Neon test branch, never to Production.
BEGIN;

CREATE TABLE IF NOT EXISTS toko_sakala.preview_environment_guard (
  store_id uuid PRIMARY KEY REFERENCES toko_sakala.stores(id) ON DELETE RESTRICT,
  environment text NOT NULL CHECK (environment = 'PREVIEW'),
  branch_id text NOT NULL CHECK (length(trim(branch_id)) > 0),
  verified_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE toko_sakala.preview_environment_guard FROM PUBLIC;
GRANT SELECT ON TABLE toko_sakala.preview_environment_guard TO toko_sakala_worker;

COMMIT;
