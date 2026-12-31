import gzip
import tempfile
import unittest
from pathlib import Path

from build_dict_data import (
    is_orthographic_variant,
    load_cedict,
    to_simp_display,
    to_trad_display_chars,
    traditional_display_forms,
)


class DisplayConversionTests(unittest.TestCase):
    def test_simplified_display_uses_phrase_context(self):
        self.assertEqual(to_simp_display("一乾二淨"), "一干二净")
        self.assertEqual(to_simp_display("乾隆"), "乾隆")
        self.assertEqual(to_simp_display("乾薑"), "干姜")

    def test_simplified_display_canonicalizes_variant_inputs(self):
        self.assertEqual(to_simp_display("真"), "真")
        self.assertEqual(to_simp_display("眞"), "真")
        self.assertEqual(to_simp_display("敎"), "教")
        self.assertEqual(to_simp_display("麪"), "面")
        self.assertEqual(to_simp_display("峯"), "峰")
        self.assertEqual(to_simp_display("佛敎"), "佛教")

    def test_traditional_display_prefers_canonical_variant(self):
        canonical = {"僞": "偽", "爲": "為", "衆": "眾", "峯": "峰"}
        self.assertEqual(to_trad_display_chars("发", {}), ["發", "髮"])
        self.assertEqual(to_trad_display_chars("伪", canonical), ["偽"])
        self.assertEqual(to_trad_display_chars("为", canonical), ["為"])
        self.assertEqual(to_trad_display_chars("众", canonical), ["眾"])
        self.assertEqual(to_trad_display_chars("峰", canonical), [])

    def test_cedict_candidates_drive_one_to_many_display(self):
        # 钟 → 鍾 / 鐘; OpenCC's extra 鈡 is not a CC-CEDICT Traditional headword.
        self.assertEqual(
            traditional_display_forms("钟", {"鍾", "鐘"}, True, {}),
            ["鍾", "鐘"],
        )
        self.assertEqual(
            traditional_display_forms("发", {"發", "髮"}, True, {}),
            ["發", "髮"],
        )
        self.assertEqual(
            traditional_display_forms("干", {"乾", "幹"}, True, {}),
            ["幹", "乾"],
        )
        self.assertEqual(
            traditional_display_forms("只", {"隻", "祇", "衹"}, True, {}),
            ["隻", "祇", "衹"],
        )
        # A shared character must not sprout a sense-specific 繁 link.
        self.assertEqual(traditional_display_forms("旋", set(), True, {}), [])
        # Rare Simplified characters absent from CC-CEDICT fall back to OpenCC.
        self.assertEqual(
            traditional_display_forms("㛤", set(), False, {}),
            ["孋"],
        )
        self.assertEqual(
            traditional_display_forms("伪", {"僞"}, True, {"僞": "偽"}),
            ["偽"],
        )

    def test_variant_forms_are_not_simplified_targets(self):
        pure = {"眞", "峯", "麪", "从"}
        self.assertTrue(is_orthographic_variant("眞", pure))
        self.assertTrue(is_orthographic_variant("峯", pure))
        self.assertTrue(is_orthographic_variant("麪", pure))
        # 从 is also a standard Simplified character (從 → 从).
        self.assertFalse(is_orthographic_variant("从", pure))
        self.assertFalse(is_orthographic_variant("真", pure))


class CedictRelationTests(unittest.TestCase):
    def test_only_pure_variant_entries_enter_relation_graph(self):
        lines = [
            "眞 眞 [zhen1] /variant of 真[zhen1]/",
            "與 与 [yu2] /variant of 歟|欤[yu2]/",
            "與 与 [yu3] /and; with/",
            "僞 伪 [wei3] /variant of 偽|伪[wei3]/",
            "偽 伪 [wei3] /false; forged/",
            "發 发 [fa1] /to send out/",
            "髮 发 [fa4] /hair/",
            "爲 为 [wei2] /variant of 為|为[wei2]/",
            "為 为 [wei2] /to act as/",
            "鐘 钟 [zhong1] /bell/",
            "鍾 钟 [zhong1] /goblet/",
        ]
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "cedict.txt.gz"
            path.write_bytes(gzip.compress("\n".join(lines).encode("utf-8")))
            _, _, graph, pure, targets, candidates = load_cedict(path)

        self.assertEqual(graph["眞"], {"真"})
        self.assertEqual(graph["真"], {"眞"})
        self.assertEqual(graph["僞"], {"偽"})
        self.assertEqual(graph["偽"], {"僞"})
        self.assertEqual(targets["僞"], {"偽"})
        self.assertEqual(candidates["发"], {"發", "髮"})
        self.assertEqual(candidates["为"], {"為", "爲"})
        self.assertEqual(candidates["钟"], {"鐘", "鍾"})
        self.assertIn("眞", pure)
        self.assertIn("僞", pure)
        # A reading-specific variant of a normal character must not collapse it.
        self.assertNotIn("與", pure)
        self.assertNotIn("與", graph)


if __name__ == "__main__":
    unittest.main()
