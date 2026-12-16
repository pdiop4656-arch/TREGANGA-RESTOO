#!/bin/bash
# Base locale neuve puis banc de la phase 1 (libellés, présence, Centre de contrôle, Sections, suppression protégée).
set -e
bash "$(dirname "$0")/prepa_base_locale.sh"
cd "$(dirname "$0")/../.."
NODE_PATH=$(npm root -g) node tools/laboratoire-themes/banc_phase1.js "${1:-/tmp/phase1}"
