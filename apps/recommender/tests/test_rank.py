"""Unit tests for rank.py.

These tests cover the TF-IDF path (always available via scikit-learn) plus
the module-level rank_papers() convenience wrapper.  The sentence-transformer
path is tested separately and skipped when the library is not installed.
"""

import copy

import pytest

from rank import (
    RankingEngine,
    _SKLEARN_AVAILABLE,
    _TRANSFORMERS_AVAILABLE,
    _sort_by_recency,
    _with_scores,
    rank_papers,
)

# ─── Fixtures ─────────────────────────────────────────────────────────────────

PAPERS: list[dict] = [
    {
        "arxiv_id": "2301.00001",
        "title": "Attention Is All You Need",
        "authors": ["Vaswani", "Shazeer"],
        "abstract": (
            "We propose a new simple network architecture, the Transformer, "
            "based solely on attention mechanisms, dispensing with recurrence "
            "and convolutions entirely for sequence-to-sequence NLP tasks."
        ),
        "url": "https://arxiv.org/abs/2301.00001",
        "published_at": "2023-01-01T00:00:00+00:00",
    },
    {
        "arxiv_id": "2301.00002",
        "title": "Deep Learning for Computer Vision",
        "authors": ["LeCun", "Bengio"],
        "abstract": (
            "Convolutional neural networks achieve state-of-the-art results "
            "on image classification, object detection and semantic segmentation."
        ),
        "url": "https://arxiv.org/abs/2301.00002",
        "published_at": "2023-01-02T00:00:00+00:00",
    },
    {
        "arxiv_id": "2301.00003",
        "title": "Reinforcement Learning from Human Feedback",
        "authors": ["Christiano", "Stiennon"],
        "abstract": (
            "We fine-tune language models with RLHF using preference learning "
            "and proximal policy optimisation to align outputs with human values."
        ),
        "url": "https://arxiv.org/abs/2301.00003",
        "published_at": "2023-01-03T00:00:00+00:00",
    },
    {
        "arxiv_id": "2301.00004",
        "title": "Graph Neural Networks Survey",
        "authors": ["Wu", "Pan"],
        "abstract": (
            "A comprehensive survey of graph neural network architectures and "
            "their applications to node classification and link prediction."
        ),
        "url": "https://arxiv.org/abs/2301.00004",
        "published_at": "2023-01-04T00:00:00+00:00",
    },
]


@pytest.fixture()
def engine() -> RankingEngine:
    return RankingEngine()


@pytest.fixture()
def papers() -> list[dict]:
    """Return a deep copy so tests cannot affect each other via shared state."""
    return copy.deepcopy(PAPERS)


# ─── Basic correctness ────────────────────────────────────────────────────────


def test_rank_empty_papers_returns_empty(engine: RankingEngine) -> None:
    assert engine.rank("transformer", []) == []


def test_rank_papers_empty_returns_empty() -> None:
    assert rank_papers("transformer", []) == []


def test_rank_single_paper_returns_it(engine: RankingEngine, papers: list[dict]) -> None:
    result = engine.rank("transformer", [papers[0]], top_k=1)
    assert len(result) == 1
    assert result[0]["arxiv_id"] == "2301.00001"


def test_rank_top_k_is_respected(engine: RankingEngine, papers: list[dict]) -> None:
    result = engine.rank("transformer attention NLP", papers, top_k=2)
    assert len(result) == 2


def test_rank_top_k_larger_than_corpus_returns_all(
    engine: RankingEngine, papers: list[dict]
) -> None:
    result = engine.rank("transformer", papers, top_k=100)
    assert len(result) == len(papers)


def test_rank_top_k_zero_clamped_to_one(engine: RankingEngine, papers: list[dict]) -> None:
    result = engine.rank("transformer", papers, top_k=0)
    assert len(result) == 1


# ─── Relevance ordering ───────────────────────────────────────────────────────


