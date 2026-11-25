from alembic import context

from backend.crash_contour.entrypoints.settings import Settings
from backend.crash_contour.infrastructure.postgres import engine_for, lock_dataset_writes, metadata


def migrate() -> None:
    url = Settings().database_write_url
    if not url:
        raise RuntimeError("DATABASE_WRITE_URL is required")
    with engine_for(url).begin() as conn:
        lock_dataset_writes(conn)
        context.configure(connection=conn, target_metadata=metadata)
        with context.begin_transaction():
            context.run_migrations()


migrate()
