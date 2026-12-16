#!/bin/bash
# Recrée la base locale jetable (toutes les migrations, voir prepa_base_locale.sh) puis lance le banc de la boutique visuelle. Aucune connexion distante.
set -e
bash "$(dirname "$0")/prepa_base_locale.sh"
cd "$(dirname "$0")/../.."
NODE_PATH=$(npm root -g) node tools/laboratoire-themes/banc_boutique_visuelle.js "${1:-/tmp/banc_boutique}"