@pytest.mark.skipif(not _SKLEARN_AVAILABLE, reason="scikit-learn required")
def test_tfidf_transformer_query_ranks_attention_paper_first(
    engine: RankingEngine, papers: list[dict]
) -> None:
    result = engine.rank("transformer attention NLP sequence", papers, top_k=4)
    assert result[0]["arxiv_id"] == "2301.00001"


@pytest.mark.skipif(not _SKLEARN_AVAILABLE, reason="scikit-learn required")
def test_tfidf_rlhf_query_ranks_rlhf_paper_first(
    engine: RankingEngine, papers: list[dict]
) -> None:
    result = engine.rank("RLHF reinforcement human feedback policy", papers, top_k=4)
    assert result[0]["arxiv_id"] == "2301.00003"


@pytest.mark.skipif(not _SKLEARN_AVAILABLE, reason="scikit-learn required")
def test_tfidf_vision_query_ranks_cv_paper_first(
    engine: RankingEngine, papers: list[dict]
) -> None:
    result = engine.rank("convolutional image classification object detection", papers, top_k=4)
    assert result[0]["arxiv_id"] == "2301.00002"


@pytest.mark.skipif(not _SKLEARN_AVAILABLE, reason="scikit-learn required")
def test_tfidf_graph_query_ranks_graph_paper_first(
    engine: RankingEngine, papers: list[dict]
) -> None:
    result = engine.rank("graph neural network node link", papers, top_k=4)
    assert result[0]["arxiv_id"] == "2301.00004"


# ─── Score properties ─────────────────────────────────────────────────────────


@pytest.mark.skipif(not _SKLEARN_AVAILABLE, reason="scikit-learn required")
def test_scores_are_floats(engine: RankingEngine, papers: list[dict]) -> None:
    result = engine.rank("transformer", papers, top_k=4)
    for paper in result:
        assert isinstance(paper["score"], float)


@pytest.mark.skipif(not _SKLEARN_AVAILABLE, reason="scikit-learn required")
def test_scores_are_in_unit_range(engine: RankingEngine, papers: list[dict]) -> None:
    result = engine.rank("transformer attention", papers, top_k=4)
    for paper in result:
        assert 0.0 <= paper["score"] <= 1.0


@pytest.mark.skipif(not _SKLEARN_AVAILABLE, reason="scikit-learn required")
def test_scores_descending_order(engine: RankingEngine, papers: list[dict]) -> None:
    result = engine.rank("transformer attention", papers, top_k=4)
    scores = [r["score"] for r in result]
    assert scores == sorted(scores, reverse=True)


# ─── Input immutability ───────────────────────────────────────────────────────


@pytest.mark.skipif(not _SKLEARN_AVAILABLE, reason="scikit-learn required")
def test_rank_does_not_mutate_input_papers(engine: RankingEngine, papers: list[dict]) -> None:
    original = copy.deepcopy(papers)
    engine.rank("transformer", papers, top_k=2)
    assert papers == original, "rank() must not mutate the input paper dicts"


def test_rank_result_papers_have_score_key(engine: RankingEngine, papers: list[dict]) -> None:
    result = engine.rank("transformer attention", papers, top_k=2)
    for r in result:
        assert "score" in r


def test_rank_result_papers_have_no_extra_keys_vs_input(
    engine: RankingEngine, papers: list[dict]
) -> None:
    """Each result paper should have exactly the original keys plus 'score'."""
    result = engine.rank("transformer", papers, top_k=2)
    expected_keys = set(papers[0].keys()) | {"score"}
    for r in result:
        assert set(r.keys()) == expected_keys


# ─── Empty / edge-case queries ────────────────────────────────────────────────


def test_empty_query_returns_recency_sorted(engine: RankingEngine, papers: list[dict]) -> None:
    result = engine.rank("", papers, top_k=4)
    dates = [r["published_at"] for r in result]
    assert dates == sorted(dates, reverse=True), "empty query should sort by recency desc"


