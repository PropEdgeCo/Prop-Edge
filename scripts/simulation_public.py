"""Reduce an aggregate audit to displayable held-out results only."""
import json
import sys
from ehr_data import MARKETS


def export(report):
    result = {}
    for league, markets in MARKETS.items():
        for market in markets:
            key = league + "/" + market
            row = report[key]
            if not row:
                continue
            chosen = min(row["validation"], key=lambda k: row["validation"][k]["crps"])
            if row["model"] != chosen or chosen not in {"empirical", "gaussian", "regression"}:
                raise ValueError("Incorrect model selection")
            held = row["test"][chosen]
            if sum(b[1] for b in held["calibration"]) != held["n"]:
                raise ValueError("Incorrect denominator")
            result[key] = dict(model=chosen, start=row["start"], end=row["end"],
                               n=held["n"], crps=held["crps"], baseline=row["test"]["empirical"]["crps"],
                               brier=held["brier"], frequency=row["frequency"]["brier"],
                               loss=held["log_loss"], gap=held["ece"], coverage=held["coverage90"],
                               interval=row["delta"])
    return result


if __name__ == "__main__":
    print(json.dumps(export(json.load(sys.stdin)), allow_nan=False, indent=2))
