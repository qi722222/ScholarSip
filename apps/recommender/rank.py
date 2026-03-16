"""Paper relevance ranking — TF-IDF (default) or sentence-transformers (optional)."""

from __future__ import annotations

import logging
from typing import Any

import numpy as np

logger = logging.getLogger(__name__)

# ─── Optional dependency guards ───────────────────────────────────────────────

try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity as _cosine_similarity

    _SKLEARN_AVAILABLE = True
except ImportError:  # pragma: no cover
    _SKLEARN_AVAILABLE = False
    logger.warning("scikit-learn not installed; TF-IDF ranking unavailable")

try:
    from sentence_transformers import SentenceTransformer
    from sentence_transformers import util as st_util

    _TRANSFORMERS_AVAILABLE = True
except ImportError:
    _TRANSFORMERS_AVAILABLE = False

# ─── RankingEngine ────────────────────────────────────────────────────────────


class RankingEngine:
    """Stateful ranking engine.  The sentence-transformer model is loaded once
    and reused across calls (lazy initialisation)."""

    _TRANSFORMER_MODEL_NAME = "all-MiniLM-L6-v2"

    def __init__(self) -> None:
        self._st_model: Any | None = None  # loaded on first use

    # ── Public interface ──────────────────────────────────────────────────────

    def rank(
        self,
        query: str,
        papers: list[dict[str, Any]],
        top_k: int = 5,
        *,
        use_transformers: bool = False,
    ) -> list[dict[str, Any]]:
        """Rank *papers* by relevance to *query* and return the top *top_k*.

        Falls back to recency sort when *query* is empty.
        Each returned paper dict is a **copy** of the input with an added
        ``score`` float in [0, 1].
        """
        if not papers:
            return []

        top_k = max(1, min(top_k, len(papers)))

        if not query.strip():
            logger.debug("Empty query — falling back to recency sort")
            return _sort_by_recency(papers, top_k)

        if use_transformers:
            if not _TRANSFORMERS_AVAILABLE:
                logger.warning(
                    "sentence-transformers not installed; falling back to TF-IDF"
                )
            else:
                return self._transformer_rank(query, papers, top_k)

        return self._tfidf_rank(query, papers, top_k)

    def preload_transformer(self) -> None:
        """Eagerly load the sentence-transformer model (e.g., at service startup)."""
        if _TRANSFORMERS_AVAILABLE and self._st_model is None:
            logger.info("Loading sentence-transformer model %s", self._TRANSFORMER_MODEL_NAME)
            self._st_model = SentenceTransformer(self._TRANSFORMER_MODEL_NAME)
            logger.info("Model loaded")

    # ── TF-IDF path ───────────────────────────────────────────────────────────

    def _tfidf_rank(
        self,
        query: str,
        papers: list[dict[str, Any]],
        top_k: int,
    ) -> list[dict[str, Any]]:
        if not _SKLEARN_AVAILABLE:
            raise RuntimeError(
                "scikit-learn is required for TF-IDF ranking. "
                "Install it with: pip install scikit-learn"
            )

        # Repeat the title to give it ~2× weight over the abstract.
        corpus = [
            f"{p['title']} {p['title']} {p.get('abstract', '')}"
            for p in papers
        ]

        vectorizer = TfidfVectorizer(
            stop_words="english",
            max_features=20_000,
            sublinear_tf=True,  # apply log(1+tf) to dampen high frequencies
        )

        try:
            tfidf_matrix = vectorizer.fit_transform([query, *corpus])
        except ValueError as exc:
            # Raised when all tokens are stop-words (e.g. single-word query "the")
            logger.warning("TF-IDF vectoriser error: %s — assigning zero scores", exc)
            return _with_scores(papers[:top_k], scores=[0.0] * min(top_k, len(papers)))

        query_vec = tfidf_matrix[0]
        doc_vecs = tfidf_matrix[1:]
        raw_scores: np.ndarray = _cosine_similarity(query_vec, doc_vecs).flatten()

        logger.debug(
            "TF-IDF scores  min=%.4f  max=%.4f  mean=%.4f",
            float(raw_scores.min()),
            float(raw_scores.max()),
            float(raw_scores.mean()),
        )

        top_indices = raw_scores.argsort()[::-1][:top_k]
        return _with_scores(
            [papers[i] for i in top_indices],
            scores=[float(raw_scores[i]) for i in top_indices],
        )

    # ── Sentence-transformer path ─────────────────────────────────────────────

    def _transformer_rank(
        self,
        query: str,
        papers: list[dict[str, Any]],
        top_k: int,
    ) -> list[dict[str, Any]]:
        if self._st_model is None:
            logger.info("Lazy-loading sentence-transformer model")
            self._st_model = SentenceTransformer(self._TRANSFORMER_MODEL_NAME)

        corpus = [f"{p['title']} {p.get('abstract', '')}" for p in papers]

        query_emb = self._st_model.encode(query, convert_to_tensor=True)
        doc_embs = self._st_model.encode(corpus, convert_to_tensor=True)

        cos_scores: np.ndarray = (
            st_util.cos_sim(query_emb, doc_embs)[0].cpu().numpy()  # type: ignore[attr-defined]
        )

        logger.debug(
            "Transformer scores  min=%.4f  max=%.4f  mean=%.4f",
            float(cos_scores.min()),
            float(cos_scores.max()),
            float(cos_scores.mean()),
        )

        top_indices = cos_scores.argsort()[::-1][:top_k]
        return _with_scores(
            [papers[int(i)] for i in top_indices],
            scores=[float(cos_scores[int(i)]) for i in top_indices],
        )


# ─── Module-level helpers ─────────────────────────────────────────────────────


def _with_scores(
    papers: list[dict[str, Any]],
    scores: list[float],
) -> list[dict[str, Any]]:
    """Return shallow copies of *papers* with a ``score`` key added."""
    return [{**p, "score": s} for p, s in zip(papers, scores)]


def _sort_by_recency(
    papers: list[dict[str, Any]],
    top_k: int,
) -> list[dict[str, Any]]:
    """Sort papers by ``published_at`` descending; assign a score of 0.0."""
    sorted_papers = sorted(
        papers,
        key=lambda p: p.get("published_at") or "",
        reverse=True,
    )
    return _with_scores(sorted_papers[:top_k], scores=[0.0] * min(top_k, len(sorted_papers)))


# ─── Convenience module-level function ───────────────────────────────────────

# Single shared engine instance so the transformer model (if used) is cached.
_default_engine = RankingEngine()


def rank_papers(
    query: str,
    papers: list[dict[str, Any]],
    top_k: int = 5,
    *,
    use_transformers: bool = False,
) -> list[dict[str, Any]]:
    """Module-level convenience wrapper around :class:`RankingEngine`."""
    return _default_engine.rank(
        query=query,
        papers=papers,
        top_k=top_k,
        use_transformers=use_transformers,
    )
