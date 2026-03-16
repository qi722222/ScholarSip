"""Unit tests for fetch_papers.py — uses respx to mock HTTP calls."""

from __future__ import annotations

import textwrap
from datetime import datetime, timedelta, timezone

import pytest
import respx
from httpx import Response

from fetch_papers import _build_query, _parse_atom, _parse_entry, fetch_arxiv_papers

# ─── Helpers ──────────────────────────────────────────────────────────────────

_RECENT_DATE = (datetime.now(tz=timezone.utc) - timedelta(days=2)).strftime(
    "%Y-%m-%dT%H:%M:%SZ"
)
_OLD_DATE = (datetime.now(tz=timezone.utc) - timedelta(days=30)).strftime(
    "%Y-%m-%dT%H:%M:%SZ"
)


def _atom_feed(entries: list[str]) -> str:
    entries_xml = "\n".join(entries)
    return textwrap.dedent(f"""\
        <?xml version="1.0" encoding="UTF-8"?>
        <feed xmlns="http://www.w3.org/2005/Atom">
          <title>ArXiv Query</title>
          {entries_xml}
        </feed>
    """)


def _entry(
    arxiv_id: str = "2301.00001",
    title: str = "Test Paper",
    abstract: str = "Test abstract",
    authors: list[str] | None = None,
    published: str | None = None,
) -> str:
    if authors is None:
        authors = ["Author One"]
    if published is None:
        published = _RECENT_DATE
    author_tags = "".join(
        f"<author><name>{a}</name></author>" for a in authors
    )
    return textwrap.dedent(f"""\
        <entry>
          <id>http://arxiv.org/abs/{arxiv_id}</id>
          <title>{title}</title>
          <summary>{abstract}</summary>
          {author_tags}
          <published>{published}</published>
        </entry>
    """)


# ─── _build_query ─────────────────────────────────────────────────────────────


def test_build_query_no_keywords() -> None:
    q = _build_query("cs.LG", [])
    assert q == "cat:cs.LG"


def test_build_query_single_keyword() -> None:
    q = _build_query("cs.CL", ["transformer"])
    assert "cat:cs.CL" in q
    assert "all:transformer" in q


def test_build_query_multiple_keywords_uses_or() -> None:
    q = _build_query("cs.AI", ["transformer", "RLHF"])
    assert " OR " in q
    assert "all:transformer" in q
    assert "all:RLHF" in q


def test_build_query_multi_word_keyword_is_quoted() -> None:
    q = _build_query("cs.LG", ["large language model"])
    assert 'all:"large language model"' in q


def test_build_query_strips_blank_keywords() -> None:
    q = _build_query("cs.LG", ["  ", "transformer", ""])
    # Only "transformer" should remain
    assert "all:transformer" in q
    assert q.count("all:") == 1


# ─── _parse_atom ──────────────────────────────────────────────────────────────


def test_parse_atom_returns_recent_entries() -> None:
    xml = _atom_feed([_entry("2301.00001", published=_RECENT_DATE)])
    papers = _parse_atom(xml, days_back=7)
    assert len(papers) == 1
    assert papers[0]["arxiv_id"] == "2301.00001"


def test_parse_atom_filters_old_entries() -> None:
    xml = _atom_feed([_entry("2301.00001", published=_OLD_DATE)])
    papers = _parse_atom(xml, days_back=7)
    assert papers == []


def test_parse_atom_mixed_ages() -> None:
    xml = _atom_feed([
        _entry("2301.00001", published=_RECENT_DATE),
        _entry("2301.00002", published=_OLD_DATE),
    ])
    papers = _parse_atom(xml, days_back=7)
    assert len(papers) == 1
    assert papers[0]["arxiv_id"] == "2301.00001"


def test_parse_atom_invalid_xml_returns_empty() -> None:
    papers = _parse_atom("not xml at all", days_back=7)
    assert papers == []


def test_parse_atom_strips_version_suffix() -> None:
    xml = _atom_feed([_entry("2301.00001v3", published=_RECENT_DATE)])
    papers = _parse_atom(xml, days_back=7)
    assert papers[0]["arxiv_id"] == "2301.00001"


def test_parse_atom_multiple_authors() -> None:
    xml = _atom_feed([
        _entry("2301.00001", authors=["Alice", "Bob", "Carol"], published=_RECENT_DATE)
    ])
    papers = _parse_atom(xml, days_back=7)
    assert papers[0]["authors"] == ["Alice", "Bob", "Carol"]


