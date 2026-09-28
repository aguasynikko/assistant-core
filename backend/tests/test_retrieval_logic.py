from app.retrieval.fusion import is_confident, reciprocal_rank_fusion, similarity_scores
from app.retrieval.search import keyword_query


def test_keyword_query_drops_english_and_filipino_filler_words():
    assert keyword_query("What are the requirements for a housing loan?") == "housing | loan | requirements"
    assert keyword_query("Ano ang mga requirements para sa housing loan?") == "housing | loan | requirements"


def test_keyword_query_keeps_numbers_and_returns_none_when_nothing_is_left():
    assert keyword_query("Is the fee 2,000?") == "000 | fee"   # '2' is too short; '000' kept
    assert keyword_query("What is the?") is None


def test_rrf_rewards_items_ranked_high_in_both_lists():
    fused = reciprocal_rank_fusion([["a", "b", "c"], ["b", "a", "d"]], k=60)
    ids = [i for i, _ in fused]
    assert set(ids[:2]) == {"a", "b"}
    assert ids.index("c") > 1 and ids.index("d") > 1


def test_rrf_scores_follow_formula():
    fused = dict(reciprocal_rank_fusion([["a", "b"], ["b"]], k=60))
    assert fused["a"] == 1 / 61
    assert fused["b"] == 1 / 62 + 1 / 61


def test_rrf_keeps_items_found_by_only_one_retriever():
    fused = reciprocal_rank_fusion([["a"], ["z"]], k=60)
    assert {i for i, _ in fused} == {"a", "z"}


def test_rrf_is_sorted_descending_and_stable_on_ties():
    fused = reciprocal_rank_fusion([["a", "b"], ["c", "d"]], k=60)
    scores = [s for _, s in fused]
    assert scores == sorted(scores, reverse=True)
    assert [i for i, _ in fused][:2] == ["a", "c"]  # ties keep first-seen order


def test_rrf_handles_empty_lists():
    assert reciprocal_rank_fusion([[], []]) == []


def test_confident_when_best_score_meets_threshold():
    assert is_confident([0.1, 0.35, 0.2], min_score=0.3)
    assert is_confident([0.3], min_score=0.3)


def test_similarity_scores_use_vector_similarity_and_zero_for_text_only_hits():
    vector_hits = {"a": 0.71, "b": 0.52}
    assert similarity_scores(["b", "c", "a"], vector_hits) == [0.52, 0.0, 0.71]


def test_not_confident_below_threshold_or_with_no_results():
    assert not is_confident([0.1, 0.29], min_score=0.3)
    assert not is_confident([], min_score=0.3)
