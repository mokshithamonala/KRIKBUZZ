"""Optional external official cricket data feed adapter."""

from __future__ import annotations

from typing import Any, Optional

import httpx

from app.core.config import get_settings


class CricketProviderAdapter:
    """Clean interface for connecting a licensed cricket score feed."""

    @property
    def is_configured(self) -> bool:
        return get_settings().cricket_api_configured

    async def fetch_live_matches(self) -> Optional[list[dict[str, Any]]]:
        settings = get_settings()
        if not settings.cricket_api_configured:
            return None
        url = f"{settings.cricket_api_base_url.rstrip('/')}/matches/live"
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, headers={"Authorization": f"Bearer {settings.cricket_api_key}"})
            resp.raise_for_status()
            payload = resp.json()
            return payload if isinstance(payload, list) else payload.get("data", [])


cricket_provider = CricketProviderAdapter()
