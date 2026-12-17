"""The Python embedder must use the shared ranking in contracts/codon_ranking.json."""
from genestamp_ml.bio import load_codon_usage
from genestamp_ml.embed import get_synonymous_map, load_codon_ranking


def test_synonymous_map_matches_shared_ranking():
    usage = load_codon_usage()
    syn_map = get_synonymous_map(usage)
    ranking = load_codon_ranking()
    assert len(syn_map) == 18 and "G" in syn_map
    assert syn_map == {aa: ranking[aa] for aa in usage["eligible_amino_acids"]}


def test_shared_ranking_is_rscu_descending():
    table = load_codon_usage()["codon_table"]
    for aa, codons in get_synonymous_map(load_codon_usage()).items():
        rscu = [table[c]["rscu"] for c in codons]
        assert rscu == sorted(rscu, reverse=True), aa
