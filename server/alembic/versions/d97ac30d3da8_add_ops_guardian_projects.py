"""add ops_guardian_projects

Revision ID: d97ac30d3da8
Revises: 661c2c894344
Create Date: 2026-12-11 09:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd97ac30d3da8'
down_revision: Union[str, None] = '661c2c894344'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('ops_guardian_projects',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(length=200), nullable=False),
    sa.Column('url', sa.String(length=500), nullable=False),
    sa.Column('is_live', sa.Boolean(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('user_id', 'name', name='uq_ops_guardian_projects_user_name')
    )
    op.create_index(op.f('ix_ops_guardian_projects_id'), 'ops_guardian_projects', ['id'], unique=False)
    op.create_index(op.f('ix_ops_guardian_projects_user_id'), 'ops_guardian_projects', ['user_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_ops_guardian_projects_user_id'), table_name='ops_guardian_projects')
    op.drop_index(op.f('ix_ops_guardian_projects_id'), table_name='ops_guardian_projects')
    op.drop_table('ops_guardian_projects')
