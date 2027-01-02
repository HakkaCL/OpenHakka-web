import tempfile
import unittest
from pathlib import Path

from build_dict_data import load_curated_glossary, parse_tiengong_html, split_glossary_by_grade


class MultiSenseGlossaryTests(unittest.TestCase):
    def test_multiple_rows_for_same_headword_are_preserved_in_order(self):
        tsv = (
            "headword\tmandarin\tenglish\tpos\tregister\thak_gloss\ten_gloss\texample_hak\texample_zh\texample_en\tconcept_id\tgrade\tnote\n"
            "唔使\t不用|不必\tneed not\t助動\t口語\t無愛、無必要。\tNeed not.\t你唔使去。\t你不用去。\tYou don't need to go.\tNOT_NEED\tA\t\n"
            "唔使\t不用謝\tyou're welcome\t應答\t口語\t客氣回應。\tYou're welcome.\t唔使客氣。\t不用客氣。\tYou're welcome.\tNOT_NEED\tA\t\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "g.tsv"
            p.write_text(tsv, encoding="utf-8")
            entries, synsets = load_curated_glossary(p)
        self.assertEqual(len(entries["唔使"]), 2)
        self.assertEqual(entries["唔使"][0]["pos"], "助動")
        self.assertEqual(entries["唔使"][1]["pos"], "應答")
        self.assertEqual(synsets["NOT_NEED"], ["唔使"])

    def test_unified_glossary_splits_cleanly_by_grade(self):
        tsv = (
            "headword\tmandarin\tenglish\tpos\tregister\thak_gloss\ten_gloss\texample_hak\texample_zh\texample_en\tconcept_id\tgrade\tnote\n"
            "唔使\t不用\tneed not\t助動\t口語\t無需要。\tNo need.\t你唔使去。\t你不用去。\tNo need to go.\tNOT_NEED\tA\t\n"
            "唔使\t不用謝\tyou're welcome\t應答\t口語\t客氣回應。\tPolite reply.\t唔使客氣。\t不用客氣。\tDon't mention it.\t\tA\t\n"
            "心舅\t兒媳\tdaughter-in-law\t名\t口語\t兒子个妻子。\tSon's wife.\t心舅煮好飯咧。\t兒媳做好飯了。\tShe cooked dinner.\t\tB\t\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "glossary.tsv"
            p.write_text(tsv, encoding="utf-8")
            entries, synsets = load_curated_glossary(p)
        ga, gb, syn_a = split_glossary_by_grade(entries, synsets)
        self.assertEqual(list(ga.keys()), ["唔使"])
        self.assertEqual(len(ga["唔使"]), 2)
        self.assertEqual(list(gb.keys()), ["心舅"])
        self.assertEqual(len(gb["心舅"]), 1)
        self.assertEqual(syn_a["NOT_NEED"], ["唔使"])


class TiengongParserTests(unittest.TestCase):
    def test_decodes_verified_pua_and_rejects_residual_pua(self):
        sample_html = (
            "<p>丫(於加切，音鴉。)</p>"
            "<p>\ue897分叉如「ㄚ」形。\ue738丫仔。</p>"
            "<p>\ue898手指縫，用於四縣腔。</p>"
            "<p>ngam1 sii1 唔使＝\ue4ea無愛。\ue738\ue4ea\ue4e3佢共下去。</p>"
            "<p>bad1 hw \ue6f1壞詞＝無效。\ue738測試。</p>"
            "<p>bad2 gl 壞釋義＝有\ue6f1造字。\ue738好例句在此。</p>"
            "<p>bad3 ex 壞例句＝乾淨釋義。\ue738有\ue6f1造字個例句。</p>"
            "<p>ho2 boi5 河背＝\ue897對岸。\ue738佇河背釣魚。\ue898小地名。再</p>"
        )
        words, chars = parse_tiengong_html(sample_html, "四縣")
        self.assertIn("丫", chars)
        self.assertIn("①分叉如「ㄚ」形。", str(chars["丫"]["zh"]))
        self.assertIn("②手指縫", str(chars["丫"]["zh"]))
        self.assertIn("唔使", words)
        self.assertEqual(words["唔使"]["zh"], "𠊎無愛。")
        self.assertEqual(words["唔使"]["ex"], ["𠊎摎佢共下去。"])
        # Residual PUA headword and gloss must be excluded; residual PUA example excluded while clean gloss kept.
        self.assertNotIn("壞詞", words)
        self.assertNotIn("壞釋義", words)
        self.assertIn("壞例句", words)
        self.assertEqual(words["壞例句"]["zh"], "乾淨釋義。")
        self.assertEqual(words["壞例句"]["ex"], [])
        self.assertEqual(words["河背"]["ex"], ["佇河背釣魚。"])


if __name__ == "__main__":
    unittest.main()
