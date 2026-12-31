"""events in the Council Calendar

Revision ID: 0005
Revises: 0004
Date: 2026-12-31 15:00:00
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = '0005'
down_revision = '0004'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('calendar_events',
    sa.Column('id', sa.Text(), nullable=False),
    sa.Column('title', sa.Text(), nullable=False),
    sa.Column('kind', sa.Text(), nullable=False),
    sa.Column('start_date', sa.Date(), nullable=False),
    sa.Column('end_date', sa.Date(), nullable=True),
    sa.Column('start_time', sa.Text(), nullable=True),
    sa.Column('end_time', sa.Text(), nullable=True),
    sa.Column('venue', sa.Text(), nullable=False),
    sa.Column('description', sa.Text(), nullable=False),
    sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.CheckConstraint("kind IN ('Council event', 'Training or workshop', 'Public holiday', 'Deadline', 'Other')",
                       name=op.f('ck_calendar_events_known_kind')),
    sa.CheckConstraint('end_date > start_date', name=op.f('ck_calendar_events_ends_after_start')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_calendar_events')),
    schema='councilconnect'
    )
    op.execute("ALTER TABLE councilconnect.calendar_events ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table('calendar_events', schema='councilconnect')
