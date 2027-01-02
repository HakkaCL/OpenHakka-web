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
        self.assertEqual(chars["丫"]["senses"], ["分叉如「ㄚ」形。", "手指縫，用於四縣腔。"])
        self.assertNotIn("①", str(chars["丫"]["zh"]))
        self.assertNotIn("②", str(chars["丫"]["zh"]))
        self.assertIn("唔使", words)
        self.assertEqual(words["唔使"]["zh"], "𠊎無愛。")
        self.assertEqual(words["唔使"]["ex"], ["𠊎摎佢共下去。"])
        # Residual PUA headword and gloss must be excluded; residual PUA example excluded while clean gloss kept.
        self.assertNotIn("壞詞", words)
        self.assertNotIn("壞釋義", words)
        self.assertIn("壞例句", words)
        self.assertEqual(words["壞例句"]["zh"], "乾淨釋義。")
        self.assertEqual(words["壞例句"]["ex"], [])
        self.assertEqual(words["河背"]["senses"], ["對岸。", "小地名。"])
        self.assertEqual(words["河背"]["ex"], ["佇河背釣魚。"])

    def test_splits_circled_numerals_and_recovers_truncated_senses(self):
        sample_html = (
            "<p>han4 ki2 限期＝\ue897限定日期。\ue738時間恁及，無限期做完成。"
            "\ue898限定的日期。\ue738做亟兜仔，限期就會到哩。</p>"
        )
        words, _ = parse_tiengong_html(sample_html, "四縣")
        self.assertIn("限期", words)
        self.assertEqual(words["限期"]["senses"], ["限定日期。", "限定的日期。"])
        self.assertEqual(
            words["限期"]["ex"],
            ["時間恁及，無限期做完成。", "做亟兜仔，限期就會到哩。"],
        )
        for s in words["限期"]["senses"]:  # type: ignore[union-attr]
            self.assertNotRegex(str(s), r"[①②③④⑤⑥⑦⑧⑨⑩]")

    def test_keeps_preamble_and_deduplicates_romanized_variants(self):
        html_s = (
            "<p>hag4 ngi1 客語＝又作「客話、客喂」。\ue897「客人」所說的語言。\ue898客家話。</p>"
            "<p>song1 cung1 傷重＝源自福佬語，又作「傷當(sóng dong)，意為\ue897嚴重。</p>"
        )
        html_h = (
            "<p>shong1 chung1 傷重＝源自福佬語，又作「傷當(shòng dong)，意為\ue897嚴重。</p>"
        )
        w_s, _ = parse_tiengong_html(html_s, "四縣")
        w_h, _ = parse_tiengong_html(html_h, "海陸")
        self.assertEqual(
            w_s["客語"]["senses"],
            ["又作「客話、客喂」。「客人」所說的語言。", "客家話。"],
        )
        self.assertEqual(
            w_s["傷重"]["senses"],
            ["源自福佬語，又作「傷當(sóng dong)，意為嚴重。"],
        )
        from build_dict_data import _merge_tiengong_senses

        _merge_tiengong_senses(w_s["傷重"], w_h["傷重"], 160)
        self.assertEqual(len(w_s["傷重"]["senses"]), 1)  # type: ignore[arg-type]


if __name__ == "__main__":
    unittest.main()
