<?php
declare(strict_types=1);

const PRODUCT_SELECT = 'SELECT p.*, MIN(CASE WHEN o.stock > 0 THEN o.price END) AS price
    FROM products p LEFT JOIN offers o ON o.product_id = p.id';

function bannerContent(PDO $db): array
{
    return query($db, 'SELECT title, subtitle, image, cta, href FROM banners ORDER BY id LIMIT 1')->fetch() ?: [];
}

function marketplaceBenefits(): array
{
    return [
        ['icon' => 'delivery', 'label' => 'Instant demo keys'],
        ['icon' => 'payment', 'label' => 'Simulated checkout'],
        ['icon' => 'platforms', 'label' => 'Offers across platforms'],
    ];
}

function bestSellerContent(PDO $db): array
{
    return [
        'title' => 'Best sellers',
        'subtitle' => 'The games everyone’s playing',
        'products' => query($db, PRODUCT_SELECT . ' GROUP BY p.id HAVING MIN(CASE WHEN o.stock > 0 THEN o.price END) IS NOT NULL
            ORDER BY p.popularity DESC LIMIT 5')->fetchAll(),
    ];
}

function dealContent(PDO $db): array
{
    return [
        'title' => 'Deals worth playing',
        'subtitle' => 'Big games at smaller prices',
        'products' => query($db, 'SELECT * FROM (' . PRODUCT_SELECT . ' GROUP BY p.id) priced
            WHERE price < list_price ORDER BY (1.0 * price / list_price), id LIMIT 5')->fetchAll(),
    ];
}

function searchWords(string $value): array
{
    return preg_split('/[^a-z0-9]+/', strtolower($value), -1, PREG_SPLIT_NO_EMPTY);
}

function searchScore(array $terms, string $title): ?int
{
    $words = searchWords($title);
    $phrase = implode(' ', $words);
    $needle = implode(' ', $terms);
    if ($phrase === $needle) {
        return 0;
    }
    if (str_starts_with($phrase, $needle)) {
        return 1;
    }
    if (str_contains($phrase, $needle)) {
        return 2;
    }
    $score = 3;
    foreach ($terms as $term) {
        $best = 100;
        $tolerance = strlen($term) >= 7 ? 2 : (strlen($term) >= 4 ? 1 : 0);
        foreach ($words as $word) {
            if (str_contains($word, $term)) {
                $best = 0;
                break;
            }
            $distance = levenshtein($term, $word);
            // Adjacent letter swaps count as one typo.
            if ($distance === 2 && strlen($term) === strlen($word)) {
                for ($i = 0; $i < strlen($term) - 1; $i++) {
                    if ($term[$i] !== $word[$i]) {
                        $swap = substr_replace($term, $term[$i + 1] . $term[$i], $i, 2);
                        $distance = $swap === $word ? 1 : $distance;
                        break;
                    }
                }
            }
            if ($distance <= $tolerance) {
                $best = min($best, $distance + 1);
            }
        }
        if ($best === 100) {
            return null;
        }
        $score += $best;
    }
    return $score;
}

function catalog(PDO $db, array $filters): array
{
    $conditions = [];
    $args = [];
    foreach (['platform', 'region'] as $name) {
        if (isset($filters[$name]) && is_string($filters[$name]) && $filters[$name] !== '') {
            $conditions[] = "$name = ?";
            $args[] = substr($filters[$name], 0, 40);
        }
    }
    foreach (['min' => '>=', 'max' => '<='] as $name => $operator) {
        if (isset($filters[$name]) && $filters[$name] !== '') {
            $value = filter_var($filters[$name], FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 10000000]]);
            if ($value === false) {
                fail(422, 'Enter a valid price range.');
            }
            $conditions[] = "price $operator ?";
            $args[] = $value;
        }
    }
    if (($filters['deals'] ?? '') === '1') {
        $conditions[] = 'price < list_price';
    }
    $sql = 'SELECT * FROM (' . PRODUCT_SELECT . ' GROUP BY p.id) priced';
    if ($conditions) {
        $sql .= ' WHERE ' . implode(' AND ', $conditions);
    }
    $rows = query($db, $sql, $args)->fetchAll();
    $text = is_string($filters['q'] ?? null) ? trim(substr($filters['q'], 0, 100)) : '';
    $terms = searchWords($text);
    $matches = [];
    foreach ($rows as $product) {
        $score = $terms ? searchScore($terms, $product['name']) : ($text === '' ? 0 : null);
        if ($score !== null) {
            $product['score'] = $score;
            $matches[] = $product;
        }
    }
    usort($matches, static function (array $a, array $b) use ($filters): int {
        $priceOrder = ($a['price'] === null) <=> ($b['price'] === null);
        $primary = match ($filters['sort'] ?? '') {
            'price-asc' => $priceOrder ?: ($a['price'] <=> $b['price']),
            'price-desc' => $priceOrder ?: ($b['price'] <=> $a['price']),
            default => $a['score'] <=> $b['score'],
        };
        return $primary ?: ($b['popularity'] <=> $a['popularity']) ?: ($a['id'] <=> $b['id']);
    });
    return array_map(static function (array $product): array {
        unset($product['score']);
        return $product;
    }, $matches);
}

function productDetail(PDO $db, string $slug): array
{
    $product = query($db, PRODUCT_SELECT . ' WHERE p.slug = ? GROUP BY p.id', [$slug])->fetch();
    if (!$product) {
        fail(404, 'This game could not be found.');
    }
    $product['offers'] = query($db, 'SELECT o.id, o.price, o.stock, s.name AS seller, s.rating
        FROM offers o JOIN sellers s ON s.id = o.seller_id
        WHERE o.product_id = ? ORDER BY CASE WHEN o.stock > 0 THEN 0 ELSE 1 END, o.price, o.id', [$product['id']])->fetchAll();
    return $product;
}
