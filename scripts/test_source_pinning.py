import re
import unittest

from build_dict_data import (
    CORE_DIALECTS,
    GLOSSARY_RELEASE_TAG,
    HIST_DICTS_RELEASE_TAG,
    HIST_LEX_SOURCES,
    SOURCE_RELEASE_TAGS,
    TIENGONG_COMMIT,
)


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

    def test_historical_dicts_are_pinned_to_a_release_snapshot(self):
        self.assertRegex(
            HIST_DICTS_RELEASE_TAG,
            re.compile(r"^snapshot-\d{4}\.\d{2}\.\d{2}$"),
        )

    def test_historical_dict_sources_keep_independent_content_versions(self):
        self.assertEqual(
            {src_id: version for src_id, _rel_path, version in HIST_LEX_SOURCES},
            {"rey1926": "0.5.0", "maciver1926": "0.4.0"},
        )

    def test_tiengong_commit_is_pinned_sha(self):
        self.assertRegex(TIENGONG_COMMIT, re.compile(r"^[0-9a-f]{7,40}$"))

    def test_glossary_is_pinned_to_release_tag(self):
        self.assertIn("glossary", SOURCE_RELEASE_TAGS)
        self.assertRegex(GLOSSARY_RELEASE_TAG, re.compile(r"^v\d+\.\d+\.\d+$"))
        self.assertEqual(SOURCE_RELEASE_TAGS["glossary"], GLOSSARY_RELEASE_TAG)


if __name__ == "__main__":
    unittest.main()
