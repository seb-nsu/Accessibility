#!/usr/bin/env bash
# Durchsucht die ganze Git-Historie mit Gitleaks und meldet je Fund nur Datei, Zeile, Regel und Commit, nie den Wert.
# Aufruf: bash scripts/geheimnisse.sh [Pfad zu gitleaks]
# Ende: 0 = kein Fund, 1 = Fund, 2 = Suche fehlgeschlagen
set -uo pipefail
gitleaks="${1:-gitleaks}"

if [ "$(git rev-parse --is-shallow-repository)" != "false" ]; then
  echo "Die Historie ist unvollständig (shallow clone). Erst vollständig holen: git fetch --unshallow" >&2
  exit 2
fi

ordner="$(mktemp -d)"
trap 'rm -rf "$ordner"' EXIT
# --redact=100 schwärzt den Wert schon im Zwischenbericht; dieser wird nie ausgegeben oder hochgeladen
"$gitleaks" git --no-banner --redact=100 --exit-code 3 --log-opts="--all --full-history" \
  --report-format json --report-path "$ordner/funde.json" . >"$ordner/protokoll.txt" 2>&1
status=$?

case "$status" in
  0) echo "Kein Fund in $(git rev-list --all --count) Commits." ;;
  3)
    echo "Mögliche Geheimnisse gefunden. Der Wert wird absichtlich nicht gezeigt."
    jq -r '.[] | "- \(.File), Zeile \(.StartLine), Regel \(.RuleID), Commit \(.Commit)"' "$ordner/funde.json" | sort -u
    echo "Schlüssel beim Anbieter sperren und tauschen. Die Historie nicht umschreiben."
    exit 1
    ;;
  *)
    echo "Gitleaks ist mit Status $status abgebrochen, es wurde nichts geprüft." >&2
    exit 2
    ;;
esac
