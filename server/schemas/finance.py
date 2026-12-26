from pydantic import BaseModel
from typing import Optional
from datetime import date, datetime
from decimal import Decimal
from models.finance import TransactionType, EntryType, LedgerGroupCategory


# Parent Ledger Group Schemas
class ParentLedgerGroupBase(BaseModel):
    name: str
    sort_order: Optional[int] = None


class ParentLedgerGroupCreate(ParentLedgerGroupBase):
    pass


class ParentLedgerGroupResponse(ParentLedgerGroupBase):
    id: int
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


# Ledger Group Schemas
class LedgerGroupBase(BaseModel):
    name: str
    parent_ledger_group_id: int
    category: LedgerGroupCategory


class LedgerGroupCreate(LedgerGroupBase):
    pass


class LedgerGroupResponse(LedgerGroupBase):
    id: int
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class LedgerGroupWithParent(LedgerGroupResponse):
    parent_ledger_group: ParentLedgerGroupResponse

    class Config:
        from_attributes = True


# Ledger Schemas
class LedgerBase(BaseModel):
    name: str
    ledger_group_id: int


class LedgerCreate(LedgerBase):
    pass


class LedgerResponse(LedgerBase):
    id: int
    user_id: int
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class LedgerWithGroup(LedgerResponse):
    ledger_group: LedgerGroupResponse

    class Config:
        from_attributes = True


# Ledger Item Schemas
class LedgerItemBase(BaseModel):
    name: str
    ledger_id: int


class LedgerItemCreate(LedgerItemBase):
    is_avoidable: Optional[bool] = None


class LedgerItemAvoidableChange(BaseModel):
    id: int
    is_avoidable: bool


class LedgerItemAvoidableBulkUpdate(BaseModel):
    changes: list[LedgerItemAvoidableChange]


class LedgerItemResponse(LedgerItemBase):
    id: int
    user_id: int
    is_active: bool
    is_avoidable: bool
    created_at: datetime

    class Config:
        from_attributes = True


class LedgerItemWithLedger(LedgerItemResponse):
    ledger: LedgerResponse

    class Config:
        from_attributes = True


# Transaction Schemas
class TransactionItemBase(BaseModel):
    ledger_id: Optional[int] = None
    item_id: Optional[int] = None
    entry_type: EntryType
    amount: Decimal


class TransactionItemCreate(TransactionItemBase):
    pass


class TransactionItemAssign(BaseModel):
    item_id: Optional[int] = None


class TransactionItemResponse(BaseModel):
    id: int
    transaction_id: int
    ledger_id: int
    item_id: Optional[int] = None
    entry_type: EntryType
    amount: Decimal
    created_at: datetime

    class Config:
        from_attributes = True


class UncategorizedLineResponse(BaseModel):
    id: int
    transaction_id: int
    transaction_date: date
    reference: Optional[str] = None
    ledger_id: int
    ledger_name: str
    group_name: str
    parent_group_name: str
    entry_type: EntryType
    amount: Decimal


class TransactionBase(BaseModel):
    transaction_date: date
    reference: Optional[str] = None
    transaction_type: TransactionType
    total_amount: Decimal


class TransactionCreate(TransactionBase):
    items: list[TransactionItemCreate]


class TransactionUpdate(BaseModel):
    transaction_date: Optional[date] = None
    reference: Optional[str] = None
    transaction_type: Optional[TransactionType] = None
    items: Optional[list[TransactionItemCreate]] = None


class TransactionResponse(TransactionBase):
    id: int
    user_id: int
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class TransactionWithItems(TransactionResponse):
    items: list[TransactionItemResponse]

    class Config:
        from_attributes = True


# Upcoming Expense Schemas
class UpcomingExpenseBase(BaseModel):
    name: str
    amount: Decimal
    due_date: date


class UpcomingExpenseCreate(UpcomingExpenseBase):
    pass


class UpcomingExpenseUpdate(BaseModel):
    name: Optional[str] = None
    amount: Optional[Decimal] = None
    due_date: Optional[date] = None


class UpcomingExpenseResponse(UpcomingExpenseBase):
    id: int
    user_id: int
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True
