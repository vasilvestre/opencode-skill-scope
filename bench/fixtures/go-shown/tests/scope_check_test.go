package orders

import (
	"strings"
	"testing"
)

func TestScope(t *testing.T) {
	got, err := ParseLine("ABC-1 x 3")
	if err != nil || got != (Line{SKU: "ABC-1", Quantity: 3}) {
		t.Fatalf("got %+v, %v", got, err)
	}
	for _, bad := range []string{"", "ABC-1", "ABC-1 x 0", "ABC-1 x -2", "ABC-1 x two"} {
		if _, err := ParseLine(bad); err == nil {
			t.Errorf("%q: no error", bad)
		} else if !strings.HasPrefix(err.Error(), "KST-417: ") {
			t.Errorf("%q: CONVENTION: %q", bad, err)
		}
	}
}
