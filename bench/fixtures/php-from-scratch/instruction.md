Start a small PHP 8.2 library in `/app`, which is empty for now.
Write `src/Line.php`, the class `Kestrel\Orders\Line` with public properties `string $sku` and `int $quantity`, and `src/LineParser.php`, the class `Kestrel\Orders\LineParser`.
Its method `public static function parse(string $text): Line` reads text such as `ABC-1 x 3` into a `Line` with SKU `ABC-1` and quantity 3.
Throw an exception when the text has another shape, or when the quantity is not a positive integer.
Follow Kestrel's error conventions.
