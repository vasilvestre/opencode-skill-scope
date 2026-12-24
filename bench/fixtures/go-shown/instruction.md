In `/app`, add `func ParseLine(s string) (Line, error)` in a new file `parse.go`.
It reads text such as `ABC-1 x 3` into a `Line` with SKU `ABC-1` and quantity 3.
Return an error when the text has another shape, or when the quantity is not a positive integer.
Follow Kestrel's error conventions.
