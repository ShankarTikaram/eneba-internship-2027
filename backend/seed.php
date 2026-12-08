<?php
declare(strict_types=1);
require_once __DIR__ . '/db.php';

$products = [
    ['cyberpunk-2077', 'Cyberpunk 2077', 'GOG', 'Global', 'RPG', 1091500, 5999, 2499, 100, 'Build your legend as a mercenary in Night City, a neon-lit metropolis where every upgrade comes with a choice.'],
    ['elden-ring', 'Elden Ring', 'Steam', 'Global', 'RPG', 1245620, 5999, 3299, 99, 'Cross the Lands Between, uncover forgotten legends and challenge the demigods in a vast dark fantasy world.'],
    ['red-dead-redemption-2', 'Red Dead Redemption 2', 'Rockstar', 'Europe', 'Adventure', 1174180, 5999, 1899, 98, 'Ride with Arthur Morgan and the Van der Linde gang across a changing American frontier.'],
    ['baldurs-gate-3', "Baldur’s Gate 3", 'Steam', 'Global', 'RPG', 1086940, 5999, 4499, 97, 'Assemble a party and shape a Dungeons & Dragons story through turn-based combat, exploration and consequential choices.'],
    ['hades', 'Hades', 'Steam', 'Global', 'Action', 1145360, 2499, 899, 96, 'Defy the god of the dead and fight your way out of the Underworld with powers from Olympus.'],
    ['forza-horizon-5', 'Forza Horizon 5', 'Xbox', 'Europe', 'Racing', 1551360, 5999, 2799, 92, 'Explore a vibrant open-world Mexico behind the wheel of hundreds of cars.'],
    ['hogwarts-legacy', 'Hogwarts Legacy', 'Steam', 'Global', 'Adventure', 990080, 5999, 1499, 91, 'Create a student and explore the halls, grounds and secrets of a nineteenth-century Hogwarts.'],
    ['the-witcher-3', 'The Witcher 3: Wild Hunt', 'GOG', 'Global', 'RPG', 292030, 3999, 749, 90, 'Track the Child of Prophecy as monster hunter Geralt in a sprawling world of war, magic and difficult choices.'],
    ['stardew-valley', 'Stardew Valley', 'Steam', 'Global', 'Simulation', 413150, 1399, 1099, 89, 'Restore a family farm, befriend your neighbors and discover the secrets of Pelican Town at your own pace.'],
    ['hollow-knight', 'Hollow Knight', 'Steam', 'Global', 'Action', 367520, 1499, 649, 88, 'Venture beneath Dirtmouth and explore the interconnected ruins of Hallownest.'],
    ['portal-2', 'Portal 2', 'Steam', 'Global', 'Puzzle', 620, 999, 229, 87, 'Solve physics puzzles with portals in the strange and often hilarious Aperture Science laboratories.'],
    ['dead-cells', 'Dead Cells', 'Steam', 'Europe', 'Action', 588650, 2499, 999, 86, 'Learn enemy patterns and assemble a new build on each run through a changing castle.'],
    ['disco-elysium', 'Disco Elysium: The Final Cut', 'GOG', 'Global', 'RPG', 632470, 3999, 699, 84, 'Investigate a killing in Revachol as a detective whose own thoughts can change the course of the case.'],
    ['celeste', 'Celeste', 'Steam', 'Global', 'Platformer', 504230, 1999, 499, 83, 'Help Madeline climb a mountain in a precision platformer with hundreds of handcrafted challenges.'],
    ['terraria', 'Terraria', 'Steam', 'Global', 'Sandbox', 105600, 999, 599, 82, 'Dig, build and fight through procedurally generated worlds packed with treasures and bosses.'],
    ['slay-the-spire', 'Slay the Spire', 'Steam', 'Global', 'Strategy', 646570, 2299, 799, 81, 'Craft a deck on each ascent and make the most of relics, cards and branching paths.'],
    ['it-takes-two', 'It Takes Two', 'EA App', 'Europe', 'Co-op', 1426210, 3999, 1299, 80, 'Team up for a two-player adventure packed with playful puzzles and changing mechanics.'],
    ['sea-of-thieves', 'Sea of Thieves', 'Xbox', 'Global', 'Adventure', 1172620, 3999, 1799, 79, 'Sail solo or with a crew, hunt for treasure and make your own stories on the open sea.'],
    ['no-mans-sky', 'No Man’s Sky', 'Steam', 'Global', 'Sandbox', 275850, 5899, 2499, 78, 'Explore worlds across a huge universe, build bases and chart your own route between the stars.'],
    ['control', 'Control Ultimate Edition', 'GOG', 'Europe', 'Action', 870780, 3999, 899, 77, 'Wield supernatural powers as you investigate a secretive agency’s shifting headquarters.'],
    ['resident-evil-4', 'Resident Evil 4', 'Steam', 'Europe', 'Horror', 2050650, 3999, 2799, 76, 'Join Leon Kennedy on a rescue mission in a remote village in this reimagined survival horror adventure.'],
    ['deep-rock-galactic', 'Deep Rock Galactic', 'Steam', 'Global', 'Co-op', 548430, 2999, 1099, 75, 'Mine valuable resources and survive alien swarms as a crew of space dwarves.'],
    ['cities-skylines', 'Cities: Skylines', 'Steam', 'Europe', 'Simulation', 255710, 2799, 849, 74, 'Plan a city and manage its roads, public services, neighborhoods and transport network.'],
    ['ori-will-of-the-wisps', 'Ori and the Will of the Wisps', 'Xbox', 'Global', 'Platformer', 1057090, 2999, 819, 73, 'Explore an illustrated woodland and master new abilities in a platforming adventure.'],
];

