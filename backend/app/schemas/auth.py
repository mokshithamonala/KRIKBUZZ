"""Auth request/response schemas (never accept client-supplied roles!)."""

from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    username: str = Field(min_length=2, max_length=40)
    display_name: str = Field(min_length=1, max_length=80)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class PasswordResetRequest(BaseModel):
    email: EmailStr


class AuthUserResponse(BaseModel):
    id: str
    email: str
    username: str
    display_name: str
    bio: str = ""
    avatar_initials: str = "KB"
    status: str = "active"
    roles: List[str] = Field(default_factory=lambda: ["USER"])
    points_balance: int = 0
    level: str = "Rookie"
    favourite_teams: List[str] = Field(default_factory=list)
    favourite_players: List[str] = Field(default_factory=list)
    verified_email: bool = False


class AuthSessionResponse(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "bearer"
    expires_in: Optional[int] = None
    user: AuthUserResponse
