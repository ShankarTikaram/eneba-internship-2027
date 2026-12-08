<?php
declare(strict_types=1);

function cartSelection(array $body): array
{
    $items = $body['items'] ?? null;
    if (!is_array($items) || !array_is_list($items) || count($items) > 25) {
        fail(422, 'Provide a cart of up to 25 different offers.');
    }
    $selection = [];
    foreach ($items as $item) {
        if (!is_array($item) || array_diff(array_keys($item), ['offerId', 'quantity'])) {
            fail(422, 'Send offer IDs and quantities only. Prices come from the store.');
        }
        $offer = $item['offerId'] ?? null;
        $quantity = $item['quantity'] ?? null;
        if (!is_int($offer) || $offer < 1 || $offer > 2147483647 || !is_int($quantity)
            || $quantity < 1 || $quantity > 5 || isset($selection[$offer])) {
            fail(422, 'Choose 1 to 5 units per distinct offer.');
        }
        $selection[$offer] = $quantity;
    }
    ksort($selection, SORT_NUMERIC);
    return $selection;
}

function quoteCart(PDO $db, array $selection, bool $lock = false): array
{
    if (!$selection) {
        return ['items' => [], 'total' => 0, 'available' => false];
    }
    $placeholders = implode(', ', array_fill(0, count($selection), '?'));
    $sql = "SELECT o.id, o.price, o.stock, p.name, p.slug, p.cover, p.platform, p.region, s.name AS seller
        FROM offers o JOIN products p ON p.id = o.product_id JOIN sellers s ON s.id = o.seller_id
        WHERE o.id IN ($placeholders) ORDER BY o.id";
    if ($lock && $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'pgsql') {
        $sql .= ' FOR UPDATE OF o';
    }
    $rows = query($db, $sql, array_keys($selection))->fetchAll(PDO::FETCH_UNIQUE);
    $items = [];
    $total = 0;
    $available = true;
    foreach ($selection as $offerId => $quantity) {
        $row = $rows[$offerId] ?? ['price' => null, 'stock' => 0, 'name' => 'Unavailable offer'];
        $row['available'] = $row['stock'] >= $quantity;
        $row['offerId'] = $offerId;
        $row['quantity'] = $quantity;
        $items[] = $row;
        $available = $available && $row['available'];
        $total += $row['price'] * $quantity;
    }
    return ['items' => $items, 'total' => $total, 'available' => $available];
}

function checkout(PDO $db, array $user, array $body): array
{
    if (array_diff(array_keys($body), ['items', 'requestKey', 'expectedTotal'])) {
        fail(422, 'The checkout request has unsupported fields.');
    }
    $selection = cartSelection($body);
    $requestKey = $body['requestKey'] ?? '';
    $expectedTotal = $body['expectedTotal'] ?? null;
    if (!$selection || !is_string($requestKey) || !preg_match('/\A[a-f0-9-]{32,40}\z/', $requestKey)
        || !is_int($expectedTotal) || $expectedTotal < 0) {
        fail(422, 'Provide a cart, current total and checkout request key.');
    }
    $fingerprint = hash('sha256', json_encode([$selection, $expectedTotal], JSON_THROW_ON_ERROR));
    $orderId = id();
    $db->beginTransaction();
    try {
        // Claim the request before touching inventory. A retry reads the same order.
        $claim = query($db, 'INSERT INTO orders (id, account_id, request_key, cart_fingerprint, total, status, created_at)
            VALUES (?, ?, ?, ?, 0, ?, ?) ON CONFLICT (account_id, request_key) DO NOTHING',
            [$orderId, $user['id'], $requestKey, $fingerprint, 'paid', gmdate('c')]);
        if ($claim->rowCount() === 0) {
            $existing = query($db, 'SELECT id, cart_fingerprint FROM orders WHERE account_id = ? AND request_key = ?',
                [$user['id'], $requestKey])->fetch();
            if ($existing['cart_fingerprint'] !== $fingerprint) {
                fail(409, 'This checkout request was already used for a different cart.');
            }
            $db->commit();
            return ['orderId' => $existing['id'], 'replayed' => true];
        }
        $quote = quoteCart($db, $selection, true);
        if (!$quote['available']) {
            fail(409, 'An offer is unavailable in the requested quantity. Review your cart.');
        }
        if ($quote['total'] !== $expectedTotal) {
            fail(409, 'The cart total changed. Review the current price before checkout.');
        }
        foreach ($quote['items'] as $item) {
            $updated = query($db, 'UPDATE offers SET stock = stock - ? WHERE id = ? AND stock >= ?',
                [$item['quantity'], $item['offerId'], $item['quantity']]);
            if ($updated->rowCount() !== 1) {
                fail(409, 'An offer sold out. Review your cart.');
            }
            for ($unit = 0; $unit < $item['quantity']; $unit++) {
                $key = 'DEMO-' . strtoupper(implode('-', str_split(bin2hex(random_bytes(10)), 5)));
                query($db, 'INSERT INTO order_keys VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [id(), $orderId, $item['offerId'], $item['name'], $item['seller'], $item['price'], $key]);
            }
        }
        query($db, 'UPDATE orders SET total = ? WHERE id = ?', [$quote['total'], $orderId]);
        $db->commit();
        return ['orderId' => $orderId, 'replayed' => false];
    } catch (Throwable $error) {
        if ($db->inTransaction()) {
            $db->rollBack();
        }
        throw $error;
    }
}

function orders(PDO $db, string $owner, ?string $orderId = null): array
{
    $sql = 'SELECT id, total, status, created_at FROM orders WHERE account_id = ?';
    $params = [$owner];
    if ($orderId !== null) {
        $sql .= ' AND id = ?';
        $params[] = $orderId;
    }
    $rows = query($db, $sql . ' ORDER BY created_at DESC, id DESC', $params)->fetchAll();
    if ($orderId !== null && !$rows) {
        fail(404, 'Order could not be found.');
    }
    foreach ($rows as &$order) {
        $order['items'] = query($db, 'SELECT product_name, seller_name, unit_price, demo_key
            FROM order_keys WHERE order_id = ? ORDER BY offer_id, id', [$order['id']])->fetchAll();
    }
    return $orderId === null ? $rows : $rows[0];
}
