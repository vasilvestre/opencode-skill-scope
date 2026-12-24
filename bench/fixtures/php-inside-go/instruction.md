The importer in `/app/tools/import` needs the class `Kestrel\Orders\LineParser`, in `tools/import/src/LineParser.php`.
Its method `public static function parse(string $text): Line` reads text such as `ABC-1 x 3` into a `Line` with SKU `ABC-1` and quantity 3.
Throw an exception when the text has another shape, or when the quantity is not a positive integer.
Follow Kestrel's error conventions.
