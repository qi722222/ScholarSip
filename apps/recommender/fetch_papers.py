"""Fetch papers from the arXiv Atom API with rate limiting, retry, and logging."""

import asyncio
import logging
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx

logger = logging.getLogger(__name__)

# ─── Constants ────────────────────────────────────────────────────────────────

ARXIV_API_URL = "https://export.arxiv.org/api/query"
RATE_LIMIT_SECONDS = 3.0   # arXiv ToS: ≥3 s between requests
MAX_RETRIES = 3
RETRY_BASE_BACKOFF = 2.0   # seconds; doubles on each retry

_NS = {
    "atom": "http://www.w3.org/2005/Atom",
    "arxiv": "http://arxiv.org/schemas/atom",
}

# ─── Rate-limit state ─────────────────────────────────────────────────────────
# asyncio.Lock serialises concurrent callers so the 3-second gap is honoured
# even when multiple topics are fetched in the same event-loop iteration.

_rate_lock: asyncio.Lock | None = None
_last_request_at: float = 0.0


def _get_rate_lock() -> asyncio.Lock:
    """Lazily create the lock inside a running event loop."""
    global _rate_lock
    if _rate_lock is None:
        _rate_lock = asyncio.Lock()
    return _rate_lock


# ─── Public API ───────────────────────────────────────────────────────────────


async def fetch_arxiv_papers(
    category: str,
    keywords: list[str],
    *,
    max_results: int = 50,
    days_back: int = 7,
    user_agent: str = "PaperTrail/0.1.0",
) -> list[dict[str, Any]]:
    """Fetch recent papers from arXiv for a category + keyword combination.

    Returns a list of paper dicts, each with keys:
        arxiv_id, title, authors, abstract, url, published_at
    Papers older than *days_back* days are excluded.
    """
    global _last_request_at

    query = _build_query(category, keywords)
    params: dict[str, Any] = {
        "search_query": query,
        "start": 0,
        "max_results": max_results,
        "sortBy": "submittedDate",
        "sortOrder": "descending",
    }

    logger.info(
        "Fetching arXiv papers  category=%s  keywords=%s  query=%r",
        category,
        keywords,
        query,
    )

    lock = _get_rate_lock()
    async with lock:
        # Enforce the minimum inter-request gap while holding the lock so that
        # two concurrent callers cannot both pass the gate simultaneously.
        gap = RATE_LIMIT_SECONDS - (time.monotonic() - _last_request_at)
        if gap > 0:
            logger.debug("Rate-limit: sleeping %.2f s", gap)
            await asyncio.sleep(gap)

        xml_text = await _fetch_with_retry(params, user_agent)
        _last_request_at = time.monotonic()

    papers = _parse_atom(xml_text, days_back=days_back)
    logger.info("Parsed %d papers  category=%s", len(papers), category)
    return papers


# ─── Query builder ────────────────────────────────────────────────────────────


def _build_query(category: str, keywords: list[str]) -> str:
    """Build an arXiv query string.

    Strategy: category is required; keywords are optional and are joined with
    OR so that any matching keyword qualifies a paper (the ranker will then
    score by relevance).  Multi-word keywords are quoted.
    """
    clean = [kw.strip() for kw in keywords if kw.strip()]
    if not clean:
        return f"cat:{category}"

    kw_clauses = [f'all:"{kw}"' if " " in kw else f"all:{kw}" for kw in clean]
    return f"cat:{category} AND ({' OR '.join(kw_clauses)})"


# ─── HTTP fetch with retry ────────────────────────────────────────────────────


