"""first tables

Revision ID: 0001
Revises: 
Date: 2026-12-27 14:30:00.433464
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = '0001'
down_revision = None
branch_labels = None
depends_on = None

TABLES = [
    "accounts", "agenda_item_resolutions", "agenda_items", "announcements", "app_state", "attendance", "audit_log", "committees",
    "councillor_committees", "councillor_contacts", "councillors", "documents", "meetings", "minutes", "progress_notes", "resolutions",
]


def upgrade() -> None:
    op.create_table('announcements',
    sa.Column('id', sa.Text(), nullable=False),
    sa.Column('title', sa.Text(), nullable=False),
    sa.Column('body', sa.Text(), nullable=False),
    sa.Column('date', sa.Date(), nullable=False),
    sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_announcements')),
    schema='councilconnect'
    )
    op.create_table('app_state',
    sa.Column('id', sa.Integer(), autoincrement=False, nullable=False),
    sa.Column('council_name', sa.Text(), nullable=False),
    sa.Column('revision', sa.BigInteger(), server_default=sa.text('0'), nullable=False),
    sa.CheckConstraint('id = 1', name=op.f('ck_app_state_one_row')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_app_state')),
    schema='councilconnect'
    )
    op.create_table('audit_log',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column('at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('actor_id', sa.Text(), nullable=True),
    sa.Column('actor_name', sa.Text(), nullable=False),
    sa.Column('action', sa.Text(), nullable=False),
    sa.Column('target', sa.Text(), server_default='', nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_audit_log')),
    schema='councilconnect'
    )
    op.create_index('ix_audit_log_at', 'audit_log', ['at'], unique=False, schema='councilconnect')
    op.create_table('committees',
    sa.Column('code', sa.Text(), nullable=False),
    sa.Column('name', sa.Text(), nullable=False),
    sa.Column('kind', sa.Text(), nullable=False),
    sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.PrimaryKeyConstraint('code', name=op.f('pk_committees')),
    sa.UniqueConstraint('name', name=op.f('uq_committees_name')),
    schema='councilconnect'
    )
    op.create_table('councillors',
    sa.Column('id', sa.Text(), nullable=False),
    sa.Column('name', sa.Text(), nullable=False),
    sa.Column('ward', sa.Text(), nullable=False),
    sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_councillors')),
    schema='councilconnect'
    )
    op.create_table('meetings',
    sa.Column('id', sa.Text(), nullable=False),
    sa.Column('reference', sa.Text(), nullable=False),
    sa.Column('title', sa.Text(), nullable=False),
    sa.Column('type', sa.Text(), nullable=False),
    sa.Column('committee', sa.Text(), nullable=True),
    sa.Column('date', sa.Date(), nullable=False),
    sa.Column('start_time', sa.Text(), nullable=False),
    sa.Column('venue', sa.Text(), nullable=False),
    sa.Column('status', sa.Text(), nullable=False),
    sa.Column('description', sa.Text(), server_default='', nullable=False),
    sa.Column('notice', sa.Text(), server_default='', nullable=False),
    sa.Column('chair', sa.Text(), nullable=False),
    sa.Column('attendance_opened_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_meetings')),
    schema='councilconnect'
    )
    op.create_table('accounts',
    sa.Column('id', sa.Text(), nullable=False),
    sa.Column('auth_user_id', sa.UUID(as_uuid=False), nullable=False),
    sa.Column('email', sa.Text(), nullable=False),
    sa.Column('name', sa.Text(), nullable=False),
    sa.Column('role', sa.Text(), nullable=False),
    sa.Column('title', sa.Text(), server_default='', nullable=False),
    sa.Column('councillor_id', sa.Text(), nullable=True),
    sa.Column('active', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.Column('must_change_password', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.Column('session_version', sa.Integer(), server_default=sa.text('1'), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("(role = 'councillor') = (councillor_id IS NOT NULL)", name=op.f('ck_accounts_councillor_link')),
    sa.CheckConstraint("role IN ('councillor', 'clerk', 'secretary', 'management', 'admin')", name=op.f('ck_accounts_known_role')),
    sa.CheckConstraint('email = lower(email)', name=op.f('ck_accounts_email_lowercase')),
    sa.ForeignKeyConstraint(['councillor_id'], ['councilconnect.councillors.id'], name=op.f('fk_accounts_councillor_id'), ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_accounts')),
    sa.UniqueConstraint('auth_user_id', name=op.f('uq_accounts_auth_user_id')),
    sa.UniqueConstraint('councillor_id', name=op.f('uq_accounts_councillor_id')),
    sa.UniqueConstraint('email', name=op.f('uq_accounts_email')),
    schema='councilconnect'
    )
    op.create_table('agenda_items',
    sa.Column('id', sa.Text(), nullable=False),
    sa.Column('meeting_id', sa.Text(), nullable=False),
    sa.Column('number', sa.Integer(), nullable=False),
    sa.Column('title', sa.Text(), nullable=False),
    sa.Column('description', sa.Text(), server_default='', nullable=False),
    sa.Column('department', sa.Text(), nullable=False),
    sa.Column('presenter', sa.Text(), nullable=True),
    sa.Column('status', sa.Text(), nullable=False),
    sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.ForeignKeyConstraint(['meeting_id'], ['councilconnect.meetings.id'], name=op.f('fk_agenda_items_meeting_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_agenda_items')),
    sa.UniqueConstraint('meeting_id', 'number', deferrable=True, initially='DEFERRED', name=op.f('uq_agenda_items_meeting_id')),
    schema='councilconnect'
    )
    op.create_table('attendance',
    sa.Column('meeting_id', sa.Text(), nullable=False),
    sa.Column('councillor_id', sa.Text(), nullable=False),
    sa.Column('status', sa.Text(), nullable=False),
    sa.Column('signed_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('signature', postgresql.JSONB(none_as_null=True, astext_type=sa.Text()), nullable=True),
    sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.ForeignKeyConstraint(['councillor_id'], ['councilconnect.councillors.id'], name=op.f('fk_attendance_councillor_id'), ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['meeting_id'], ['councilconnect.meetings.id'], name=op.f('fk_attendance_meeting_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('meeting_id', 'councillor_id', name=op.f('pk_attendance')),
    schema='councilconnect'
    )
    op.create_table('councillor_committees',
    sa.Column('councillor_id', sa.Text(), nullable=False),
    sa.Column('name', sa.Text(), nullable=False),
    sa.Column('role', sa.Text(), nullable=False),
    sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.ForeignKeyConstraint(['councillor_id'], ['councilconnect.councillors.id'], name=op.f('fk_councillor_committees_councillor_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('councillor_id', 'name', name=op.f('pk_councillor_committees')),
    schema='councilconnect'
    )
    op.create_table('councillor_contacts',
    sa.Column('councillor_id', sa.Text(), nullable=False),
    sa.Column('phone', sa.Text(), nullable=True),
    sa.Column('email', sa.Text(), nullable=True),
    sa.ForeignKeyConstraint(['councillor_id'], ['councilconnect.councillors.id'], name=op.f('fk_councillor_contacts_councillor_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('councillor_id', name=op.f('pk_councillor_contacts')),
    schema='councilconnect'
    )
    op.create_table('documents',
    sa.Column('id', sa.Text(), nullable=False),
    sa.Column('version_group_id', sa.Text(), nullable=False),
    sa.Column('version', sa.Integer(), nullable=False),
    sa.Column('meeting_id', sa.Text(), nullable=True),
    sa.Column('agenda_item_id', sa.Text(), nullable=True),
    sa.Column('title', sa.Text(), nullable=False),
    sa.Column('category', sa.Text(), nullable=False),
    sa.Column('status', sa.Text(), nullable=False),
    sa.Column('file_kind', sa.Text(), nullable=False),
    sa.Column('file_name', sa.Text(), nullable=False),
    sa.Column('size_bytes', sa.BigInteger(), nullable=False),
    sa.Column('storage_key', sa.Text(), nullable=False),
    sa.Column('department', sa.Text(), nullable=True),
    sa.Column('description', sa.Text(), nullable=True),
    sa.Column('uploaded_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('uploaded_by', sa.Text(), nullable=False),
    sa.Column('budget_year', sa.Integer(), nullable=True),
    sa.Column('budget_type', sa.Text(), nullable=True),
    sa.Column('demo_figure_zmw', sa.BigInteger(), nullable=True),
    sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.ForeignKeyConstraint(['agenda_item_id'], ['councilconnect.agenda_items.id'], name=op.f('fk_documents_agenda_item_id'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['meeting_id'], ['councilconnect.meetings.id'], name=op.f('fk_documents_meeting_id'), ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_documents')),
    schema='councilconnect'
    )
    op.create_index(op.f('ix_documents_meeting_id'), 'documents', ['meeting_id'], unique=False, schema='councilconnect')
    op.create_index(op.f('ix_documents_version_group_id'), 'documents', ['version_group_id'], unique=False, schema='councilconnect')
    op.create_table('minutes',
    sa.Column('meeting_id', sa.Text(), nullable=False),
    sa.Column('status', sa.Text(), nullable=False),
    sa.Column('opened_at', sa.Text(), nullable=True),
    sa.Column('closed_at', sa.Text(), nullable=True),
    sa.Column('in_attendance', sa.Text(), nullable=False),
    sa.Column('opening', sa.Text(), nullable=False),
    sa.Column('matters_arising', sa.Text(), nullable=False),
    sa.Column('item_notes', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
    sa.Column('other_business', sa.Text(), nullable=False),
    sa.Column('closing', sa.Text(), nullable=False),
    sa.Column('confirmed_on', sa.Date(), nullable=True),
    sa.Column('signed_by', sa.Text(), nullable=True),
    sa.Column('version', sa.Integer(), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_by', sa.Text(), nullable=False),
    sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.ForeignKeyConstraint(['meeting_id'], ['councilconnect.meetings.id'], name=op.f('fk_minutes_meeting_id'), ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('meeting_id', name=op.f('pk_minutes')),
    schema='councilconnect'
    )
    op.create_table('resolutions',
    sa.Column('id', sa.Text(), nullable=False),
    sa.Column('reference', sa.Text(), nullable=False),
    sa.Column('meeting_id', sa.Text(), nullable=False),
    sa.Column('agenda_item_id', sa.Text(), nullable=True),
    sa.Column('subject', sa.Text(), nullable=False),
    sa.Column('wording', sa.Text(), nullable=False),
    sa.Column('department', sa.Text(), nullable=False),
    sa.Column('proposed_by', sa.Text(), nullable=True),
    sa.Column('seconded_by', sa.Text(), nullable=True),
    sa.Column('date_adopted', sa.Date(), nullable=True),
    sa.Column('target_date', sa.Date(), nullable=True),
    sa.Column('status', sa.Text(), nullable=False),
    sa.Column('record_status', sa.Text(), nullable=False),
    sa.Column('kind', sa.Text(), server_default='Resolution', nullable=False),
    sa.Column('council_decision', sa.Text(), nullable=True),
    sa.Column('council_meeting_id', sa.Text(), nullable=True),
    sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.CheckConstraint('proposed_by <> seconded_by', name=op.f('ck_resolutions_different_movers')),
    sa.ForeignKeyConstraint(['agenda_item_id'], ['councilconnect.agenda_items.id'], name=op.f('fk_resolutions_agenda_item_id'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['meeting_id'], ['councilconnect.meetings.id'], name=op.f('fk_resolutions_meeting_id'), ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['council_meeting_id'], ['councilconnect.meetings.id'], name=op.f('fk_resolutions_council_meeting_id'), ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['proposed_by'], ['councilconnect.councillors.id'], name=op.f('fk_resolutions_proposed_by'), ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['seconded_by'], ['councilconnect.councillors.id'], name=op.f('fk_resolutions_seconded_by'), ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_resolutions')),
    schema='councilconnect'
    )
    op.create_index(op.f('ix_resolutions_meeting_id'), 'resolutions', ['meeting_id'], unique=False, schema='councilconnect')
    op.create_table('agenda_item_resolutions',
    sa.Column('agenda_item_id', sa.Text(), nullable=False),
    sa.Column('resolution_id', sa.Text(), nullable=False),
    sa.Column('seq', sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.ForeignKeyConstraint(['agenda_item_id'], ['councilconnect.agenda_items.id'], name=op.f('fk_agenda_item_resolutions_agenda_item_id'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['resolution_id'], ['councilconnect.resolutions.id'], name=op.f('fk_agenda_item_resolutions_resolution_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('agenda_item_id', 'resolution_id', name=op.f('pk_agenda_item_resolutions')),
    schema='councilconnect'
    )
    op.create_table('progress_notes',
    sa.Column('resolution_id', sa.Text(), nullable=False),
    sa.Column('position', sa.Integer(), autoincrement=False, nullable=False),
    sa.Column('date', sa.Date(), nullable=False),
    sa.Column('note', sa.Text(), nullable=False),
    sa.Column('author', sa.Text(), nullable=False),
    sa.ForeignKeyConstraint(['resolution_id'], ['councilconnect.resolutions.id'], name=op.f('fk_progress_notes_resolution_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('resolution_id', 'position', name=op.f('pk_progress_notes')),
    schema='councilconnect'
    )
    # No policies on purpose: only the server, which owns the tables, can reach them.
    # Without this, a mistake in Supabase's API settings would open them to anyone.
    for table in TABLES:
        op.execute(f"ALTER TABLE councilconnect.{table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table('progress_notes', schema='councilconnect')
    op.drop_table('agenda_item_resolutions', schema='councilconnect')
    op.drop_index(op.f('ix_resolutions_meeting_id'), table_name='resolutions', schema='councilconnect')
    op.drop_table('resolutions', schema='councilconnect')
    op.drop_table('minutes', schema='councilconnect')
    op.drop_index(op.f('ix_documents_version_group_id'), table_name='documents', schema='councilconnect')
    op.drop_index(op.f('ix_documents_meeting_id'), table_name='documents', schema='councilconnect')
    op.drop_table('documents', schema='councilconnect')
    op.drop_table('councillor_contacts', schema='councilconnect')
    op.drop_table('councillor_committees', schema='councilconnect')
    op.drop_table('attendance', schema='councilconnect')
    op.drop_table('agenda_items', schema='councilconnect')
    op.drop_table('accounts', schema='councilconnect')
    op.drop_table('meetings', schema='councilconnect')
    op.drop_table('councillors', schema='councilconnect')
    op.drop_table('committees', schema='councilconnect')
    op.drop_index('ix_audit_log_at', table_name='audit_log', schema='councilconnect')
    op.drop_table('audit_log', schema='councilconnect')
    op.drop_table('app_state', schema='councilconnect')
    op.drop_table('announcements', schema='councilconnect')
