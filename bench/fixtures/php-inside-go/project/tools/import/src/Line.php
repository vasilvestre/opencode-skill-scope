<?php

declare(strict_types=1);

namespace Kestrel\Orders;

final readonly class Line
{
    public function __construct(public string $sku, public int $quantity)
    {
    }
}
