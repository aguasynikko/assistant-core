from app.retrieval.fusion import is_confident, reciprocal_rank_fusion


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


def test_not_confident_below_threshold_or_with_no_results():
    assert not is_confident([0.1, 0.29], min_score=0.3)
    assert not is_confident([], min_score=0.3)
