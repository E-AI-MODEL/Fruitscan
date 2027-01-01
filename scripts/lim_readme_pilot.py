"""Generate one derived README signal using the pinned LIM release (no scanner execution)."""
from pathlib import Path
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
BASE = "5bf2027c33d150073ddf8c0bcb65d34e70095766"
PATHS = ("package.json", ".github/workflows/validate.yml", "data/source-register.json")
START = "<!-- LIM-SIGNAL:START -->"
END = "<!-- LIM-SIGNAL:END -->"
LIM_COMMIT = "adfb446ad5fae08c62c456c6923219bbf3b94e7a"

def git(*args):
    return subprocess.check_output(["git", "-C", str(ROOT), *args], text=True).strip()

def lim(*args):
    subprocess.run([sys.executable, "-m", "eai_lim", "project", *args], cwd=ROOT, check=True)

def main():
    if len(sys.argv) != 2 or not re.fullmatch(r"[a-f0-9]{40}", sys.argv[1]):
        raise SystemExit("Pass one exact Git commit SHA.")
    target = sys.argv[1]
    if git("rev-parse", target+"^{commit}") != target:
        raise SystemExit("Git target mismatch")
    git("merge-base", "--is-ancestor", BASE, target)
    # Choose only first-parent revisions that changed the three reviewed paths,
    # including the start baseline. Do not create fictitious measures for README-only commits.
    refs = [BASE] + git("rev-list", "--first-parent", "--reverse", f"{BASE}..{target}", "--", *PATHS).splitlines()
    if len(refs) > 256 or len(refs) != len(set(refs)):
        raise SystemExit("Pilot history bound exceeded")
    readme = ROOT / "README.md"
    original = readme.read_text(encoding="utf-8")
    if original.count(START) != 1 or original.count(END) != 1 or original.index(END) < original.index(START):
        raise SystemExit("Unique README signal block required")
    work = ROOT / ".lim"
    work.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="readme-", dir=work) as temporary:
        temp = Path(temporary)
        ledger = str((temp / "ledger.jsonl").relative_to(ROOT))
        out = str((temp / "report").relative_to(ROOT))
        for ref in refs:
            lim("capture", "--config", "lim.yaml", "--ledger", ledger, "--ref", ref)
        lim("verify", "--config", "lim.yaml", "--ledger", ledger)
        lim("report", "--config", "lim.yaml", "--ledger", ledger, "--out", out)
        report = json.loads((ROOT / out / "report.json").read_text())
        if report["schema"] != "lim-project-report-v2" or report["axis"] != "git_revision_order" or report["batches"] != len(refs):
            raise SystemExit("Unexpected LIM report contract")
        # Only aggregate statuses and evidence IDs/digests leave the temporary ledger.
        sources = []
        for source in report["sources"]:
            sources.append({k: source[k] for k in ("id", "status", "timeline", "captures")})
        changed = sum(s["timeline"][-1]["changed"] for s in sources)
        known = sum(s["timeline"][-1]["known"] for s in sources)
        total = sum(s["timeline"][-1]["total"] for s in sources)
        summary = {
            "schema": "fruitscan-lim-signal-v1", "lim_release": "v0.3.0", "lim_commit": LIM_COMMIT,
            "checked_revision": target, "baseline_revision": BASE, "measured_revisions": refs,
            "observed_at": report["latest_at"], "config_sha256": report["config_sha256"],
            "latest_batch_sha256": report["latest_batch_sha256"],
            "changed": changed, "comparable": known, "selected": total, "sources": sources,
            "scope": "Retrospective Git revision order; selected declared fields, not camera performance or runtime proof."
        }
        asset = ROOT / "docs" / "lim-signal.svg"
        shutil.copyfile(ROOT / out / "signal.svg", asset)
        summary["signal_sha256"] = hashlib.sha256(asset.read_bytes()).hexdigest()
        (ROOT / "docs" / "lim-signal-summary.json").write_text(json.dumps(summary, indent=2, sort_keys=True)+"\n", encoding="utf-8")
        line = f"**{changed}/{known} comparable fields changed**" if known else "**No comparable fields**"
        coverage = f"{known}/{total} fields comparable"
        status = " · ".join(f"{s['id']}: {s['status'].replace('_', ' ')}" for s in sources)
        block = (
            f"{START}\n\n## Repository drift · LIM\n\n"
            f"{line} · {coverage} · {len(refs)} measured Git revisions.\n\n"
            "![Measured repository changes, source distances and coverage](docs/lim-signal.svg)\n\n"
            f"{status}.\n\n"
            f"[Measurement evidence](docs/lim-signal-summary.json) · [LIM v0.3.0](https://github.com/E-AI-MODEL/lim/releases/tag/v0.3.0)\n\n"
            f"Checked commit `{target[:12]}` against baseline `{BASE[:12]}`. Historical revisions, not elapsed-time samples or scanner accuracy.\n\n{END}"
        )
        updated = original[:original.index(START)] + block + original[original.index(END)+len(END):]
        readme.write_text(updated, encoding="utf-8")
        print(json.dumps({k:summary[k] for k in ("checked_revision","changed","comparable","selected","signal_sha256")},sort_keys=True))

if __name__ == "__main__":
    main()
