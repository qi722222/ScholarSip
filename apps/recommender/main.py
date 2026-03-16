"""PaperTrail Recommender Service — FastAPI entry point."""

from __future__ import annotations

import logging
import sys
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Annotated, Any, AsyncIterator

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

from fetch_papers import fetch_arxiv_papers
from rank import RankingEngine, _SKLEARN_AVAILABLE, _TRANSFORMERS_AVAILABLE

# ─── Settings ─────────────────────────────────────────────────────────────────


class Settings(BaseSettings):
    """All configuration is injected via environment variables."""

    recommender_api_key: str = ""
    arxiv_user_agent: str = "PaperTrail/0.1.0"
    log_level: str = "INFO"
    # Set to "true" to use sentence-transformers instead of TF-IDF
    use_transformers: bool = False
    # Comma-separated list of allowed CORS origins ("*" allows all)
    cors_origins: list[str] = ["*"]

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()

# ─── Logging ──────────────────────────────────────────────────────────────────


def _setup_logging(level: str) -> None:
    logging.basicConfig(
        level=getattr(logging, level.upper(), logging.INFO),
        format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
        datefmt="%Y-%m-%dT%H:%M:%SZ",
        stream=sys.stdout,
    )
    # Quieten noisy third-party loggers
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
    logging.getLogger("sentence_transformers").setLevel(logging.WARNING)


_setup_logging(settings.log_level)
logger = logging.getLogger(__name__)

# ─── Shared engine ────────────────────────────────────────────────────────────

_engine = RankingEngine()
_start_time = time.monotonic()

# ─── Lifespan ─────────────────────────────────────────────────────────────────


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    logger.info("PaperTrail Recommender starting up")
    logger.info(
        "Config  sklearn=%s  transformers=%s  use_transformers=%s",
        _SKLEARN_AVAILABLE,
        _TRANSFORMERS_AVAILABLE,
        settings.use_transformers,
    )
    if settings.use_transformers and _TRANSFORMERS_AVAILABLE:
        # Pre-load the model so the first request doesn't block
        _engine.preload_transformer()
    yield
    logger.info("PaperTrail Recommender shut down")


# ─── App ──────────────────────────────────────────────────────────────────────

app = FastAPI(
    title="PaperTrail Recommender",
    description="Daily paper recommendation microservice for PaperTrail",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)

# ─── Auth ─────────────────────────────────────────────────────────────────────

_bearer = HTTPBearer(auto_error=False)


async def verify_api_key(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> None:
    """Validate the Bearer token.  When RECOMMENDER_API_KEY is not set, all
    requests are allowed (useful for local development)."""
    if not settings.recommender_api_key:
        return  # dev mode: no key required
    if credentials is None or credentials.credentials != settings.recommender_api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing API key",
        )


# ─── Request / Response models ────────────────────────────────────────────────


class TopicInput(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    arxiv_category: str = Field(..., pattern=r"^[a-z\-]+(\.[A-Z]+)?$", examples=["cs.LG"])
    keywords: list[str] = Field(default_factory=list, max_length=20)


class RecommendRequest(BaseModel):
    user_id: str = Field(..., min_length=1)
    topics: list[TopicInput] = Field(..., min_length=1, max_length=20)
    top_k: int = Field(default=1, ge=1, le=10)


class PaperResult(BaseModel):
    arxiv_id: str
    title: str
    authors: list[str]
    abstract: str
    url: str
    published_at: str | None = None
    score: float = Field(..., ge=0.0, le=1.0)


class RecommendResponse(BaseModel):
    user_id: str
    recommended_at: datetime
    papers: list[PaperResult]


# ─── Routes ───────────────────────────────────────────────────────────────────


@app.get("/health", summary="Health check")
async def health_check(request: Request) -> dict[str, Any]:
    return {
        "status": "ok",
        "version": app.version,
        "timestamp": datetime.now(tz=timezone.utc).isoformat(),
        "uptime_seconds": round(time.monotonic() - _start_time, 1),
        "capabilities": {
            "tfidf": _SKLEARN_AVAILABLE,
            "transformers": _TRANSFORMERS_AVAILABLE,
            "active_ranker": "transformers" if settings.use_transformers else "tfidf",
        },
    }


@app.post(
    "/recommend",
    response_model=RecommendResponse,
    summary="Generate per-topic paper recommendations",
)
async def recommend(
    request: RecommendRequest,
    _: Annotated[None, Depends(verify_api_key)],
) -> RecommendResponse:
    """For each topic in the request, fetch recent arXiv papers and return the
    top-*top_k* papers ranked by relevance to that topic's keywords.

    Papers are processed per-topic so results are always relevant to the
    specific area — not diluted by other topics' papers.
    """
    logger.info(
        "Recommend request  user=%s  topics=%d  top_k=%d",
        request.user_id,
        len(request.topics),
        request.top_k,
    )

    all_results: list[PaperResult] = []
    skipped_topics: list[str] = []

    for topic in request.topics:
        papers = await _fetch_topic_papers(topic)

        if not papers:
            logger.warning("No papers found  topic=%r  category=%s", topic.name, topic.arxiv_category)
            skipped_topics.append(topic.name)
            continue

        query = " ".join(topic.keywords)
        ranked = _engine.rank(
            query=query,
            papers=papers,
            top_k=request.top_k,
            use_transformers=settings.use_transformers,
        )

        logger.info(
            "Ranked %d → %d papers  topic=%r  query=%r",
            len(papers),
            len(ranked),
            topic.name,
            query[:80],
        )

        for paper in ranked:
            try:
                all_results.append(PaperResult(**paper))
            except Exception as exc:  # noqa: BLE001
                logger.warning("Skipping malformed paper %r: %s", paper.get("arxiv_id"), exc)

    if not all_results:
        detail = "No papers found for any of the given topics"
        if skipped_topics:
            detail += f" (skipped: {', '.join(skipped_topics)})"
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)

    if skipped_topics:
        logger.info("Topics with no results: %s", skipped_topics)

    return RecommendResponse(
        user_id=request.user_id,
        recommended_at=datetime.now(tz=timezone.utc),
        papers=all_results,
    )


# ─── Internal helpers ─────────────────────────────────────────────────────────


async def _fetch_topic_papers(topic: TopicInput) -> list[dict[str, Any]]:
    """Fetch papers for a single topic, returning [] on non-fatal errors."""
    try:
        return await fetch_arxiv_papers(
            category=topic.arxiv_category,
            keywords=topic.keywords,
            user_agent=settings.arxiv_user_agent,
        )
    except Exception as exc:  # noqa: BLE001
        logger.error(
            "Failed to fetch papers  topic=%r  category=%s  error=%s",
            topic.name,
            topic.arxiv_category,
            exc,
        )
        return []