try {
    $db = db();
    $db->beginTransaction();
    if ($db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'pgsql') {
        $db->exec("SELECT pg_advisory_xact_lock(29388131)");
        $db->exec('CREATE SCHEMA IF NOT EXISTS checkpoint');
    }
    $db->exec(file_get_contents(__DIR__ . '/schema.sql'));
    foreach ([[1, 'PixelVault', 99], [2, 'GameHarbor', 98], [3, 'KeyOrbit', 97], [4, 'NextLevel Keys', 96]] as $seller) {
        query($db, 'INSERT INTO sellers VALUES (?, ?, ?) ON CONFLICT (id) DO NOTHING', $seller);
    }
    foreach ($products as $index => [$slug, $name, $platform, $region, $genre, $app, $list, $price, $popularity, $description]) {
        $productId = $index + 1;
        query($db, 'INSERT INTO products VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
            [$productId, $slug, $name, $platform, $region, $genre, $description, "/art/$app.jpg", $list, $popularity]);
        for ($offset = 0; $offset < 3; $offset++) {
            $sellerId = ($index + $offset) % 4 + 1;
            query($db, 'INSERT INTO offers VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
                [$productId * 10 + $offset, $productId, $sellerId, $price + $offset * (150 + $index * 5), 28 - $offset * 6]);
        }
    }
    query($db, 'INSERT INTO banners VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
        [1, 'Night City is calling.', 'Step into Cyberpunk 2077 and find your next adventure at a price worth playing for.', '/art/hero.jpg', 'Explore Cyberpunk 2077', '/product/cyberpunk-2077']);
    $db->commit();
    echo "Catalog initialized.\n";
} catch (Throwable $error) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    if (getenv('APP_ENV') !== 'production') {
        throw $error;
    }
    $message = $error instanceof DatabaseConfigurationError
        ? $error->getMessage()
        : 'Database initialization failed. Check the PostgreSQL connection, SSL settings and checkpoint schema permissions.';
    fwrite(STDERR, $message . PHP_EOL);
    exit(1);
}
