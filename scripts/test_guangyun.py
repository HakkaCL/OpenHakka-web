import unittest

from build_dict_data import align_mc_to_readings, parse_cldf_mc_readings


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

    def test_aligns_website_readings_to_cldf_form_positions(self):
        forms = [
            (0, "5", "見開二肴去"),
            (1, "1", "見開二肴平"),
        ]
        self.assertEqual(
            align_mc_to_readings(["gau5", "gau1"], forms),
            ["見開二肴去", "見開二肴平"],
        )
        # The site may have fewer readings than CLDF; match by tone subsequence.
        self.assertEqual(
            align_mc_to_readings(
                ["gau5"],
                [
                    (0, "1", "見開二肴平"),
                    (1, "5", "見開二肴去"),
                    (2, "1", "見開二肴平"),
                ],
            ),
            ["見開二肴去"],
        )
        self.assertEqual(align_mc_to_readings(["bad"], forms), [""])


if __name__ == "__main__":
    unittest.main()
