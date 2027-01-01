import unittest

from build_dict_data import (
    SOURCE_REGISTRY,
    SOURCE_IDS,
    _add_sourced_value,
    _require_source_id,
    _validate_word_provenance,
)


class ProvenanceRegistryTest(unittest.TestCase):
    def test_registry_entries_have_required_metadata(self):
        required = {"title", "author", "license", "licenseUrl", "url", "version"}
        for source_id, metadata in SOURCE_REGISTRY["sources"].items():
            self.assertTrue(source_id, "source id must not be empty")
            self.assertTrue(required.issubset(metadata), f"{source_id} is missing registry fields")
            for field in required:
                if field == "version" and metadata[field] is None:
                    continue
                self.assertTrue(metadata[field], f"{source_id}.{field} must not be empty")

    def test_known_word_record_sources_are_registered(self):
        for source_id in (
            "openhakka_core_glossary",
            "openhakka_pan_glossary",
            "syndict2026meihui",
            "wiktionary_zh",
            "wiktionary_en",
            "cc_cedict",
            "wikipedia_hak",
            "to_hakka",
            "hakkacl_word_tables",
        ):
            self.assertIn(source_id, SOURCE_IDS)

    def test_unknown_source_is_rejected(self):
        with self.assertRaises(ValueError):
            _require_source_id("not-a-source")


class SourcedValueTest(unittest.TestCase):
    def test_duplicate_values_merge_sources(self):
        values: list[dict[str, object]] = []
        _add_sourced_value(values, "落雨", "openhakka_core_glossary")
        _add_sourced_value(values, "落雨", "syndict2026meihui")
        self.assertEqual(
            values,
            [
                {
                    "value": "落雨",
                    "sources": ["openhakka_core_glossary", "syndict2026meihui"],
                }
            ],
        )

    def test_limit_only_blocks_new_values(self):
        values: list[dict[str, object]] = [
            {"value": f"v{i}", "sources": ["openhakka_core_glossary"]} for i in range(8)
        ]
        self.assertFalse(
            _add_sourced_value(values, "new", "syndict2026meihui", max_values=8)
        )
        self.assertTrue(
            _add_sourced_value(values, "v0", "syndict2026meihui", max_values=8)
        )
        self.assertEqual(values[0]["sources"], ["openhakka_core_glossary", "syndict2026meihui"])
        self.assertEqual(len(values), 8)


class WordProvenanceValidationTest(unittest.TestCase):
    def test_minimal_word_record_without_optional_fields_passes(self):
        record: dict[str, object] = {
            "w": "例",
            "d": {},
            "provenance": {"headword": ["to_hakka"]},
        }
        _validate_word_provenance(record)

    def test_legacy_unsourced_md_array_fails(self):
        record: dict[str, object] = {
            "w": "例",
            "d": {},
            "md": ["例子"],
            "provenance": {"headword": ["to_hakka"]},
        }
        with self.assertRaises(ValueError):
            _validate_word_provenance(record)


if __name__ == "__main__":
    unittest.main()
