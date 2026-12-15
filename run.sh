#!/usr/bin/env bash
# Serve the blog, drafts included, at http://localhost:1399/ and on this machine's
# Tailscale address, so other tailnet devices can open it. The LAN can't.
# Extra arguments go to `hugo server`, e.g. ./run.sh -p 1400
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

# The system hugo is too old for this site, so use the newer copy.
hugo="${HUGO:-$HOME/.local/bin/hugo-0.172}"
if ! command -v "$hugo" >/dev/null; then
  echo "run.sh: $hugo not found. Install Hugo 0.172.3 there, or set HUGO=/path/to/hugo." >&2
  exit 1
fi

# Tailscale addresses are in 100.64.0.0/10. Read it from the interface, because under
# WSL Tailscale runs on Windows and the Linux `tailscale` command can't see it.
addr="$(ip -4 -o addr show to 100.64.0.0/10 | awk '{sub("/.*", "", $4); print $4; exit}')"
if [ -z "$addr" ]; then
  echo "run.sh: no Tailscale address found, serving on localhost only." >&2
  exec "$hugo" server -D -p 1399 "$@"
fi

# Hugo listens on one address, so run one server for each. Both are needed: under WSL,
# a browser on the Windows host can't open the host's own Tailscale address.
# -M keeps each build in memory, so the two don't both write to public/.
trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
"$hugo" server -D -M -p 1399 "$@" --quiet &
"$hugo" server -D -M -p 1399 --bind "$addr" --baseURL "http://$addr/" "$@" &
wait -n  # if either server stops, stop the other
