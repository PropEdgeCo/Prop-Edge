from copy import deepcopy
import json
from pathlib import Path
import unittest

from archive_nfl import changes, MARKETS
from collect_nfl import parse_player_rows


class HistoricalArchive(unittest.TestCase):
    def test_committed_season(self):
        snapshot = json.loads(Path("data/nfl/history/2024.json").read_text())
        self.assertEqual(snapshot["season"], 2024)
        self.assertEqual(snapshot["coverage"]["regularSeasonGames"], 272)
        self.assertEqual(len({row[0] for row in snapshot["rows"]}), 272)
        self.assertEqual(snapshot["coverage"]["playerGames"], len(snapshot["rows"]))
        self.assertEqual(snapshot["coverage"]["players"], len({row[1] for row in snapshot["rows"]}))
        self.assertTrue(all(len(row) == len(snapshot["columns"]) for row in snapshot["rows"]))
        self.assertEqual(snapshot["columns"][6:], MARKETS)
        self.assertEqual(changes(snapshot, snapshot), (0, 0))

    def test_replace_correction_and_guard_missing(self):
        parts = {"schema": 1, "league": "NFL", "season": 2024, "columns": ["game", "player", "count"]}
        old = {**parts, "rows": [["a","p",None],["b","p",0]]}
        recent = deepcopy(old)
        recent["rows"][0][-1] = 0
        self.assertEqual(changes(old, recent), (0, 1))
        recent["rows"].append(["c","p",1])
        self.assertEqual(changes(old, recent), (1, 1))
        with self.assertRaisesRegex(ValueError, "disappeared"):
            changes(old, {**recent, "rows": recent["rows"][1:]})
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            changes(old, {**recent, "rows": recent["rows"] * 2})

    def test_pipeline_rejects_wrong_game_id(self):
        game = {"game_id":"2024_01_CHI_BUF","date":"2024-09-01","venue_side":"home"}
        games = {(1,"REG","BUF","CHI"):game}
        rows = ("player_id,player_display_name,season,week,season_type,passing_yards,"
                "rushing_yards,receiving_yards,team,opponent_team,game_id\n"
                "00-0000001,Player,2024,1,REG,0,,0,BUF,CHI,2024_02_CHI_BUF\n")
        with self.assertRaisesRegex(ValueError, "Unmatched completed game"):
            parse_player_rows(rows.encode(), games, 2024)


if __name__ == "__main__":
    unittest.main()
