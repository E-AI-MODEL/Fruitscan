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
LIM_COMMIT = "f5270381852199be1d6fbca3422880d70ce35f5b"
LIM_RELEASE = "v0.3.1 presentation preview"
# Explicit public-field allowlist for this public, user-owned repository.
PUBLIC_FIELDS = {
    ("dependencies", "declared/package-version"): "Package version",
    ("dependencies", "declared/dependencies"): "Runtime dependencies",
    ("dependencies", "declared/dev-dependencies"): "Development dependencies",
    ("validation-workflow", "declared/events"): "Validation triggers",
    ("validation-workflow", "declared/job-ids"): "Validation jobs",
    ("validation-workflow", "declared/runner-labels"): "Runner labels",
    ("validation-workflow", "declared/action-refs"): "Action references",
    ("reference-scope", "declared/scope"): "Reference scope",
    ("reference-scope", "declared/schema-version"): "Reference schema version",
}
SAFE = re.compile(r"[A-Za-z0-9@._/ +~^<>=*|:-]{1,80}\Z")

def public_literal(value):
    if type(value) is int:return str(value)
    if isinstance(value,str) and SAFE.fullmatch(value) and "://" not in value:return value
    return None

def details_for(row):
    old,new=row["baseline"],row["observed"]
    if isinstance(old,dict) and isinstance(new,dict):
        changes=[]
        for k in sorted(set(old)|set(new)):
            if old.get(k)==new.get(k) and k in old and k in new:continue
            name=public_literal(k);before=public_literal(old[k]) if k in old else None;after=public_literal(new[k]) if k in new else None
            if name is None or (k in old and before is None) or (k in new and after is None):return None
            changes.append({"kind":"added" if k not in old else "removed" if k not in new else "updated","name":name,"before":before,"after":after})
        return changes
    if isinstance(old,list) and isinstance(new,list) and all(isinstance(v,str) for v in old+new):
        out=[]
        for kind,values in (("added",set(new)-set(old)),("removed",set(old)-set(new))):
            for v in sorted(values):
                val=public_literal(v)
                if val is None:return None
                out.append({"kind":kind,"name":val,"before":None,"after":None})
        return out
    before,after=public_literal(old),public_literal(new)
    if before is None or after is None:return None
    return [{"kind":"updated","name":None,"before":before,"after":after}]

def public_changes(report):
    from project_signal import changed_fields
    results=[]
    for row in changed_fields(report):
        key=(row["source"],row["field"]);label=PUBLIC_FIELDS.get(key)
        if label is None:continue
        delta=details_for(row)
        results.append({"field":label,"source":row["source"],"changes":delta[:8] if delta is not None else [],"additional":max(0,len(delta)-8) if delta is not None else 0,"detail_available":delta is not None})
    return results

def details_markdown(changes):
    out=[]
    for row in changes:
        groups=[]
        if not row["detail_available"]:
            out.append(f"- **{row['field']}:** changed; value not included in public view.");continue
        for kind in ("added","removed","updated"):
            items=[]
            for delta in row["changes"]:
                if delta["kind"]!=kind:continue
                n,b,a=delta["name"],delta["before"],delta["after"]
                if kind=="added":items.append(f"`{n}`"+(f" ({a})" if a else ""))
                elif kind=="removed":items.append(f"`{n}`"+(f" ({b})" if b else ""))
                else:items.append((f"`{n}`: " if n else "")+f"`{b}` → `{a}`")
            if items:groups.append(kind.capitalize()+" "+", ".join(items))
        if row["additional"]:groups.append(f"+{row['additional']} further changes")
        out.append(f"- **{row['field']}:** "+"; ".join(groups)+".")
    return "\n".join(out) if out else "No changes in the approved public fields."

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
        lim("verify", "--config", "lim.yaml", "--ledger", ledger, "--goals", "lim-goals.yaml")
        lim("report", "--config", "lim.yaml", "--ledger", ledger, "--out", out, "--goals", "lim-goals.yaml")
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
            "schema": "fruitscan-lim-signal-v1", "lim_release": LIM_RELEASE, "lim_commit": LIM_COMMIT,
            "checked_revision": target, "baseline_revision": BASE, "measured_revisions": refs,
            "observed_at": report["latest_at"], "config_sha256": report["config_sha256"],
            "latest_batch_sha256": report["latest_batch_sha256"],
            "changed": changed, "comparable": known, "selected": total, "sources": sources,
            "scope": "Retrospective Git revision order; selected declared fields, not camera performance or runtime proof."
        }
        summary["public_changes"] = public_changes(report)
        alignment=report["alignment"]
        summary["alignment"]={k:alignment[k] for k in ("goal_id","goal_version","goal_title","goal_sha256","status","counts","required","freshness","latest_batch_sha256","observed_at","subject_revision","scope")}
        summary["alignment"]["criteria"]=[{k:row[k] for k in ("id","label","state","reason","required","evidence_kind","evidence","transition")} for row in alignment["criteria"]]
        asset = ROOT / "docs" / "lim-signal.svg"
        shutil.copyfile(ROOT / out / "signal.svg", asset)
        summary["signal_sha256"] = hashlib.sha256(asset.read_bytes()).hexdigest()
        (ROOT / "docs" / "lim-signal-summary.json").write_text(json.dumps(summary, indent=2, sort_keys=True)+"\n", encoding="utf-8")
        line = f"**{changed}/{known} comparable fields changed**" if known else "**No comparable fields**"
        coverage = f"{known}/{total} fields comparable"
        details = details_markdown(summary["public_changes"])
        a=summary["alignment"];r=a["required"];required=sum(r.values());states={"met":"Met","not_met":"Unmet","unknown":"Not yet evidenced"}
        goal_lines="\n".join(f"- **{states[c['state']]}:** {c['label']}" for c in sorted(a["criteria"],key=lambda row:({"not_met":0,"met":1,"unknown":2}[row["state"]],row["id"])))
        block = (
            f"{START}\n\n## Changes since baseline · LIM\n\n"
            f"{line} · {coverage} · {len(refs)} measured Git revisions.\n\n"
            f"**What changed?**\n\n{details}\n\n"
            "![Measured changes and comparable-field counts](docs/lim-signal.svg)\n\n"
            f"### Goal alignment (pilot criteria)\n\n**{r['met']}/{required} required criteria met** · {r['unknown']} unknown · {r['not_met']} unmet.\n\n{goal_lines}\n\nThe two live recognition criteria require actual run evidence, not manifest declarations.\n\n"
            f"[Measurement evidence](docs/lim-signal-summary.json) · [LIM 0.3.1 preview](https://github.com/E-AI-MODEL/lim/commit/{LIM_COMMIT})\n\n"
            f"Checked commit `{target[:12]}`; latest measured revision `{refs[-1][:12]}`, baseline `{BASE[:12]}`. Historical revisions, not elapsed-time samples or scanner accuracy.\n\n{END}"
        )
        updated = original[:original.index(START)] + block + original[original.index(END)+len(END):]
        readme.write_text(updated, encoding="utf-8")
        print(json.dumps({k:summary[k] for k in ("checked_revision","changed","comparable","selected","signal_sha256")},sort_keys=True))

if __name__ == "__main__":
    main()
