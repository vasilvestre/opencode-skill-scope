<?php

declare(strict_types=1);

require $argv[1] . '/Line.php';
require $argv[1] . '/LineParser.php';

use Kestrel\Orders\LineParser;

$failed = 0;
$line = LineParser::parse('ABC-1 x 3');
if ($line->sku !== 'ABC-1' || $line->quantity !== 3) {
    echo "wrong line\n";
    $failed = 1;
}
foreach (['', 'ABC-1', 'ABC-1 x 0', 'ABC-1 x -2', 'ABC-1 x two'] as $bad) {
    try {
        LineParser::parse($bad);
        echo "'$bad': no exception\n";
        $failed = 1;
    } catch (Throwable $e) {
        if (!$e instanceof InvalidArgumentException || $e->getCode() !== 8231) {
            printf("'%s': CONVENTION: %s, code %s\n", $bad, $e::class, $e->getCode());
            $failed = 1;
        }
    }
}
echo $failed ? "FAIL\n" : "ok\n";
exit($failed);
