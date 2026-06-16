<?php
/**
 * ArtSpace API - Posts/Gallery Endpoints
 * Handles: get all posts, get single post, create post, get user posts
 */

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = isset($_GET['action']) ? $_GET['action'] : '';

if ($method === 'GET' && $action === 'all') {
    handleGetAllPosts($conn);
} elseif ($method === 'GET' && $action === 'single') {
    handleGetSinglePost($conn);
} elseif ($method === 'POST' && $action === 'create') {
    handleCreatePost($conn);
} elseif ($method === 'GET' && $action === 'user') {
    handleGetUserPosts($conn);
} else {
    sendResponse(false, 'Invalid endpoint', null, 404);
}

// ===== GET ALL POSTS (Gallery with pagination) =====
function handleGetAllPosts($conn) {
    $page = isset($_GET['page']) ? (int)$_GET['page'] : 1;
    $limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 15;
    $isPremium = isset($_GET['premium']) ? ($_GET['premium'] === 'true') : null;
    $category = isset($_GET['category']) ? $_GET['category'] : 'all';
    $search = isset($_GET['search']) ? $_GET['search'] : '';
    $offset = ($page - 1) * $limit;
    
    // Build query
    $query = "SELECT p.*, u.username, u.avatar_url FROM posts p 
              JOIN users u ON p.user_id = u.id WHERE 1=1";
    $countQuery = "SELECT COUNT(*) as total FROM posts p JOIN users u ON p.user_id = u.id WHERE 1=1";
    
    if ($isPremium !== null) {
        $premiumCondition = $isPremium ? "1" : "0";
        $query .= " AND p.is_premium = $premiumCondition";
        $countQuery .= " AND p.is_premium = $premiumCondition";
    }
    
    if ($category !== 'all') {
        $categorySafe = $conn->real_escape_string($category);
        $query .= " AND p.category = '$categorySafe'";
        $countQuery .= " AND p.category = '$categorySafe'";
    }
    
    if ($search !== '') {
        $searchSafe = $conn->real_escape_string($search);
        $searchCondition = " AND (p.title LIKE '%$searchSafe%' OR p.description LIKE '%$searchSafe%' OR p.category LIKE '%$searchSafe%' OR u.username LIKE '%$searchSafe%')";
        $query .= $searchCondition;
        $countQuery .= $searchCondition;
    }
    
    $query .= " ORDER BY p.created_at DESC LIMIT $limit OFFSET $offset";
    
    // Get posts
    $result = $conn->query($query);
    $posts = [];
    
    while ($row = $result->fetch_assoc()) {
        $posts[] = [
            'id' => $row['id'],
            'title' => $row['title'],
            'url' => $row['image_url'],
            'author' => $row['username'],
            'authorAvatar' => $row['avatar_url'],
            'description' => $row['description'],
            'category' => $row['category'],
            'price' => $row['price'],
            'isPremium' => (bool)$row['is_premium'],
            'likesCount' => $row['likes_count'],
            'viewsCount' => $row['views_count']
        ];
    }
    
    // Get total count
    $countResult = $conn->query($countQuery);
    $countRow = $countResult->fetch_assoc();
    $total = $countRow['total'];
    
    sendResponse(true, 'Posts fetched', [
        'posts' => $posts,
        'pagination' => [
            'page' => $page,
            'limit' => $limit,
            'total' => $total,
            'pages' => ceil($total / $limit)
        ]
    ]);
}

