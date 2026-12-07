from collections.abc import Generator
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

SQLALCHEMY_DATABASE_URL = "sqlite:///./researchgraph.db"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
)


@event.listens_for(engine, "connect")
def _set_sqlite_pragma(dbapi_connection, _connection_record) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from sqlalchemy import text
    from app import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    with engine.connect() as conn:
        cols = [row[1] for row in conn.execute(text("PRAGMA table_info(workspaces)")).fetchall()]
        if "share_token" not in cols:
            conn.execute(text("ALTER TABLE workspaces ADD COLUMN share_token VARCHAR(64)"))
            conn.execute(
                text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS ix_workspaces_share_token "
                    "ON workspaces (share_token)"
                )
            )
            conn.commit()
        if "agents_paused" not in cols:
            conn.execute(
                text("ALTER TABLE workspaces ADD COLUMN agents_paused BOOLEAN NOT NULL DEFAULT 0")
            )
            conn.commit()
        action_cols = [
            row[1] for row in conn.execute(text("PRAGMA table_info(agent_actions)")).fetchall()
        ]
        if "agent_name" not in action_cols:
            conn.execute(text("ALTER TABLE agent_actions ADD COLUMN agent_name VARCHAR(120)"))
            conn.commit()
        if "simulated" not in action_cols:
            conn.execute(
                text("ALTER TABLE agent_actions ADD COLUMN simulated BOOLEAN NOT NULL DEFAULT 0")
            )
            conn.commit()
        existing_approvals = conn.execute(text("SELECT COUNT(*) FROM pending_approvals")).scalar()
        if existing_approvals == 0:
            pending_row = conn.execute(
                text(
                    "SELECT id, workspace_id, agent_id, reason FROM agent_actions "
                    "WHERE id = 'action-pip-sacrebleu' AND resolved_at IS NULL LIMIT 1"
                )
            ).fetchone()
            if pending_row:
                conn.execute(
                    text(
                        "INSERT INTO pending_approvals "
                        "(id, workspace_id, agent_id, agent_name, action_type, command, reason, status, created_at) "
                        "VALUES ('approval-pip-sacrebleu', :ws_id, :ag_id, 'Env Fixer', 'install_package', "
                        "'pip install sacrebleu==2.4.0', :reason, 'pending', CURRENT_TIMESTAMP)"
                    ),
                    {"ws_id": pending_row[1], "ag_id": pending_row[2], "reason": pending_row[3]},
                )
                conn.commit()
