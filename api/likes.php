<?php
/**
 * ArtSpace API - Likes Endpoints
 * Handles: toggle like, get user's liked posts, check if post is liked
 */

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = isset($_GET['action']) ? $_GET['action'] : '';

if ($method === 'POST' && $action === 'toggle') {
    handleToggleLike($conn);
} elseif ($method === 'GET' && $action === 'user') {
    handleGetUserLikes($conn);
} elseif ($method === 'GET' && $action === 'check') {
    handleCheckLike($conn);
} else {
    sendResponse(false, 'Invalid endpoint', null, 404);
}

// ===== TOGGLE LIKE =====
function handleToggleLike($conn) {
    $token = getAuthToken();
    
    if (!$token) {
        sendResponse(false, 'Access token required', null, 401);
    }
    
    $userData = verifyToken($token);
    if (!$userData) {
        sendResponse(false, 'Invalid or expired token', null, 403);
    }
    
    $data = json_decode(file_get_contents("php://input"), true);
    
    if (!isset($data['postId'])) {
        sendResponse(false, 'Post ID required', null, 400);
    }
    
    $postId = (int)$data['postId'];
    $userId = $userData['id'];
    
    // Check if post exists
    $stmt = $conn->prepare("SELECT id, user_id FROM posts WHERE id = ?");
    $stmt->bind_param("i", $postId);
    $stmt->execute();
    $result = $stmt->get_result();
    
    if ($result->num_rows === 0) {
        sendResponse(false, 'Post not found', null, 404);
    }
    
    $post = $result->fetch_assoc();
    $postOwnerId = $post['user_id'];
    
    // Check if like exists
    $stmt = $conn->prepare("SELECT id FROM likes WHERE user_id = ? AND post_id = ?");
    $stmt->bind_param("ii", $userId, $postId);
    $stmt->execute();
    $likeResult = $stmt->get_result();
    
    $isLiked = false;
    
    if ($likeResult->num_rows > 0) {
        // Unlike
        $stmt = $conn->prepare("DELETE FROM likes WHERE user_id = ? AND post_id = ?");
        $stmt->bind_param("ii", $userId, $postId);
        $stmt->execute();
        $isLiked = false;
    } else {
        // Like
        $stmt = $conn->prepare("INSERT INTO likes (user_id, post_id) VALUES (?, ?)");
        $stmt->bind_param("ii", $userId, $postId);
        $stmt->execute();
        $isLiked = true;
        
        // Notify the post owner if it's not their own post
        if ($userId !== $postOwnerId) {
            $actionType = 'like';
            $stmtNotify = $conn->prepare("INSERT INTO notifications (user_id, actor_id, action_type, post_id) VALUES (?, ?, ?, ?)");
            $stmtNotify->bind_param("iisi", $postOwnerId, $userId, $actionType, $postId);
            $stmtNotify->execute();
        }
    }
    
    // Update likes count
    $stmt = $conn->prepare("SELECT COUNT(*) as count FROM likes WHERE post_id = ?");
    $stmt->bind_param("i", $postId);
    $stmt->execute();
    $countResult = $stmt->get_result();
    $countRow = $countResult->fetch_assoc();
    $likesCount = $countRow['count'];
    
    $stmt = $conn->prepare("UPDATE posts SET likes_count = ? WHERE id = ?");
    $stmt->bind_param("ii", $likesCount, $postId);
    $stmt->execute();
    
    sendResponse(true, $isLiked ? 'Liked' : 'Unliked', [
        'isLiked' => $isLiked,
        'likesCount' => $likesCount
    ]);
}

// ===== GET USER'S LIKED POSTS =====
function handleGetUserLikes($conn) {
    if (!isset($_GET['userId'])) {
        sendResponse(false, 'User ID required', null, 400);
    }
    
    $userId = (int)$_GET['userId'];
    
    $stmt = $conn->prepare("SELECT p.id, p.title, p.image_url, p.price, p.is_premium, p.likes_count, u.username, u.avatar_url 
                            FROM likes l 
                            JOIN posts p ON l.post_id = p.id 
                            JOIN users u ON p.user_id = u.id 
                            WHERE l.user_id = ? 
                            ORDER BY l.created_at DESC");
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $result = $stmt->get_result();
    
    $posts = [];
    while ($row = $result->fetch_assoc()) {
        $posts[] = [
            'id' => $row['id'],
            'title' => $row['title'],
            'url' => $row['image_url'],
            'author' => $row['username'],
            'authorAvatar' => $row['avatar_url'],
            'price' => $row['price'],
            'isPremium' => (bool)$row['is_premium'],
            'likesCount' => $row['likes_count']
        ];
    }
    
    sendResponse(true, 'Liked posts fetched', [
        'posts' => $posts
    ]);
}

// ===== CHECK IF POST IS LIKED =====
function handleCheckLike($conn) {
    $token = getAuthToken();
    
    if (!$token) {
        sendResponse(false, 'Access token required', null, 401);
    }
    
    $userData = verifyToken($token);
    if (!$userData) {
        sendResponse(false, 'Invalid or expired token', null, 403);
    }
    
    if (!isset($_GET['postId'])) {
        sendResponse(false, 'Post ID required', null, 400);
    }
    
    $postId = (int)$_GET['postId'];
    $userId = $userData['id'];
    
    $stmt = $conn->prepare("SELECT id FROM likes WHERE user_id = ? AND post_id = ?");
    $stmt->bind_param("ii", $userId, $postId);
    $stmt->execute();
    $result = $stmt->get_result();
    
    sendResponse(true, 'Like check complete', [
        'isLiked' => $result->num_rows > 0
    ]);
}
?>
