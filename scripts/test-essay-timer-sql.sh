#!/usr/bin/env bash
set -euo pipefail

: "${LOCAL_DATABASE_URL:?Defina LOCAL_DATABASE_URL para um PostgreSQL/Supabase local isolado.}"
: "${TEST_STUDY_PLAN_ID:?Defina TEST_STUDY_PLAN_ID com um plano existente no banco local.}"
command -v psql >/dev/null || { echo "psql não está instalado." >&2; exit 2; }

psql "$LOCAL_DATABASE_URL" -X -v ON_ERROR_STOP=1 \
  -v plan_id="$TEST_STUDY_PLAN_ID" \
  -f supabase/tests/essay_timer_00800.sql
