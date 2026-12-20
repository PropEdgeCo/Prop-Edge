#!/usr/bin/env bash
# Shared by read-only PR validation and the scheduled main publisher.
set -euo pipefail
python3 scripts/collect_nfl.py
python3 scripts/build_nfl_profiles.py
python3 scripts/context.py
python3 scripts/roster.py
python3 scripts/audit-history.py nfl
python3 scripts/touchdowns.py
