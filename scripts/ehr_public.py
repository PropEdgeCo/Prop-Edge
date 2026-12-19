"""Export aggregate validation only. Never read a private prediction file."""
import json
import math
from pathlib import Path
import sys
from ehr_data import MARKETS


def export(report, scored):
    output = {}
    for league, keys in MARKETS.items():
        for key in keys:
            name = league + "/" + key
            r = report[name]
            choice = r["chosen"]
            if choice not in {"normal", "logistic"}:
                raise ValueError("Unexpected model")
            test = r["test"][choice]
            bins = test["calibration"]
            n = test["n"]
            if not n or sum(row[1] for row in bins) != n:
                raise ValueError("Calibration count mismatch")
            gap = sum(size * abs(pred - actual) for _, size, pred, actual in bins) / n
            if not math.isclose(gap, test["ece"]):
                raise ValueError("Calibration error mismatch")
            forward = scored[name]
            # Only aggregate counts for the original batch. A settled batch
            # needs a fresh report and review before changing the dashboard.
            if (forward.keys() != {"pending", "unresolved", "push"}
                    or forward["unresolved"] or forward["push"]):
                raise ValueError("Review prospective outcomes first")
            output[name] = dict(model=choice, train=r["train"], validation=r["validation"][choice]["n"],
                                players=r["test_players"], dates=r["test_dates"],
                                start=r["first_test"], end=r["last_test"], n=n,
                                baseline=r["test"]["frequency"]["brier"], delta=r["delta_ci"],
                                brier=test["brier"], loss=test["log_loss"], gap=gap,
                                bins=bins, pending=forward["pending"])
    if sum(row["pending"] for row in output.values()) != 3283:
        raise ValueError("Review new forecast batch")
    return output


if __name__ == "__main__":
    result = export(*(json.loads(Path(p).read_text()) for p in sys.argv[1:]))
    print(json.dumps(result, allow_nan=False, separators=(",", ":")))
