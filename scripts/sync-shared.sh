#!/usr/bin/env bash
# shared/ is the single source of truth. Copy it into each package that needs it.
# Run after editing anything in shared/.
set -euo pipefail
cd "$(dirname "$0")/.."
for f in measurements.ts pricing.ts; do
  cp "shared/$f" "mobile/src/shared/$f"
  cp "shared/$f" "dashboard/src/shared/$f" 2>/dev/null || { mkdir -p dashboard/src/shared && cp "shared/$f" "dashboard/src/shared/$f"; }
done
cp shared/pricing.ts supabase/functions/_shared/pricing.ts
echo "synced shared/ -> mobile, dashboard, supabase/functions/_shared"
