import re
import unittest

from build_dict_data import CORE_DIALECTS, HIST_DICTS_PIN, SOURCE_RELEASE_TAGS


class SourcePinningTest(unittest.TestCase):
    def test_every_core_table_source_has_a_pinned_release(self):
        for dialect in CORE_DIALECTS:
            for field in ("charSrc", "wordSrc"):
                source = dialect.get(field)
                if source:
                    self.assertIn(
                        source[0],
                        SOURCE_RELEASE_TAGS,
                        f"{dialect['slug']} {field} uses unpinned source {source[0]}",
                    )

    def test_source_refs_are_release_tags_not_moving_branches(self):
        for source, ref in SOURCE_RELEASE_TAGS.items():
            self.assertRegex(ref, re.compile(r"^v\d+\.\d+\.\d+$"), f"{source} is not pinned to a version tag")

    def test_historical_dicts_are_pinned_to_a_full_commit(self):
        self.assertRegex(HIST_DICTS_PIN, re.compile(r"^[0-9a-f]{40}$"))


if __name__ == "__main__":
    unittest.main()
