<?php
/**
 * ArtSpace API - Follows Endpoints
 * Handles: toggle follow, check if following, get followers
 */

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = isset($_GET['action']) ? $_GET['action'] : '';

if ($method === 'POST' && $action === 'toggle') {
    handleToggleFollow($conn);
} elseif ($method === 'GET' && $action === 'check') {
    handleCheckFollow($conn);
} elseif ($method === 'GET' && $action === 'list') {
    handleGetFollows($conn);
} else {
    sendResponse(false, 'Invalid endpoint', null, 404);
}

// ===== TOGGLE FOLLOW =====
function handleToggleFollow($conn) {
    $token = getAuthToken();
    
    if (!$token) {
        sendResponse(false, 'Access token required', null, 401);
    }
    
    $userData = verifyToken($token);
    if (!$userData) {
        sendResponse(false, 'Invalid or expired token', null, 403);
    }
    
    $data = json_decode(file_get_contents("php://input"), true);
    
    if (!isset($data['followingId'])) {
        sendResponse(false, 'Following ID required', null, 400);
    }
    
    $followerId = $userData['id'];
    $followingId = (int)$data['followingId'];
    
    // Can't follow yourself
    if ($followerId === $followingId) {
        sendResponse(false, 'Cannot follow yourself', null, 400);
    }
    
    // Check if follow exists
    $stmt = $conn->prepare("SELECT id FROM follows WHERE follower_id = ? AND following_id = ?");
    $stmt->bind_param("ii", $followerId, $followingId);
    $stmt->execute();
    $result = $stmt->get_result();
    
    $isFollowing = false;
    
    if ($result->num_rows > 0) {
        // Unfollow
        $stmt = $conn->prepare("DELETE FROM follows WHERE follower_id = ? AND following_id = ?");
        $stmt->bind_param("ii", $followerId, $followingId);
        $stmt->execute();
        
        // Update counts
        $stmt = $conn->prepare("UPDATE users SET followers_count = followers_count - 1 WHERE id = ?");
        $stmt->bind_param("i", $followingId);
        $stmt->execute();
        
        $stmt = $conn->prepare("UPDATE users SET following_count = following_count - 1 WHERE id = ?");
        $stmt->bind_param("i", $followerId);
        $stmt->execute();
        
        $isFollowing = false;
    } else {
        // Follow
        $stmt = $conn->prepare("INSERT INTO follows (follower_id, following_id) VALUES (?, ?)");
        $stmt->bind_param("ii", $followerId, $followingId);
        $stmt->execute();
        
        // Update counts
        $stmt = $conn->prepare("UPDATE users SET followers_count = followers_count + 1 WHERE id = ?");
        $stmt->bind_param("i", $followingId);
        $stmt->execute();
        
        $stmt = $conn->prepare("UPDATE users SET following_count = following_count + 1 WHERE id = ?");
        $stmt->bind_param("i", $followerId);
        $stmt->execute();
        
        $isFollowing = true;
        
        // Notify the followed user
        $actionType = 'follow';
        $stmtNotify = $conn->prepare("INSERT INTO notifications (user_id, actor_id, action_type) VALUES (?, ?, ?)");
        $stmtNotify->bind_param("iis", $followingId, $followerId, $actionType);
        $stmtNotify->execute();
    }
    
    sendResponse(true, $isFollowing ? 'Following' : 'Unfollowed', [
        'isFollowing' => $isFollowing
    ]);
}

// ===== CHECK IF FOLLOWING =====
function handleCheckFollow($conn) {
    $token = getAuthToken();
    
    if (!$token) {
        sendResponse(false, 'Access token required', null, 401);
    }
    
    $userData = verifyToken($token);
    if (!$userData) {
        sendResponse(false, 'Invalid or expired token', null, 403);
    }
    
    if (!isset($_GET['followingId'])) {
        sendResponse(false, 'Following ID required', null, 400);
    }
    
    $followerId = $userData['id'];
    $followingId = (int)$_GET['followingId'];
    
    $stmt = $conn->prepare("SELECT id FROM follows WHERE follower_id = ? AND following_id = ?");
    $stmt->bind_param("ii", $followerId, $followingId);
    $stmt->execute();
    $result = $stmt->get_result();
    
    sendResponse(true, 'Check complete', [
        'isFollowing' => $result->num_rows > 0
    ]);
}

// ===== GET USER'S FOLLOWERS (Optional) =====
function handleGetFollows($conn) {
    if (!isset($_GET['userId'])) {
        sendResponse(false, 'User ID required', null, 400);
    }
    
    $userId = (int)$_GET['userId'];
    $type = isset($_GET['type']) ? $_GET['type'] : 'followers'; // followers or following
    
    if ($type === 'followers') {
        $stmt = $conn->prepare("SELECT u.id, u.username, u.avatar_url FROM follows f 
                                JOIN users u ON f.follower_id = u.id 
                                WHERE f.following_id = ? 
                                ORDER BY f.created_at DESC");
    } else {
        $stmt = $conn->prepare("SELECT u.id, u.username, u.avatar_url FROM follows f 
                                JOIN users u ON f.following_id = u.id 
                                WHERE f.follower_id = ? 
                                ORDER BY f.created_at DESC");
    }
    
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $result = $stmt->get_result();
    
    $users = [];
    while ($row = $result->fetch_assoc()) {
        $users[] = [
            'id' => $row['id'],
            'username' => $row['username'],
            'avatar' => $row['avatar_url']
        ];
    }
    
    sendResponse(true, 'Follows list fetched', [
        'users' => $users
    ]);
}
?>