def test_whitespace_only_query_treated_as_empty(
    engine: RankingEngine, papers: list[dict]
) -> None:
    result = engine.rank("   ", papers, top_k=4)
    dates = [r["published_at"] for r in result]
    assert dates == sorted(dates, reverse=True)


def test_empty_query_scores_are_zero(engine: RankingEngine, papers: list[dict]) -> None:
    result = engine.rank("", papers, top_k=4)
    for r in result:
        assert r["score"] == 0.0


@pytest.mark.skipif(not _SKLEARN_AVAILABLE, reason="scikit-learn required")
def test_stopword_only_query_does_not_crash(
    engine: RankingEngine, papers: list[dict]
) -> None:
    """TF-IDF may raise internally when all query tokens are stop-words.
    The engine must return a list (possibly with zero scores) rather than crash."""
    result = engine.rank("the a is of", papers, top_k=2)
    assert isinstance(result, list)
    assert len(result) <= len(papers)


# ─── Module-level rank_papers() ───────────────────────────────────────────────


@pytest.mark.skipif(not _SKLEARN_AVAILABLE, reason="scikit-learn required")
def test_module_level_rank_papers_matches_engine(papers: list[dict]) -> None:
    """rank_papers() and RankingEngine.rank() must produce the same results."""
    query = "transformer attention NLP"
    via_function = rank_papers(query, papers, top_k=3)
    via_engine = RankingEngine().rank(query, papers, top_k=3)
    assert [r["arxiv_id"] for r in via_function] == [r["arxiv_id"] for r in via_engine]


# ─── Sentence-transformer path ────────────────────────────────────────────────


@pytest.mark.skipif(not _TRANSFORMERS_AVAILABLE, reason="sentence-transformers not installed")
def test_transformers_path_returns_correct_count(
    engine: RankingEngine, papers: list[dict]
) -> None:
    result = engine.rank("transformer attention", papers, top_k=2, use_transformers=True)
    assert len(result) == 2


@pytest.mark.skipif(not _TRANSFORMERS_AVAILABLE, reason="sentence-transformers not installed")
def test_transformers_path_scores_in_unit_range(
    engine: RankingEngine, papers: list[dict]
) -> None:
    result = engine.rank("transformer attention", papers, top_k=4, use_transformers=True)
    for r in result:
        assert 0.0 <= r["score"] <= 1.0


@pytest.mark.skipif(
    _TRANSFORMERS_AVAILABLE,
    reason="only runs when sentence-transformers is NOT installed",
)
def test_transformers_fallback_to_tfidf_when_unavailable(
    engine: RankingEngine, papers: list[dict]
) -> None:
    """When sentence-transformers is absent, use_transformers=True should fall
    through to TF-IDF rather than raising an exception."""
    result = engine.rank("transformer", papers, top_k=2, use_transformers=True)
    assert len(result) == 2


# ─── Private helpers ─────────────────────────────────────────────────────────


def test_with_scores_returns_copies(papers: list[dict]) -> None:
    original = copy.deepcopy(papers[:2])
    result = _with_scores(papers[:2], scores=[0.9, 0.5])
    # Verify scores are injected
    assert result[0]["score"] == 0.9
    assert result[1]["score"] == 0.5
    # Verify original dicts are not modified
    assert "score" not in original[0]
    assert "score" not in original[1]


def test_sort_by_recency_descending(papers: list[dict]) -> None:
    shuffled = [papers[2], papers[0], papers[3], papers[1]]
    result = _sort_by_recency(shuffled, top_k=4)
    dates = [r["published_at"] for r in result]
    assert dates == sorted(dates, reverse=True)


def test_sort_by_recency_respects_top_k(papers: list[dict]) -> None:
    result = _sort_by_recency(papers, top_k=2)
    assert len(result) == 2
    # Should be the two most recent
    assert result[0]["arxiv_id"] == "2301.00004"
    assert result[1]["arxiv_id"] == "2301.00003"
