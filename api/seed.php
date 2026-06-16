<?php
/**
 * ArtSpace API - Database Seeder
 * Run this script ONCE to populate the database with demo users and artworks.
 * It will download a few images to your local 'uploads' folder and save them in the DB.
 */

require_once 'config.php';

// Ensure uploads directory exists
$uploadDir = __DIR__ . '/../uploads/';
if (!is_dir($uploadDir)) {
    mkdir($uploadDir, 0755, true);
}

// 1. Create Demo Users
$users = [
    [
        'firstname' => 'Alice',
        'lastname' => 'Painter',
        'username' => 'alice_art',
        'email' => 'alice@example.com',
        'password_hash' => password_hash('Password123!', PASSWORD_BCRYPT),
        'avatar_url' => '/Virtual_Art_gallery/image/default-avatar.svg',
        'bio' => 'Lover of colors and shapes.'
    ],
    [
        'firstname' => 'Bob',
        'lastname' => 'Creator',
        'username' => 'bob_3d',
        'email' => 'bob@example.com',
        'password_hash' => password_hash('Password123!', PASSWORD_BCRYPT),
        'avatar_url' => '/Virtual_Art_gallery/image/default-avatar.svg',
        'bio' => '3D Artist and digital sculptor.'
    ]
];

$userIds = [];
foreach ($users as $u) {
    // Check if exists
    $stmt = $conn->prepare("SELECT id FROM users WHERE username = ?");
    $stmt->bind_param("s", $u['username']);
    $stmt->execute();
    $res = $stmt->get_result();
    if ($res->num_rows > 0) {
        $userIds[] = $res->fetch_assoc()['id'];
        continue;
    }

    $stmt = $conn->prepare("INSERT INTO users (firstname, lastname, username, email, password_hash, avatar_url, bio) VALUES (?, ?, ?, ?, ?, ?, ?)");
    $stmt->bind_param("sssssss", $u['firstname'], $u['lastname'], $u['username'], $u['email'], $u['password_hash'], $u['avatar_url'], $u['bio']);
    $stmt->execute();
    $userIds[] = $conn->insert_id;
}

// 2. Download Demo Artworks and Insert Posts
echo "Seeding users completed. Starting artwork downloads (this may take a moment)...\n<br>";

// Only seed if posts table is empty or small
$res = $conn->query("SELECT COUNT(*) as cnt FROM posts");
$count = $res->fetch_assoc()['cnt'];

if ($count < 5) {
    $demoImages = [
        ['title' => 'Neon Dreams', 'category' => 'paint', 'description' => 'A vibrant splash of neon colors on a digital canvas.', 'is_premium' => false, 'price' => 0],
        ['title' => 'Abstract Waves', 'category' => 'texture', 'description' => 'Smooth, flowing abstract lines forming wave-like textures.', 'is_premium' => true, 'price' => 350],
        ['title' => 'Forest Sketch', 'category' => 'sketch', 'description' => 'A rough, beautiful pencil sketch of a dense forest.', 'is_premium' => false, 'price' => 0],
        ['title' => 'Cyber City', 'category' => '3d', 'description' => 'High-resolution 3D render of a futuristic cyberpunk city.', 'is_premium' => true, 'price' => 500],
        ['title' => 'Minimalist Texture', 'category' => 'texture', 'description' => 'A simple, clean minimalist texture for backgrounds.', 'is_premium' => false, 'price' => 0]
    ];

    foreach ($demoImages as $index => $imgData) {
        // Download a random image from picsum for demo purposes
        $imageData = @file_get_contents('https://picsum.photos/600/800?random=' . rand(1, 1000));
        
        if ($imageData) {
            $fileName = 'demo_art_' . time() . '_' . $index . '.jpg';
            $filePath = $uploadDir . $fileName;
            file_put_contents($filePath, $imageData);
            
            $imageUrl = '/Virtual_Art_gallery/uploads/' . $fileName;
            $userId = $userIds[$index % count($userIds)];
            
            $stmt = $conn->prepare("INSERT INTO posts (user_id, title, description, category, image_url, is_premium, price) VALUES (?, ?, ?, ?, ?, ?, ?)");
            $isPrem = $imgData['is_premium'] ? 1 : 0;
            $stmt->bind_param("issssii", $userId, $imgData['title'], $imgData['description'], $imgData['category'], $imageUrl, $isPrem, $imgData['price']);
            $stmt->execute();
            echo "Added post: {$imgData['title']}\n<br>";
        } else {
            echo "Failed to download image for {$imgData['title']}\n<br>";
        }
    }
} else {
    echo "Posts already exist. Skipping artwork seed.\n<br>";
}

echo "<h3>Database Seed Completed Successfully!</h3>";
echo "<a href='/Virtual_Art_gallery/index.html'>Go back to the Gallery</a>";
?>
