"""Simulate overlapping Actions checkouts against a temporary local remote."""
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

script = Path(__file__).with_name("publish-data.sh").resolve()


def git(repo, *args):
    run(["git", *args], cwd=repo, check=True)


with TemporaryDirectory() as tmp:
    base = Path(tmp)
    remote = base / "origin"
    git(base, "init", "--bare", "-b", "main", str(remote))

    def checkout(name):
        repo = base / name
        git(base, "clone", "--depth=1", remote.as_uri(), name)
        git(repo, "config", "user.name", "Test")
        git(repo, "config", "user.email", "test@example.invalid")
        return repo

    def commit(repo, name, value):
        (repo / "data").mkdir(exist_ok=True)
        (repo / "data" / name).write_text(value)
        git(repo, "add", "data")
        git(repo, "commit", "-m", name)

    seed = checkout("seed")
    commit(seed, "base", "1")
    git(seed, "push", "origin", "HEAD:main")
    nba, nfl, stale = [checkout(name) for name in ("nba", "nfl", "stale")]
    commit(nba, "nba", "new")
    commit(nfl, "nfl", "new")
    commit(stale, "nba", "stale")
    for repo in (nba, nfl):
        run(["bash", script], cwd=repo, check=True)
    assert run(["bash", script], cwd=stale).returncode != 0
    result = checkout("result")
    for name in ("nba", "nfl"):
        assert (result / "data" / name).read_text() == "new"
    print("Independent updates preserved. Overlapping update rejected.")

    # Exercise the real Git transport against a bare remote. Stub only GitHub.
    import os
    from subprocess import check_output

    def sha(repo, ref):
        return check_output(["git", "rev-parse", ref], cwd=repo, text=True).strip()

    stub = base / "gh"
    stub.write_text("""#!/bin/bash
set -eu
case "$1 $2" in
  "pr list") echo "${PENDING:-}" ;;
  "pr create") echo "$*" >> "$REQUESTS"; exit "${FAIL_CREATE:-0}" ;;
  *) exit 1 ;;
esac
""")
    stub.chmod(0o700)
    requests = base / "requests"
    original = sha(remote, "main")

    def publish(repo, **extra):
        env = dict(os.environ, PATH=f"{base}:{os.environ['PATH']}", REQUESTS=str(requests),
                   GITHUB_REF="refs/heads/main", GITHUB_SHA=sha(repo, "HEAD^"),
                   GITHUB_REPOSITORY="example/demo", GH_TOKEN="fixture",
                   GITHUB_RUN_ID="42", GITHUB_RUN_ATTEMPT="1", DATA_PUBLICATION="review",
                   DATA_PUBLISHER="snapshots", PUBLISH_COMMIT=sha(repo, "HEAD"))
        env.update(extra)
        status = run(["bash", script], cwd=repo, env=env).returncode
        assert sha(remote, "main") == original
        return status

    commit(result, "review", "pending")
    assert publish(stale) != 0
    for key, value in (("GH_TOKEN", ""), ("DATA_PUBLICATION", "typo"),
                       ("GITHUB_REF", "refs/heads/other"), ("DATA_PUBLISHER", "invalid"),
                       ("GITHUB_SHA", "wrong"), ("PUBLISH_COMMIT", "wrong")):
        assert publish(result, **{key: value}) != 0
    assert publish(result, PENDING="pending review") == 0
    assert not requests.exists()
    assert check_output(["git", "branch", "--format=%(refname:short)"], cwd=remote).strip() == b"main"
    for source in ("snapshots", "forward", "update_nba", "update_nfl"):
        assert publish(result, DATA_PUBLISHER=source) == 0
        branch = f"data-review/{source}/42-1"
        assert sha(remote, branch) == sha(result, "HEAD")
        assert f"--base main --head {branch} " in requests.read_text()
    assert publish(result, FAIL_CREATE="1", GITHUB_RUN_ATTEMPT="2") != 0
    (result / "index.html").write_text("forbidden")
    git(result, "add", "index.html")
    git(result, "commit", "-m", "unexpected file")
    assert publish(result, GITHUB_RUN_ATTEMPT="3") != 0
    print("Four review sources passed. No fallback to main or duplicate review.")
