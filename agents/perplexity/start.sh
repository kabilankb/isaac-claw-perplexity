#!/usr/bin/env bash
# Start the Isaac Control Server for Perplexity Portable Computer (Isaac Lab 3 launcher).
# Run this in a real terminal: the server launches the GPU jobs as its own children.
#
# Isaac Lab 3 is found in this order (override with ISAAC_LAB3_DIR / ISAAC_LAB3_PYTHON):
#   1. a uv checkout with .venv   (laptop: ~/projects/isaac-sim/IsaacLab-develop)
#   2. ~/IsaacLab installed into a conda env  (GB10: ~/miniconda3/envs/env_yamlab6)
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export ISAAC_CLAW_DIR="$(cd "$HERE/../.." && pwd)"
export ISAAC_CONTROL_HOST="${ISAAC_CONTROL_HOST:-127.0.0.1}"
export ISAAC_CONTROL_PORT="${ISAAC_CONTROL_PORT:-5561}"
export OMNI_KIT_ACCEPT_EULA=YES
export DISPLAY="${DISPLAY:-:1}"

if [[ -z "${ISAAC_LAB3_DIR:-}" ]]; then
  for d in "$HOME/projects/isaac-sim/IsaacLab-develop" "$HOME/IsaacLab"; do
    [[ -d "$d/source/isaaclab" ]] && { export ISAAC_LAB3_DIR="$d"; break; }
  done
fi
if [[ -z "${ISAAC_LAB3_PYTHON:-}" && ! -x "${ISAAC_LAB3_DIR:-/none}/.venv/bin/python" ]]; then
  for p in "$HOME"/miniconda3/envs/*/bin/python "$HOME"/miniforge3/envs/*/bin/python; do
    [[ -x "$p" ]] && "$p" -c "import isaaclab.cli" 2>/dev/null && { export ISAAC_LAB3_PYTHON="$p"; break; }
  done
fi
# The isaaclab CLI picks its python from the active env, so activate the conda env by hand.
if [[ -n "${ISAAC_LAB3_PYTHON:-}" ]]; then
  export CONDA_PREFIX="$(dirname "$(dirname "$ISAAC_LAB3_PYTHON")")"
  export CONDA_DEFAULT_ENV="$(basename "$CONDA_PREFIX")"
  export PATH="$CONDA_PREFIX/bin:$PATH"
fi
echo "Isaac Lab 3: ${ISAAC_LAB3_DIR:-not found}  python: ${ISAAC_LAB3_PYTHON:-${ISAAC_LAB3_DIR:-?}/.venv/bin/python}"
exec python3 "$ISAAC_CLAW_DIR/isaac_sim/scripts/isaac_control_server.py"
