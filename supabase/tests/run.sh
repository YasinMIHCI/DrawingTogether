#!/usr/bin/env bash
# Lance tous les scripts SQL puis les tests sur une base PostgreSQL vide (jamais sur la vraie base Supabase !).
# Usage : supabase/tests/run.sh "postgresql://postgres@localhost:5432/test"
set -euo pipefail
URL="${1:?Donner l adresse de la base PostgreSQL vide}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
PSQL=(psql "$URL" -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$DIR/tests/supabase-stubs.sql"
for f in social social-2 social-3 social-4 social-5 social-6 social-7 social-8 social-9 social-10 social-11 social-12; do
  "${PSQL[@]}" -f "$DIR/$f.sql" 2>&1 | grep -v 'NOTICE' || true
done
"${PSQL[@]}" -f "$DIR/social-7.sql" >/dev/null 2>&1   # relançable sans erreur
"${PSQL[@]}" -f "$DIR/social-8.sql" >/dev/null 2>&1
"${PSQL[@]}" -f "$DIR/social-9.sql" >/dev/null 2>&1
"${PSQL[@]}" -f "$DIR/social-10.sql" >/dev/null 2>&1
"${PSQL[@]}" -f "$DIR/social-11.sql" >/dev/null 2>&1
"${PSQL[@]}" -f "$DIR/social-12.sql" >/dev/null 2>&1
for t in "$DIR"/tests/*.test.sql; do "${PSQL[@]}" -t -f "$t" | grep -v '^\s*$'; done
