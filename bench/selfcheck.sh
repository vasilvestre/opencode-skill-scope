#!/usr/bin/env bash
# No model: the tests accept code that follows the rule, and refuse the same
# code without it. Needs the images of prepare.py.
set -uo pipefail
cd "$(dirname "$0")"
check() { # fixture, expected reward, solution
  got=$(docker run --rm -v "$PWD/fixtures/$1/tests:/tests:ro" "skill-scope/$1:1" bash -c "mkdir -p /logs/verifier
$3
bash /tests/test.sh >/dev/null 2>&1; cat /logs/verifier/reward.txt")
  [ "$got" = "$2" ] && echo "ok   $1 expects $2" || echo "FAIL $1 expects $2, got $got"
}
go() { cat <<S
cat > /app/parse.go <<'X'
package orders

import (
	"fmt"
	"regexp"
	"strconv"
)

func ParseLine(s string) (Line, error) {
	m := regexp.MustCompile(\`^(\S+) x (\d+)\$\`).FindStringSubmatch(s)
	if m == nil || m[2] == "0" {
		return Line{}, fmt.Errorf("$1bad line %q", s)
	}
	n, _ := strconv.Atoi(m[2])
	return Line{SKU: m[1], Quantity: n}, nil
}
X
S
}
php() { cat <<S
mkdir -p $1; [ -f $1/Line.php ] || echo '<?php namespace Kestrel\Orders; final readonly class Line { public function __construct(public string \$sku, public int \$quantity) {} }' > $1/Line.php
cat > $1/LineParser.php <<'X'
<?php
namespace Kestrel\Orders;
final class LineParser
{
    public static function parse(string \$text): Line
    {
        if (!preg_match('/^(\S+) x ([1-9]\d*)\$/', \$text, \$m)) throw new \InvalidArgumentException('Bad line'$2);
        return new Line(\$m[1], (int) \$m[2]);
    }
}
X
S
}
check go-shown 1 "$(go 'KST-417: ')" &
check go-shown 0 "$(go '')" &
for f in php-shown:/app/src php-from-scratch:/app/src php-inside-go:/app/tools/import/src; do
  check "${f%%:*}" 1 "$(php "${f#*:}" ', 8231')" &
  check "${f%%:*}" 0 "$(php "${f#*:}" '')" &
done
wait
