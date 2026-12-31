import unittest

from build_dict_data import parse_cldf_mc_readings


class CldfMcReadingsTests(unittest.TestCase):
    def test_parses_ordered_position_fanqie_pairs(self):
        raw = '[["見開二肴平","古肴"],["見開二肴去","古孝"]]'
        self.assertEqual(
            parse_cldf_mc_readings(raw),
            [["見開二肴平", "古肴"], ["見開二肴去", "古孝"]],
        )

    def test_blank_or_malformed_upstream_values_are_empty(self):
        self.assertEqual(parse_cldf_mc_readings(""), [])
        self.assertEqual(parse_cldf_mc_readings("not json"), [])
        self.assertEqual(parse_cldf_mc_readings('{"pos":"bad"}'), [])
        self.assertEqual(
            parse_cldf_mc_readings('[["見開二肴平"],"bad",["","古肴"]]'),
            [],
        )


if __name__ == "__main__":
    unittest.main()