def test_parse_atom_normalises_whitespace_in_title() -> None:
    xml = _atom_feed([
        _entry("2301.00001", title="A  Title\n  With\tSpaces", published=_RECENT_DATE)
    ])
    papers = _parse_atom(xml, days_back=7)
    assert papers[0]["title"] == "A Title With Spaces"


def test_parse_atom_url_format() -> None:
    xml = _atom_feed([_entry("2301.99999", published=_RECENT_DATE)])
    papers = _parse_atom(xml, days_back=7)
    assert papers[0]["url"] == "https://arxiv.org/abs/2301.99999"


# ─── _parse_entry ─────────────────────────────────────────────────────────────

import xml.etree.ElementTree as ET
from datetime import datetime, timezone


def _make_entry_el(entry_xml: str) -> ET.Element:
    feed = f'<feed xmlns="http://www.w3.org/2005/Atom">{entry_xml}</feed>'
    root = ET.fromstring(feed)
    return root.find("{http://www.w3.org/2005/Atom}entry")  # type: ignore[return-value]


def test_parse_entry_missing_date_returns_none() -> None:
    el = _make_entry_el(
        "<entry><id>http://arxiv.org/abs/2301.00001</id>"
        "<title>T</title><summary>A</summary></entry>"
    )
    cutoff = datetime(2020, 1, 1, tzinfo=timezone.utc)
    assert _parse_entry(el, cutoff=cutoff) is None


def test_parse_entry_old_date_returns_none() -> None:
    el = _make_entry_el(_entry("2301.00001", published=_OLD_DATE))
    cutoff = datetime.now(tz=timezone.utc) - timedelta(days=7)
    assert _parse_entry(el, cutoff=cutoff) is None


def test_parse_entry_valid_returns_dict() -> None:
    el = _make_entry_el(_entry("2301.00001", published=_RECENT_DATE))
    cutoff = datetime.now(tz=timezone.utc) - timedelta(days=7)
    result = _parse_entry(el, cutoff=cutoff)
    assert result is not None
    assert result["arxiv_id"] == "2301.00001"
    assert "title" in result
    assert "abstract" in result
    assert isinstance(result["authors"], list)


# ─── fetch_arxiv_papers (integration — mocked HTTP) ──────────────────────────


@pytest.mark.asyncio
@respx.mock
async def test_fetch_arxiv_papers_returns_parsed_papers() -> None:
    feed = _atom_feed([_entry("2401.00001", title="Mocked Paper", published=_RECENT_DATE)])
    respx.get("https://export.arxiv.org/api/query").mock(
        return_value=Response(200, text=feed)
    )

    papers = await fetch_arxiv_papers("cs.LG", ["transformer"], days_back=7)
    assert len(papers) == 1
    assert papers[0]["arxiv_id"] == "2401.00001"
    assert papers[0]["title"] == "Mocked Paper"


@pytest.mark.asyncio
@respx.mock
async def test_fetch_arxiv_papers_empty_feed() -> None:
    feed = _atom_feed([])
    respx.get("https://export.arxiv.org/api/query").mock(
        return_value=Response(200, text=feed)
    )
    papers = await fetch_arxiv_papers("cs.LG", [], days_back=7)
    assert papers == []


@pytest.mark.asyncio
@respx.mock
async def test_fetch_arxiv_papers_http_500_raises() -> None:
    respx.get("https://export.arxiv.org/api/query").mock(
        return_value=Response(500, text="Internal Server Error")
    )
    with pytest.raises(RuntimeError, match="unreachable"):
        await fetch_arxiv_papers("cs.LG", ["x"], days_back=7)


@pytest.mark.asyncio
@respx.mock
async def test_fetch_arxiv_papers_filters_old_papers() -> None:
    feed = _atom_feed([
        _entry("2301.00001", published=_RECENT_DATE),
        _entry("2301.00002", published=_OLD_DATE),
    ])
    respx.get("https://export.arxiv.org/api/query").mock(
        return_value=Response(200, text=feed)
    )
    papers = await fetch_arxiv_papers("cs.LG", [], days_back=7)
    assert len(papers) == 1
    assert papers[0]["arxiv_id"] == "2301.00001"
