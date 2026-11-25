"""Create versioned road safety datasets."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0001"
down_revision = None


def upgrade() -> None:
    op.create_table(
        "datasets",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("years", sa.ARRAY(sa.Integer), nullable=False),
        sa.Column("traffic_edition", sa.String(32), nullable=False),
        sa.Column("demo", sa.Boolean, nullable=False),
        sa.Column("state", sa.String(8), nullable=False),
        sa.Column(
            "activated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.CheckConstraint("state IN ('active', 'previous', 'archived')"),
    )
    op.create_index(
        "unique_dataset_state",
        "datasets",
        ["state"],
        unique=True,
        postgresql_where=sa.text("state IN ('active', 'previous')"),
    )
    op.create_table(
        "segments",
        sa.Column(
            "dataset_id",
            sa.String(64),
            sa.ForeignKey("datasets.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("road", sa.String(12), nullable=False),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("length_km", sa.Float, nullable=False),
        sa.Column("start_m", sa.Integer),
        sa.Column("end_m", sa.Integer),
        sa.Column("region", sa.String(12), nullable=False),
        sa.Column("geometry", JSONB, nullable=False),
        sa.Column("aadt", sa.Integer),
        sa.Column("measurement_year", sa.Integer),
        sa.CheckConstraint("length_km > 0 AND (aadt IS NULL OR aadt > 0)"),
    )
    op.create_table(
        "annual_statistics",
        sa.Column("dataset_id", sa.String(64), primary_key=True),
        sa.Column("segment_id", sa.String(32), primary_key=True),
        sa.Column("year", sa.Integer, primary_key=True),
        sa.Column("crashes", sa.Integer, nullable=False),
        sa.Column("collisions", sa.Integer, nullable=False),
        sa.Column("verified", sa.Boolean, nullable=False),
        sa.ForeignKeyConstraint(
            ["dataset_id", "segment_id"],
            ["segments.dataset_id", "segments.id"],
            ondelete="CASCADE",
        ),
        sa.CheckConstraint("crashes >= 0 AND collisions >= 0"),
    )
    op.create_index("annual_dataset_year", "annual_statistics", ["dataset_id", "year"])


def downgrade() -> None:
    op.drop_table("annual_statistics")
    op.drop_table("segments")
    op.drop_table("datasets")
