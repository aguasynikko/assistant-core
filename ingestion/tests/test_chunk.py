from ingest.chunk import chunk_markdown, estimate_tokens
from ingest.parse import clean_markdown

TITLE = "Regular Savings Account"


def section(heading: str, words: int, level: int = 2) -> str:
    return f"{'#' * level} {heading}\n\n" + " ".join(["word"] * words) + "\n"


def test_estimate_tokens_is_roughly_chars_over_four():
    assert estimate_tokens("a" * 400) == 100
    assert estimate_tokens("") == 0


def test_every_chunk_starts_with_document_title():
    md = f"# {TITLE}\n\n" + section("Overview", 50) + section("Interest", 50)
    chunks = chunk_markdown(md, title=TITLE, min_tokens=10, max_tokens=800)
    assert chunks
    assert all(c.content.startswith(f"# {TITLE}\n") for c in chunks)


def test_sections_above_min_are_kept_separate_with_their_heading_as_section():
    md = f"# {TITLE}\n\n" + section("Overview", 300) + section("Interest", 300)
    chunks = chunk_markdown(md, title=TITLE, min_tokens=100, max_tokens=800)
    assert [c.section for c in chunks] == ["Overview", "Interest"]
    assert "## Interest" in chunks[1].content


def test_small_neighbouring_sections_are_merged_and_both_titles_kept():
    md = f"# {TITLE}\n\n" + section("Fees", 20) + section("Interest", 20) + section("How to open", 400)
    chunks = chunk_markdown(md, title=TITLE, min_tokens=300, max_tokens=800)
    assert chunks[0].section.startswith("Fees; Interest")
    assert "## Fees" in chunks[0].content and "## Interest" in chunks[0].content


def test_merging_never_exceeds_max_tokens():
    md = f"# {TITLE}\n\n" + "".join(section(f"S{i}", 120) for i in range(10))
    chunks = chunk_markdown(md, title=TITLE, min_tokens=300, max_tokens=800)
    assert len(chunks) > 1
    assert all(estimate_tokens(c.content) <= 800 for c in chunks)


def test_oversized_section_is_split_by_paragraph_and_keeps_section_name():
    paragraphs = "\n\n".join(" ".join(["word"] * 150) for _ in range(12))
    md = f"# {TITLE}\n\n## Requirements\n\n{paragraphs}\n"
    chunks = chunk_markdown(md, title=TITLE, min_tokens=300, max_tokens=800)
    assert len(chunks) > 1
    assert all(c.section == "Requirements" for c in chunks)
    assert all(estimate_tokens(c.content) <= 800 for c in chunks)


def test_subsections_are_labelled_with_parent_heading():
    md = f"# {TITLE}\n\n## Valid IDs\n\nintro\n\n" + section("Primary IDs", 300, level=3)
    chunks = chunk_markdown(md, title=TITLE, min_tokens=1, max_tokens=800)
    assert "Valid IDs > Primary IDs" in [c.section for c in chunks]


def test_text_before_first_section_is_labelled_with_title():
    md = f"# {TITLE}\n\nEffective date: July 1, 2026\n\n" + " ".join(["word"] * 300) + "\n\n" + section("Interest", 300)
    chunks = chunk_markdown(md, title=TITLE, min_tokens=100, max_tokens=800)
    assert chunks[0].section == TITLE
    assert "Effective date: July 1, 2026" in chunks[0].content


def test_merged_label_is_compact():
    md = (f"# {TITLE}\n\nEffective date: July 1, 2026\n\n## Valid IDs\n\nx\n\n### Primary IDs\n\nx\n\n"
          "## Fees\n\nx\n\n## Interest\n\nx\n\n## How to open\n\nx\n")
    [chunk] = chunk_markdown(md, title=TITLE, min_tokens=300, max_tokens=800)
    # title label dropped, sub-heading folded into its parent, max 3 names
    assert chunk.section == "Valid IDs; Fees; Interest …"


def test_chunk_indexes_are_sequential():
    md = f"# {TITLE}\n\n" + "".join(section(f"S{i}", 300) for i in range(4))
    chunks = chunk_markdown(md, title=TITLE, min_tokens=100, max_tokens=800)
    assert [c.index for c in chunks] == list(range(len(chunks)))


def test_docling_style_flat_headings_work():
    # Docling exports PDF section headers as '##' including the title itself
    md = f"## {TITLE}\n\n" + section("Eligibility", 300) + section("Fees", 300)
    chunks = chunk_markdown(md, title=TITLE, min_tokens=100, max_tokens=800)
    assert [c.section for c in chunks] == ["Eligibility", "Fees"]


def test_clean_drops_page_header_headings_matching_the_bank_name():
    md = "## Demo Bank\n\n## Housing Loan\n\ntext about Demo Bank loans\n"
    out = clean_markdown(md, drop_headings={"Demo Bank"})
    assert "## Demo Bank" not in out
    assert "## Housing Loan" in out and "text about Demo Bank loans" in out


def test_clean_removes_tenant_disclaimer_and_image_markers():
    disclaimer = "Sample content — not an official policy. Demo Bank is a fictional bank."
    md = f"# T\n\n> {disclaimer}\n\n<!-- image -->\n\nBody text\n\n\n\n\nMore"
    out = clean_markdown(md, disclaimer=disclaimer)
    assert disclaimer not in out
    assert "<!-- image -->" not in out
    assert "\n\n\n" not in out
    assert "Body text" in out and "More" in out
