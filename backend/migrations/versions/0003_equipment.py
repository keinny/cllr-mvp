"""council equipment held by councillors

Revision ID: 0003
Revises: 0002
Date: 2026-12-30 08:00:00
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('equipment',
    sa.Column('id', sa.Text(), nullable=False),
    sa.Column('councillor_id', sa.Text(), nullable=False),
    sa.Column('kind', sa.Text(), nullable=False),
    sa.Column('name', sa.Text(), nullable=False),
    sa.Column('serial_number', sa.Text(), nullable=False),
    sa.Column('asset_number', sa.Text(), nullable=False),
    sa.Column('issued_on', sa.Date(), nullable=False),
    sa.Column('returned_on', sa.Date(), nullable=True),
    sa.Column('note', sa.Text(), nullable=False),
    sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.CheckConstraint("kind IN ('Tablet', 'Laptop', 'Phone', 'SIM card or modem', 'Other')", name=op.f('ck_equipment_known_kind')),
    sa.CheckConstraint("returned_on >= issued_on", name=op.f('ck_equipment_returned_after_issue')),
    sa.ForeignKeyConstraint(['councillor_id'], ['councilconnect.councillors.id'], name=op.f('fk_equipment_councillor_id'), ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_equipment')),
    schema='councilconnect'
    )
    op.create_index(op.f('ix_equipment_councillor_id'), 'equipment', ['councillor_id'], unique=False, schema='councilconnect')
    op.execute("ALTER TABLE councilconnect.equipment ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table('equipment', schema='councilconnect')
