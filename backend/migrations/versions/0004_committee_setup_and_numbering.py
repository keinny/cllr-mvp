"""committee setup, membership history and reference numbers

Revision ID: 0004
Revises: 0003
Date: 2026-12-30 22:00:00
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None

S = 'councilconnect'
NEW_TABLES = ('committee_terms', 'numbering_rules', 'numbering_starts', 'numbering_changes', 'issued_numbers')


def _seq() -> sa.Column:
    return sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False)


def upgrade() -> None:
    op.add_column('app_state', sa.Column('council_code', sa.Text(), server_default='MMC', nullable=False), schema=S)
    op.add_column('committees', sa.Column('description', sa.Text(), server_default='', nullable=False), schema=S)
    op.add_column('committees', sa.Column('clerk', sa.Text(), server_default='', nullable=False), schema=S)
    op.add_column('committees', sa.Column('quorum', sa.Integer(), nullable=True), schema=S)
    op.add_column('committees', sa.Column('active', sa.Boolean(), server_default=sa.text('true'), nullable=False), schema=S)
    op.add_column('committees', sa.Column('others', postgresql.JSONB(), server_default=sa.text("'[]'::jsonb"), nullable=False), schema=S)
    op.add_column('minutes', sa.Column('reference', sa.Text(), nullable=True), schema=S)

    op.create_table('committee_terms',
    sa.Column('id', sa.Text(), nullable=False),
    sa.Column('committee_code', sa.Text(), nullable=False),
    sa.Column('councillor_id', sa.Text(), nullable=False),
    sa.Column('role', sa.Text(), nullable=False),
    sa.Column('started_on', sa.Date(), nullable=True),
    sa.Column('ended_on', sa.Date(), nullable=True),
    _seq(),
    sa.CheckConstraint('ended_on > started_on', name=op.f('ck_committee_terms_ended_after_start')),
    sa.ForeignKeyConstraint(['committee_code'], [f'{S}.committees.code'], name=op.f('fk_committee_terms_committee_code'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['councillor_id'], [f'{S}.councillors.id'], name=op.f('fk_committee_terms_councillor_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_committee_terms')),
    schema=S
    )
    op.create_index(op.f('ix_committee_terms_committee_code'), 'committee_terms', ['committee_code'], unique=False, schema=S)
    op.create_table('numbering_rules',
    sa.Column('record_type', sa.Text(), nullable=False),
    sa.Column('series', sa.Text(), nullable=False),
    sa.Column('pattern', sa.Text(), nullable=False),
    sa.Column('width', sa.Integer(), nullable=False),
    sa.Column('reset', sa.Text(), nullable=False),
    sa.Column('reset_month', sa.Integer(), nullable=False),
    sa.Column('approved_by', sa.Text(), nullable=False),
    _seq(),
    sa.CheckConstraint("record_type IN ('Meeting', 'Minutes', 'Resolution')", name=op.f('ck_numbering_rules_known_type')),
    sa.CheckConstraint("reset IN ('Never', 'Yearly', 'Meeting')", name=op.f('ck_numbering_rules_known_reset')),
    sa.PrimaryKeyConstraint('record_type', 'series', name=op.f('pk_numbering_rules')),
    schema=S
    )
    op.create_table('numbering_starts',
    sa.Column('record_type', sa.Text(), nullable=False),
    sa.Column('series', sa.Text(), nullable=False),
    sa.Column('period', sa.Text(), nullable=False),
    sa.Column('number', sa.Integer(), nullable=False),
    _seq(),
    sa.PrimaryKeyConstraint('record_type', 'series', 'period', name=op.f('pk_numbering_starts')),
    schema=S
    )
    op.create_table('numbering_changes',
    sa.Column('id', sa.Text(), nullable=False),
    sa.Column('at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('by', sa.Text(), nullable=False),
    sa.Column('record_type', sa.Text(), nullable=True),
    sa.Column('series', sa.Text(), nullable=False),
    sa.Column('change', sa.Text(), nullable=False),
    sa.Column('reason', sa.Text(), nullable=False),
    _seq(),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_numbering_changes')),
    schema=S
    )
    op.create_table('issued_numbers',
    sa.Column('id', sa.Text(), nullable=False),
    sa.Column('record_type', sa.Text(), nullable=False),
    sa.Column('series', sa.Text(), nullable=False),
    sa.Column('number', sa.Integer(), nullable=False),
    sa.Column('reference', sa.Text(), nullable=False),
    sa.Column('date', sa.Date(), nullable=False),
    sa.Column('meeting_id', sa.Text(), nullable=False),
    sa.Column('record_id', sa.Text(), nullable=False),
    sa.Column('issued_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('voided_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('void_reason', sa.Text(), nullable=True),
    _seq(),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_issued_numbers')),
    sa.UniqueConstraint('record_type', 'reference', name=op.f('uq_issued_numbers_record_type')),
    schema=S
    )
    for table in NEW_TABLES:
        op.execute(f'ALTER TABLE {S}.{table} ENABLE ROW LEVEL SECURITY')

    # Records made before this change. References were MMC/CODE/number/year, and CODE/meeting/year/number for resolutions.
    op.execute(f"""INSERT INTO {S}.committee_terms (id, committee_code, councillor_id, role)
        SELECT 't-' || c.code || '-' || s.councillor_id, c.code, s.councillor_id, s.role
        FROM {S}.councillor_committees s JOIN {S}.committees c ON c.name = s.name ORDER BY s.seq""")
    op.execute(f"""INSERT INTO {S}.numbering_rules (record_type, series, pattern, width, reset, reset_month, approved_by)
        SELECT r.* FROM (VALUES
            ('Meeting', '', '[council]/[code]/[number]/[year]', 2, 'Yearly', 1, ''),
            ('Minutes', '', '[council]/[code]/MIN/[number]/[year]', 2, 'Yearly', 1, ''),
            ('Resolution', '', '[code]/[meeting]/[year]/[number]', 2, 'Meeting', 1, '')) r
        WHERE EXISTS (SELECT 1 FROM {S}.app_state)""")
    op.execute(f"""INSERT INTO {S}.issued_numbers (id, record_type, series, number, reference, date, meeting_id, record_id, issued_at)
        SELECT DISTINCT ON (reference) 'n-meeting-' || id, 'Meeting', split_part(reference, '/', 2), split_part(reference, '/', 3)::int,
            reference, date, id, id, created_at
        FROM {S}.meetings ORDER BY reference, seq""")
    op.execute(f"""INSERT INTO {S}.issued_numbers (id, record_type, series, number, reference, date, meeting_id, record_id, issued_at)
        SELECT DISTINCT ON (r.reference) 'n-resolution-' || r.id, 'Resolution', split_part(r.reference, '/', 1), split_part(r.reference, '/', 4)::int,
            r.reference, m.date, m.id, r.id, m.created_at
        FROM {S}.resolutions r JOIN {S}.meetings m ON m.id = r.meeting_id ORDER BY r.reference, r.seq""")
    op.drop_table('councillor_committees', schema=S)


def downgrade() -> None:
    op.create_table('councillor_committees',
    sa.Column('councillor_id', sa.Text(), nullable=False),
    sa.Column('name', sa.Text(), nullable=False),
    sa.Column('role', sa.Text(), nullable=False),
    _seq(),
    sa.ForeignKeyConstraint(['councillor_id'], [f'{S}.councillors.id'], name=op.f('fk_councillor_committees_councillor_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('councillor_id', 'name', name=op.f('pk_councillor_committees')),
    schema=S
    )
    op.execute(f'ALTER TABLE {S}.councillor_committees ENABLE ROW LEVEL SECURITY')
    op.execute(f"""INSERT INTO {S}.councillor_committees (councillor_id, name, role)
        SELECT t.councillor_id, c.name, t.role FROM {S}.committee_terms t JOIN {S}.committees c ON c.code = t.committee_code
        WHERE t.ended_on IS NULL ORDER BY t.seq""")
    for table in reversed(NEW_TABLES):
        op.drop_table(table, schema=S)
    op.drop_column('minutes', 'reference', schema=S)
    for column in ('others', 'active', 'quorum', 'clerk', 'description'):
        op.drop_column('committees', column, schema=S)
    op.drop_column('app_state', 'council_code', schema=S)
