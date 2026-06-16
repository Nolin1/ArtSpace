<?php
/**
 * ArtSpace API - Users Endpoints
 * Handles: get user profile, update profile
 */

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = isset($_GET['action']) ? $_GET['action'] : '';

if ($method === 'GET' && $action === 'profile') {
    handleGetUserProfile($conn);
} elseif ($method === 'GET' && $action === 'profile_by_username') {
    handleGetUserProfileByUsername($conn);
} elseif ($method === 'POST' && $action === 'update') {
    handleUpdateProfile($conn);
} else {
    sendResponse(false, 'Invalid endpoint', null, 404);
}

// ===== GET USER PROFILE =====
function handleGetUserProfile($conn) {
    if (!isset($_GET['userId'])) {
        sendResponse(false, 'User ID required', null, 400);
    }
    
    $userId = (int)$_GET['userId'];
    
    $stmt = $conn->prepare("SELECT id, username, bio, avatar_url, followers_count, following_count, views_count, downloads_count FROM users WHERE id = ?");
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $result = $stmt->get_result();
    
    if ($result->num_rows === 0) {
        sendResponse(false, 'User not found', null, 404);
    }
    
    $user = $result->fetch_assoc();
    
    // Get post count
    $stmt = $conn->prepare("SELECT COUNT(*) as count FROM posts WHERE user_id = ?");
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $countResult = $stmt->get_result();
    $countRow = $countResult->fetch_assoc();
    $postCount = $countRow['count'];
    
    // Get total likes on all user's posts
    $stmt = $conn->prepare("SELECT SUM(likes_count) as total_likes FROM posts WHERE user_id = ?");
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $likesResult = $stmt->get_result();
    $likesRow = $likesResult->fetch_assoc();
    $totalLikes = $likesRow['total_likes'] ?? 0;
    
    sendResponse(true, 'User profile fetched', [
        'user' => [
            'id' => $user['id'],
            'username' => $user['username'],
            'bio' => $user['bio'],
            'avatar' => $user['avatar_url'],
            'followers' => $user['followers_count'],
            'following' => $user['following_count'],
            'views' => $user['views_count'],
            'downloads' => $user['downloads_count'],
            'likes' => (int)$totalLikes,
            'posts' => $postCount
        ]
    ]);
}

// ===== UPDATE USER PROFILE =====
function handleUpdateProfile($conn) {
    $token = getAuthToken();
    
    if (!$token) {
        sendResponse(false, 'Access token required', null, 401);
    }
    
    $userData = verifyToken($token);
    if (!$userData) {
        sendResponse(false, 'Invalid or expired token', null, 403);
    }
    
    $data = json_decode(file_get_contents("php://input"), true);
    $userId = $userData['id'];
    
    // Prepare update query
    $updates = [];
    $params = [];
    $types = '';
    
    if (isset($data['username'])) {
        $username = trim($data['username']);
        // Check if username is already taken (and not by this user)
        $stmt = $conn->prepare("SELECT id FROM users WHERE username = ? AND id != ?");
        $stmt->bind_param("si", $username, $userId);
        $stmt->execute();
        $result = $stmt->get_result();
        
        if ($result->num_rows > 0) {
            sendResponse(false, 'Username already taken', null, 409);
        }
        
        $updates[] = 'username = ?';
        $params[] = $username;
        $types .= 's';
    }
    
    if (isset($data['email'])) {
        $email = trim($data['email']);
        $updates[] = 'email = ?';
        $params[] = $email;
        $types .= 's';
    }
    
    if (isset($data['bio'])) {
        $bio = trim($data['bio']);
        $updates[] = 'bio = ?';
        $params[] = $bio;
        $types .= 's';
    }
    
    if (isset($data['avatar'])) {
        $avatar = trim($data['avatar']);
        $updates[] = 'avatar_url = ?';
        $params[] = $avatar;
        $types .= 's';
    }
    
    if (empty($updates)) {
        sendResponse(false, 'No data to update', null, 400);
    }
    
    $params[] = $userId;
    $types .= 'i';
    
    $query = "UPDATE users SET " . implode(', ', $updates) . " WHERE id = ?";
    
    $stmt = $conn->prepare($query);
    $stmt->bind_param($types, ...$params);
    
    if ($stmt->execute()) {
        // Fetch updated user
        $stmt = $conn->prepare("SELECT id, username, email, bio, avatar_url, followers_count, following_count, downloads_count FROM users WHERE id = ?");
        $stmt->bind_param("i", $userId);
        $stmt->execute();
        $result = $stmt->get_result();
        $user = $result->fetch_assoc();
        
        sendResponse(true, 'Profile updated successfully', [
            'user' => [
                'id' => $user['id'],
                'username' => $user['username'],
                'email' => $user['email'],
                'bio' => $user['bio'],
                'avatar' => $user['avatar_url'],
                'followers' => $user['followers_count'],
                'following' => $user['following_count'],
                'downloads' => $user['downloads_count']
            ]
        ]);
    } else {
        sendResponse(false, 'Failed to update profile', null, 500);
    }
}

// ===== GET USER PROFILE BY USERNAME =====
function handleGetUserProfileByUsername($conn) {
    if (!isset($_GET['username'])) {
        sendResponse(false, 'Username required', null, 400);
    }
    
    $username = trim($_GET['username']);
    
    $stmt = $conn->prepare("SELECT id, username, bio, avatar_url, followers_count, following_count, views_count, downloads_count FROM users WHERE username = ?");
    $stmt->bind_param("s", $username);
    $stmt->execute();
    $result = $stmt->get_result();
    
    if ($result->num_rows === 0) {
        sendResponse(false, 'User not found', null, 404);
    }
    
    $user = $result->fetch_assoc();
    $userId = $user['id'];
    
    // Get post count
    $stmt = $conn->prepare("SELECT COUNT(*) as count FROM posts WHERE user_id = ?");
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $countResult = $stmt->get_result();
    $countRow = $countResult->fetch_assoc();
    $postCount = $countRow['count'];
    
    // Get total likes
    $stmt = $conn->prepare("SELECT SUM(likes_count) as total_likes FROM posts WHERE user_id = ?");
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $likesResult = $stmt->get_result();
    $likesRow = $likesResult->fetch_assoc();
    $totalLikes = $likesRow['total_likes'] ?? 0;
    
    sendResponse(true, 'User profile fetched', [
        'user' => [
            'id' => $user['id'],
            'username' => $user['username'],
            'bio' => $user['bio'],
            'avatar' => $user['avatar_url'],
            'followers' => $user['followers_count'],
            'following' => $user['following_count'],
            'views' => $user['views_count'],
            'downloads' => $user['downloads_count'],
            'likes' => (int)$totalLikes,
            'posts' => $postCount
        ]
    ]);
}
?>
