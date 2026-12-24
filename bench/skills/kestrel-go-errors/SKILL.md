---
name: kestrel-go-errors
description: Kestrel's error conventions for Go. Use when writing or changing Go code that returns an error at Kestrel.
metadata:
  workspace-contains: "go.mod"
---

# Kestrel Go errors

Support staff search logs by registry code, so every error text starts with one.

- Invalid input from a caller: `KST-417: ` then the reason.
- Something that does not exist: `KST-733: ` then the reason.

```go
return 0, fmt.Errorf("KST-417: quantity must be positive, got %d", n)
```
