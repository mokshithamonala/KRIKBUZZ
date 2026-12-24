"""Pytest fixtures for KRIKBUZZ LIVE backend tests."""

from __future__ import annotations

import pathlib
import sys

import pytest

ROOT = pathlib.Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


@pytest.fixture
def jwt_secret() -> str:
    return "test-only-hs256-secret-key-do-not-use-in-prod"
