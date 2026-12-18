import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "evidence" / "database"
OUT.mkdir(parents=True, exist_ok=True)
COMPOSE = ["docker", "compose", "-p", "tripsphere-local", "-f", "compose.data.yml"]
DATABASE = "tripsphere"
RESTORE = "tripsphere_restore_check"


def run(*args, **kwargs):
    return subprocess.run(COMPOSE + ["exec", "-T", "db", *args], cwd=ROOT, check=True, **kwargs)


def query(database, sql):
    return run("psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "tripsphere",
               "-d", database, "-c", sql, capture_output=True).stdout.decode().strip()


sql = """SELECT json_build_object(
 'properties',(SELECT count(*) FROM properties),
 'destinations',(SELECT count(*) FROM destinations),
 'rooms',(SELECT count(*) FROM rooms),
 'migrations',(SELECT json_agg(name ORDER BY name) FROM schema_migrations),
 'overlap_constraint',(SELECT pg_get_constraintdef(oid) FROM pg_constraint
   WHERE conrelid='reservations'::regclass AND contype='x')
 )"""
schema = run("pg_dump", "-U", "tripsphere", "-d", DATABASE,
             "--schema-only", "--no-owner", capture_output=True).stdout
(OUT / "schema.sql").write_bytes(schema)
backup = ROOT / "database" / "backups"
backup.mkdir(exist_ok=True)
dump = backup / "tripsphere.dump"
with dump.open("wb") as output:
    run("pg_dump", "-Fc", "-U", "tripsphere", "-d", DATABASE, stdout=output)
run("createdb", "-U", "tripsphere", RESTORE)
try:
    with dump.open("rb") as data:
        run("pg_restore", "--exit-on-error", "--no-owner", "-U", "tripsphere", "-d", RESTORE, stdin=data)
    source = json.loads(query(DATABASE, sql))
    restored = json.loads(query(RESTORE, sql))
    result = {"backup_bytes": dump.stat().st_size, "source": source, "restored": restored,
              "verified": source == restored}
    (OUT / "backup-restore.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf8")
    if not result["verified"]:
        raise RuntimeError("Restored catalog does not match the original")
    print(json.dumps(result, indent=2))
finally:
    run("dropdb", "-U", "tripsphere", RESTORE)