async def _fetch_with_retry(params: dict[str, Any], user_agent: str) -> str:
    """GET arXiv with exponential-backoff retry on transient (5xx/network) errors."""
    backoff = RETRY_BASE_BACKOFF
    last_exc: Exception | None = None

    for attempt in range(1, MAX_RETRIES + 1):
        try:
            async with httpx.AsyncClient(
                timeout=30.0,
                headers={"User-Agent": user_agent},
                follow_redirects=True,
            ) as client:
                resp = await client.get(ARXIV_API_URL, params=params)
                resp.raise_for_status()
                return resp.text

        except httpx.HTTPStatusError as exc:
            last_exc = exc
            if exc.response.status_code < 500:
                # 4xx errors are not transient — fail immediately
                logger.error("arXiv HTTP %d: %s", exc.response.status_code, exc)
                raise
            logger.warning(
                "arXiv HTTP %d (attempt %d/%d)", exc.response.status_code, attempt, MAX_RETRIES
            )

        except httpx.RequestError as exc:
            last_exc = exc
            logger.warning("arXiv network error (attempt %d/%d): %s", attempt, MAX_RETRIES, exc)

        if attempt < MAX_RETRIES:
            logger.debug("Retrying in %.1f s", backoff)
            await asyncio.sleep(backoff)
            backoff *= 2

    raise RuntimeError(
        f"arXiv API unreachable after {MAX_RETRIES} attempts"
    ) from last_exc


# ─── XML parsing ─────────────────────────────────────────────────────────────


def _parse_atom(xml_text: str, *, days_back: int) -> list[dict[str, Any]]:
    """Parse an arXiv Atom feed and return a list of paper dicts."""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as exc:
        logger.error("Failed to parse arXiv XML: %s", exc)
        return []

    cutoff = datetime.now(tz=timezone.utc) - timedelta(days=days_back)
    papers: list[dict[str, Any]] = []

    for entry in root.findall("atom:entry", _NS):
        paper = _parse_entry(entry, cutoff=cutoff)
        if paper is not None:
            papers.append(paper)

    return papers


def _parse_entry(
    entry: ET.Element,
    *,
    cutoff: datetime,
) -> dict[str, Any] | None:
    """Parse a single <entry> element.  Returns None if the entry should be skipped."""

    # ── Published date ────────────────────────────────────────────────────────
    raw_date = (entry.findtext("atom:published", default="", namespaces=_NS) or "").strip()
    if not raw_date:
        logger.debug("Skipping entry with missing published date")
        return None

    try:
        published_at = datetime.fromisoformat(raw_date.replace("Z", "+00:00"))
    except ValueError:
        logger.debug("Skipping entry with unparseable date %r", raw_date)
        return None

    if published_at < cutoff:
        return None  # outside the requested time window

    # ── arXiv ID ──────────────────────────────────────────────────────────────
    raw_id = (entry.findtext("atom:id", default="", namespaces=_NS) or "").strip()
    # URL form: http://arxiv.org/abs/2301.07041v2  →  2301.07041
    arxiv_id = raw_id.split("/abs/")[-1] if "/abs/" in raw_id else raw_id
    # Strip version suffix  (2301.07041v2 → 2301.07041)
    if arxiv_id and "v" in arxiv_id.split(".")[-1]:
        arxiv_id = arxiv_id.rsplit("v", 1)[0]

    if not arxiv_id:
        logger.debug("Skipping entry with empty arXiv ID (raw: %r)", raw_id)
        return None

    # ── Title ─────────────────────────────────────────────────────────────────
    title = (entry.findtext("atom:title", default="", namespaces=_NS) or "").strip()
    title = " ".join(title.split())  # collapse internal whitespace

    # ── Abstract ─────────────────────────────────────────────────────────────
    abstract = (entry.findtext("atom:summary", default="", namespaces=_NS) or "").strip()
    abstract = " ".join(abstract.split())

    # ── Authors ───────────────────────────────────────────────────────────────
    authors: list[str] = []
    for author_el in entry.findall("atom:author", _NS):
        name = (author_el.findtext("atom:name", default="", namespaces=_NS) or "").strip()
        if name:
            authors.append(name)

    return {
        "arxiv_id": arxiv_id,
        "title": title,
        "authors": authors,
        "abstract": abstract,
        "url": f"https://arxiv.org/abs/{arxiv_id}",
        "published_at": published_at.isoformat(),
    }