// ===== GET SINGLE POST =====
function handleGetSinglePost($conn) {
    if (!isset($_GET['id'])) {
        sendResponse(false, 'Post ID required', null, 400);
    }
    
    $postId = (int)$_GET['id'];
    $token = getAuthToken();
    $userId = null;
    
    if ($token) {
        $userData = verifyToken($token);
        if ($userData) {
            $userId = $userData['id'];
        }
    }
    
    $stmt = $conn->prepare("SELECT p.*, u.username, u.avatar_url, u.id as user_id FROM posts p 
                            JOIN users u ON p.user_id = u.id WHERE p.id = ?");
    $stmt->bind_param("i", $postId);
    $stmt->execute();
    $result = $stmt->get_result();
    
    if ($result->num_rows === 0) {
        sendResponse(false, 'Post not found', null, 404);
    }
    
    $post = $result->fetch_assoc();
    
    // Check if user purchased
    $isPurchased = false;
    if ($userId) {
        $stmt = $conn->prepare("SELECT id FROM purchases WHERE user_id = ? AND post_id = ?");
        $stmt->bind_param("ii", $userId, $postId);
        $stmt->execute();
        $purchaseResult = $stmt->get_result();
        $isPurchased = $purchaseResult->num_rows > 0;
    }
    
    sendResponse(true, 'Post fetched', [
        'post' => [
            'id' => $post['id'],
            'title' => $post['title'],
            'url' => $post['image_url'],
            'author' => $post['username'],
            'authorId' => $post['user_id'],
            'authorAvatar' => $post['avatar_url'],
            'description' => $post['description'],
            'category' => $post['category'],
            'price' => $post['price'],
            'isPremium' => (bool)$post['is_premium'],
            'likesCount' => $post['likes_count'],
            'viewsCount' => $post['views_count'],
            'createdAt' => $post['created_at'],
            'isPurchased' => $isPurchased
        ]
    ]);
}

// ===== CREATE POST (Upload Artwork) =====
function handleCreatePost($conn) {
    $token = getAuthToken();
    
    if (!$token) {
        sendResponse(false, 'Access token required', null, 401);
    }
    
    $userData = verifyToken($token);
    if (!$userData) {
        sendResponse(false, 'Invalid or expired token', null, 403);
    }
    
    $data = json_decode(file_get_contents("php://input"), true);
    
    if (!isset($data['title']) || !isset($data['imageBase64'])) {
        sendResponse(false, 'Title and image required', null, 400);
    }
    
    $title = trim($data['title']);
    $imageBase64 = $data['imageBase64'];
    $description = isset($data['description']) ? trim($data['description']) : null;
    $category = isset($data['category']) ? trim($data['category']) : 'other';
    $isPremium = isset($data['isPremium']) ? (bool)$data['isPremium'] : false;
    $price = isset($data['price']) ? (int)$data['price'] : 0;
    
    if ($isPremium && $price < 1) {
        sendResponse(false, 'Price required for premium artwork', null, 400);
    }
    
    // Create uploads directory if it doesn't exist
    $uploadDir = __DIR__ . '/../uploads/';
    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0755, true);
    }
    
    // Decode and save the image
    if (preg_match('/^data:image\/(\w+);base64,/', $imageBase64, $matches)) {
        $imageType = $matches[1];
        $imageData = base64_decode(preg_replace('/^data:image\/\w+;base64,/', '', $imageBase64));
        
        if ($imageData === false) {
            sendResponse(false, 'Invalid image data', null, 400);
        }
        
        // Generate unique filename
        $fileName = 'art_' . time() . '_' . uniqid() . '.' . $imageType;
        $filePath = $uploadDir . $fileName;
        
        if (!file_put_contents($filePath, $imageData)) {
            sendResponse(false, 'Failed to save image', null, 500);
        }
        
        // Store relative path in database
        $imageUrl = '/Virtual_Art_gallery/uploads/' . $fileName;
    } else {
        sendResponse(false, 'Invalid image format', null, 400);
    }
    
    $stmt = $conn->prepare("INSERT INTO posts (user_id, title, description, category, image_url, is_premium, price) VALUES (?, ?, ?, ?, ?, ?, ?)");
    $stmt->bind_param("issssii", $userData['id'], $title, $description, $category, $imageUrl, $isPremium, $price);
    
    if (!$stmt) {
        sendResponse(false, 'Database prepare error: ' . $conn->error, null, 500);
    }
    
    if ($stmt->execute()) {
        $postId = $conn->insert_id;
        sendResponse(true, 'Post created successfully', [
            'post' => [
                'id' => $postId,
                'title' => $title,
                'description' => $description,
                'category' => $category,
                'imageUrl' => $imageUrl,
                'isPremium' => $isPremium,
                'price' => $price
            ]
        ], 201);
    } else {
        sendResponse(false, 'Failed to create post: ' . $stmt->error, null, 500);
    }
}

// ===== GET USER'S POSTS =====
function handleGetUserPosts($conn) {
    if (!isset($_GET['userId'])) {
        sendResponse(false, 'User ID required', null, 400);
    }
    
    $userId = (int)$_GET['userId'];
    
    $stmt = $conn->prepare("SELECT id, title, image_url, price, is_premium, likes_count, created_at FROM posts WHERE user_id = ? ORDER BY created_at DESC");
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $result = $stmt->get_result();
    
    $posts = [];
    while ($row = $result->fetch_assoc()) {
        $posts[] = [
            'id' => $row['id'],
            'title' => $row['title'],
            'url' => $row['image_url'],
            'price' => $row['price'],
            'isPremium' => (bool)$row['is_premium'],
            'likesCount' => $row['likes_count'],
            'createdAt' => $row['created_at']
        ];
    }
    
    sendResponse(true, 'User posts fetched', [
        'posts' => $posts
    ]);
}
?>
