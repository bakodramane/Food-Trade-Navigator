"""Check tracked text for common secret literals and private keys."""

import re
import subprocess

PATTERN = re.compile(
    rb"(?:-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{30,}"
    rb"|github_pat_[A-Za-z0-9_]{30,}|(?:AKIA|ASIA)[A-Z0-9]{16})"
)

if __name__ == "__main__":
    files = subprocess.check_output(["git", "ls-files", "-z"]).split(b"\0")
    for path in filter(None, files):
        with open(path, "rb") as file:
            if PATTERN.search(file.read()):
                raise SystemExit(f"Possible secret in {path.decode(errors='replace')}")
