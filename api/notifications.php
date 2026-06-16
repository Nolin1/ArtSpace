<?php
/**
 * ArtSpace API - Notifications Endpoints
 * Handles: get notifications, mark as read
 */

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = isset($_GET['action']) ? $_GET['action'] : '';

if ($method === 'GET' && $action === 'list') {
    handleGetNotifications($conn);
} elseif ($method === 'POST' && $action === 'mark_read') {
    handleMarkRead($conn);
} else {
    sendResponse(false, 'Invalid endpoint', null, 404);
}

// ===== GET NOTIFICATIONS =====
function handleGetNotifications($conn) {
    $token = getAuthToken();
    
    if (!$token) {
        sendResponse(false, 'Access token required', null, 401);
    }
    
    $userData = verifyToken($token);
    if (!$userData) {
        sendResponse(false, 'Invalid or expired token', null, 403);
    }
    
    $userId = $userData['id'];
    
    // Fetch notifications joined with actor (user who performed action) and optionally post
    $query = "
        SELECT n.id, n.action_type, n.is_read, n.created_at, n.post_id,
               u.username as actor_name, u.avatar_url as actor_avatar,
               p.title as post_title
        FROM notifications n
        JOIN users u ON n.actor_id = u.id
        LEFT JOIN posts p ON n.post_id = p.id
        WHERE n.user_id = ?
        ORDER BY n.created_at DESC
        LIMIT 50
    ";
    
    $stmt = $conn->prepare($query);
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $result = $stmt->get_result();
    
    $notifications = [];
    $unreadCount = 0;
    
    while ($row = $result->fetch_assoc()) {
        $message = '';
        if ($row['action_type'] === 'like') {
            $message = "liked your post '" . ($row['post_title'] ?? 'Deleted Post') . "'";
        } elseif ($row['action_type'] === 'follow') {
            $message = "started following you";
        } elseif ($row['action_type'] === 'purchase') {
            $message = "purchased your artwork '" . ($row['post_title'] ?? 'Deleted Post') . "'";
        }
        
        $notifications[] = [
            'id' => $row['id'],
            'actorName' => $row['actor_name'],
            'actorAvatar' => $row['actor_avatar'],
            'actionType' => $row['action_type'],
            'message' => $message,
            'isRead' => (bool)$row['is_read'],
            'createdAt' => $row['created_at'],
            'postId' => $row['post_id']
        ];
        
        if (!$row['is_read']) {
            $unreadCount++;
        }
    }
    
    sendResponse(true, 'Notifications fetched', [
        'notifications' => $notifications,
        'unreadCount' => $unreadCount
    ]);
}

// ===== MARK NOTIFICATIONS AS READ =====
function handleMarkRead($conn) {
    $token = getAuthToken();
    
    if (!$token) {
        sendResponse(false, 'Access token required', null, 401);
    }
    
    $userData = verifyToken($token);
    if (!$userData) {
        sendResponse(false, 'Invalid or expired token', null, 403);
    }
    
    $userId = $userData['id'];
    
    $stmt = $conn->prepare("UPDATE notifications SET is_read = TRUE WHERE user_id = ? AND is_read = FALSE");
    $stmt->bind_param("i", $userId);
    
    if ($stmt->execute()) {
        sendResponse(true, 'Notifications marked as read');
    } else {
        sendResponse(false, 'Failed to update notifications', null, 500);
    }
}
?>
