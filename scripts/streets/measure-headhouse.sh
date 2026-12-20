#!/bin/sh
# Counts over every complex exit, the way tests/exit-headhouse.test.mjs sees them (test file is copied, not edited):
#   conflicts = exits whose surveyed point lies in an estimated carriageway (roadConflict); blocked = no orientation fits.
cd "$(dirname "$0")/../.." || exit 1
sed -e "s|let n=0,conflicts=0,mapped=0|let n=0,conflicts=0,mapped=0,blocked=0,doorway=0|" \
    -e "s|const roads=S.carriageways(d.ways);n++|const roads=S.carriageways(d.ways);n++;if(h.kind==='none'\&\&!h.doorway)blocked++;if(h.doorway)doorway++|" \
    -e "s|assert.ok(n>1900);assert.ok(conflicts|console.log('MEASURE exits',n,'roadConflict',conflicts,'noOrientation',blocked,'doorway',doorway);assert.ok(n>1900);assert.ok(conflicts|" \
    tests/exit-headhouse.test.mjs > tests/tmp-measure.test.mjs
node --test --test-name-pattern="headhouses stay off" tests/tmp-measure.test.mjs 2>&1 | grep -E "MEASURE|^ℹ (pass|fail)"
rm -f tests/tmp-measure.test.mjs
