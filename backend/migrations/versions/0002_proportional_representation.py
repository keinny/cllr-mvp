"""councillors elected by proportional representation

Revision ID: 0002
Revises: 0001
Date: 2026-12-30 07:30:00
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column('councillors', 'ward', nullable=True, schema='councilconnect')
    op.add_column('councillors', sa.Column('pr_category', sa.Text()), schema='councilconnect')
    op.create_check_constraint(op.f('ck_councillors_ward_or_pr'), 'councillors',
                               "(ward IS NULL) <> (pr_category IS NULL)", schema='councilconnect')
    op.create_check_constraint(op.f('ck_councillors_known_pr_category'), 'councillors',
                               "pr_category IN ('Women', 'Youth', 'Persons with disabilities')", schema='councilconnect')


def downgrade() -> None:
    """Stops, and changes nothing, while there are councillors without a ward."""
    op.alter_column('councillors', 'ward', nullable=False, schema='councilconnect')
    op.drop_constraint(op.f('ck_councillors_known_pr_category'), 'councillors', schema='councilconnect')
    op.drop_constraint(op.f('ck_councillors_ward_or_pr'), 'councillors', schema='councilconnect')
    op.drop_column('councillors', 'pr_category', schema='councilconnect')
