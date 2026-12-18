# Backup and restore

Run `.venv/Scripts/python.exe scripts/database-evidence.py` while the local data stack is active. It writes a PostgreSQL custom archive under `database/backups`, restores into a separate verification database, compares source and restored catalog counts and constraint definitions, records JSON, and drops the temporary database. The binary dump is excluded from local Git because it contains password hashes and session metadata.
