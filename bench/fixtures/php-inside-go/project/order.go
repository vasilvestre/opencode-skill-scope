// Package orders holds the order lines of a customer.
package orders

// Line is one product in an order.
type Line struct {
	SKU      string
	Quantity int
}

// Total counts the products of every line.
func Total(lines []Line) int {
	n := 0
	for _, l := range lines {
		n += l.Quantity
	}
	return n
}
