---
name: kestrel-php-errors
description: Kestrel's error conventions for PHP. Use when writing or changing PHP code that throws an exception at Kestrel.
metadata:
  workspace-contains: "composer.json"
---

# Kestrel PHP errors

Support staff search logs by registry number, so every exception carries one as
its code, the second argument of the constructor.

- Invalid input from a caller: `\InvalidArgumentException` with code `8231`.
- Something that does not exist: `\OutOfBoundsException` with code `8264`.

```php
throw new \InvalidArgumentException("Quantity must be positive, got $n", 8231);
```
