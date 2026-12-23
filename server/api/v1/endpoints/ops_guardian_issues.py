from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload, selectinload

from api.v1.endpoints.auth import require_groups
from core.database import get_db
from models.ops_guardian_issue import OpsGuardianIssue, OpsGuardianIssueCategory, OpsGuardianIssueComment
from models.ops_guardian_project import OpsGuardianProject
from models.user import User
from schemas.ops_guardian_issue import (
    OpsGuardianIssueCategoryIn,
    OpsGuardianIssueCategoryOut,
    OpsGuardianIssueCommentIn,
    OpsGuardianIssueCommentOut,
    OpsGuardianIssueCreate,
    OpsGuardianIssueOut,
    OpsGuardianIssueReorder,
    OpsGuardianIssueUpdate,
)

router = APIRouter()


def _issue_query(db: Session):
    return db.query(OpsGuardianIssue).options(
        joinedload(OpsGuardianIssue.project),
        joinedload(OpsGuardianIssue.category),
        joinedload(OpsGuardianIssue.assignee),
        selectinload(OpsGuardianIssue.comments),
    )


def _get_issue(db: Session, issue_id: int) -> OpsGuardianIssue:
    row = _issue_query(db).filter(OpsGuardianIssue.id == issue_id).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found")
    return row


def _get_project_for_user(db: Session, user_id: int, project_id: int) -> OpsGuardianProject:
    project = (
        db.query(OpsGuardianProject)
        .filter(OpsGuardianProject.id == project_id, OpsGuardianProject.user_id == user_id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Platform not found")
    return project


def _get_category(db: Session, category_id: int) -> OpsGuardianIssueCategory:
    category = db.query(OpsGuardianIssueCategory).filter(OpsGuardianIssueCategory.id == category_id).first()
    if not category:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Category not found")
    return category


def _next_position_in_category(db: Session, category_id: int | None) -> int:
    max_position = (
        db.query(func.max(OpsGuardianIssue.position))
        .filter(OpsGuardianIssue.category_id == category_id)
        .scalar()
    )
    return (max_position or 0) + 1 if max_position is not None else 0


# --- Categories ---


@router.get("/categories", response_model=list[OpsGuardianIssueCategoryOut])
async def list_issue_categories(
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    return db.query(OpsGuardianIssueCategory).order_by(OpsGuardianIssueCategory.column_number).all()


@router.post("/categories", response_model=OpsGuardianIssueCategoryOut)
async def create_issue_category(
    body: OpsGuardianIssueCategoryIn,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Category name is required")
    if db.query(OpsGuardianIssueCategory).filter(OpsGuardianIssueCategory.name == name).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A category with this name already exists")
    if (
        db.query(OpsGuardianIssueCategory)
        .filter(OpsGuardianIssueCategory.column_number == body.column_number)
        .first()
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="A category with this column number already exists"
        )

    row = OpsGuardianIssueCategory(name=name, column_number=body.column_number)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/categories/{category_id}", response_model=OpsGuardianIssueCategoryOut)
async def update_issue_category(
    category_id: int,
    body: OpsGuardianIssueCategoryIn,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    row = _get_category(db, category_id)
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Category name is required")

    duplicate_name = (
        db.query(OpsGuardianIssueCategory)
        .filter(OpsGuardianIssueCategory.name == name, OpsGuardianIssueCategory.id != category_id)
        .first()
    )
    if duplicate_name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A category with this name already exists")

    duplicate_number = (
        db.query(OpsGuardianIssueCategory)
        .filter(
            OpsGuardianIssueCategory.column_number == body.column_number,
            OpsGuardianIssueCategory.id != category_id,
        )
        .first()
    )
    if duplicate_number:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="A category with this column number already exists"
        )

    row.name = name
    row.column_number = body.column_number
    db.commit()
    db.refresh(row)
    return row


@router.delete("/categories/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_issue_category(
    category_id: int,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    row = _get_category(db, category_id)
    in_use = db.query(OpsGuardianIssue).filter(OpsGuardianIssue.category_id == category_id).first()
    if in_use:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete category. Reassign or delete its issues first.",
        )
    db.delete(row)
    db.commit()


# --- Issues ---


@router.get("/", response_model=list[OpsGuardianIssueOut])
async def list_issues(
    project_id: int | None = Query(None),
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    query = _issue_query(db)
    if project_id is not None:
        query = query.filter(OpsGuardianIssue.project_id == project_id)
    return query.order_by(OpsGuardianIssue.created_at.desc()).all()


@router.post("/", response_model=OpsGuardianIssueOut)
async def create_issue(
    body: OpsGuardianIssueCreate,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    title = body.title.strip()
    if not title:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Title is required")

    _get_project_for_user(db, current_user.id, body.project_id)
    if body.category_id is not None:
        _get_category(db, body.category_id)

    row = OpsGuardianIssue(
        title=title,
        description=(body.description or "").strip() or None,
        priority=body.priority,
        position=_next_position_in_category(db, body.category_id),
        project_id=body.project_id,
        category_id=body.category_id,
        assignee_user_id=body.assignee_user_id,
    )
    db.add(row)
    db.commit()
    return _get_issue(db, row.id)


@router.put("/{issue_id}", response_model=OpsGuardianIssueOut)
async def update_issue(
    issue_id: int,
    body: OpsGuardianIssueUpdate,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    row = _get_issue(db, issue_id)
    title = body.title.strip()
    if not title:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Title is required")

    _get_project_for_user(db, current_user.id, body.project_id)
    if body.category_id is not None:
        _get_category(db, body.category_id)

    if body.category_id != row.category_id:
        row.position = _next_position_in_category(db, body.category_id)

    row.title = title
    row.description = (body.description or "").strip() or None
    row.priority = body.priority
    row.project_id = body.project_id
    row.category_id = body.category_id
    row.assignee_user_id = body.assignee_user_id
    db.commit()
    return _get_issue(db, row.id)


@router.patch("/reorder", response_model=list[OpsGuardianIssueOut])
async def reorder_issues(
    body: OpsGuardianIssueReorder,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    if body.category_id is not None:
        _get_category(db, body.category_id)

    rows = db.query(OpsGuardianIssue).filter(OpsGuardianIssue.id.in_(body.issue_ids)).all()
    rows_by_id = {row.id: row for row in rows}
    missing = [issue_id for issue_id in body.issue_ids if issue_id not in rows_by_id]
    if missing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Issue(s) not found: {missing}")

    for position, issue_id in enumerate(body.issue_ids):
        row = rows_by_id[issue_id]
        row.category_id = body.category_id
        row.position = position
    db.commit()

    return (
        _issue_query(db)
        .filter(OpsGuardianIssue.id.in_(body.issue_ids))
        .order_by(OpsGuardianIssue.position)
        .all()
    )


@router.delete("/{issue_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_issue(
    issue_id: int,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    row = _get_issue(db, issue_id)
    db.delete(row)
    db.commit()


# --- Comments ---


@router.get("/{issue_id}/comments", response_model=list[OpsGuardianIssueCommentOut])
async def list_issue_comments(
    issue_id: int,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    _get_issue(db, issue_id)
    return (
        db.query(OpsGuardianIssueComment)
        .options(joinedload(OpsGuardianIssueComment.author))
        .filter(OpsGuardianIssueComment.issue_id == issue_id)
        .order_by(OpsGuardianIssueComment.created_at.desc())
        .all()
    )


@router.post("/{issue_id}/comments", response_model=OpsGuardianIssueCommentOut)
async def add_issue_comment(
    issue_id: int,
    body: OpsGuardianIssueCommentIn,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    _get_issue(db, issue_id)
    text = body.text.strip()
    if not text:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Comment text is required")

    row = OpsGuardianIssueComment(issue_id=issue_id, author_user_id=current_user.id, text=text)
    db.add(row)
    db.commit()
    return (
        db.query(OpsGuardianIssueComment)
        .options(joinedload(OpsGuardianIssueComment.author))
        .filter(OpsGuardianIssueComment.id == row.id)
        .first()
    )
