<?php
/**
 * ArtSpace API - Purchases Endpoints
 * Handles: buying artwork, get user purchases
 */

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = isset($_GET['action']) ? $_GET['action'] : '';

if ($method === 'POST' && $action === 'create') {
    handleCreatePurchase($conn);
} elseif ($method === 'GET' && $action === 'user') {
    handleGetUserPurchases($conn);
} else {
    sendResponse(false, 'Invalid endpoint', null, 404);
}

// ===== CREATE PURCHASE =====
function handleCreatePurchase($conn) {
    $token = getAuthToken();
    
    if (!$token) {
        sendResponse(false, 'Access token required', null, 401);
    }
    
    $userData = verifyToken($token);
    if (!$userData) {
        sendResponse(false, 'Invalid or expired token', null, 403);
    }
    
    $data = json_decode(file_get_contents("php://input"), true);
    
    if (!isset($data['postId']) || !isset($data['paymentMethod'])) {
        sendResponse(false, 'Post ID and payment method required', null, 400);
    }
    
    $postId = (int)$data['postId'];
    $paymentMethod = trim($data['paymentMethod']);
    $userId = $userData['id'];
    
    // Get post details
    $stmt = $conn->prepare("SELECT id, user_id, price, is_premium FROM posts WHERE id = ?");
    $stmt->bind_param("i", $postId);
    $stmt->execute();
    $result = $stmt->get_result();
    
    if ($result->num_rows === 0) {
        sendResponse(false, 'Post not found', null, 404);
    }
    
    $post = $result->fetch_assoc();
    
    // Check if already purchased
    $stmt = $conn->prepare("SELECT id FROM purchases WHERE user_id = ? AND post_id = ?");
    $stmt->bind_param("ii", $userId, $postId);
    $stmt->execute();
    $purchaseResult = $stmt->get_result();
    
    if ($purchaseResult->num_rows > 0) {
        sendResponse(false, 'Already purchased this artwork', null, 409);
    }
    
    // Create purchase record
    $transactionId = 'TXN_' . time();
    $sellerId = $post['user_id'];
    $amount = $post['price'];
    $status = 'completed';
    
    $stmt = $conn->prepare("INSERT INTO purchases (user_id, post_id, seller_id, amount, payment_method, transaction_id, status) VALUES (?, ?, ?, ?, ?, ?, ?)");
    $stmt->bind_param("iiiiiss", $userId, $postId, $sellerId, $amount, $paymentMethod, $transactionId, $status);
    
    if ($stmt->execute()) {
        $purchaseId = $conn->insert_id;
        
        // Notify the seller
        if ($userId !== $sellerId) {
            $actionType = 'purchase';
            $stmtNotify = $conn->prepare("INSERT INTO notifications (user_id, actor_id, action_type, post_id) VALUES (?, ?, ?, ?)");
            $stmtNotify->bind_param("iisi", $sellerId, $userId, $actionType, $postId);
            $stmtNotify->execute();
        }
        
        sendResponse(true, 'Purchase successful', [
            'purchase' => [
                'id' => $purchaseId,
                'transactionId' => $transactionId,
                'postId' => $postId,
                'amount' => $amount,
                'paymentMethod' => $paymentMethod,
                'status' => $status
            ]
        ], 201);
    } else {
        sendResponse(false, 'Purchase failed', null, 500);
    }
}

// ===== GET USER PURCHASES =====
function handleGetUserPurchases($conn) {
    $token = getAuthToken();
    
    if (!$token) {
        sendResponse(false, 'Access token required', null, 401);
    }
    
    $userData = verifyToken($token);
    if (!$userData) {
        sendResponse(false, 'Invalid or expired token', null, 403);
    }
    
    $userId = $userData['id'];
    
    // Only allow users to view their own purchases
    if (isset($_GET['userId']) && (int)$_GET['userId'] !== $userId) {
        sendResponse(false, 'Unauthorized', null, 403);
    }
    
    $stmt = $conn->prepare("SELECT p.id, p.post_id, p.amount, p.payment_method, p.status, p.transaction_id, p.created_at, 
                            pr.title, pr.image_url 
                            FROM purchases p 
                            JOIN posts pr ON p.post_id = pr.id 
                            WHERE p.user_id = ? 
                            ORDER BY p.created_at DESC");
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $result = $stmt->get_result();
    
    $purchases = [];
    while ($row = $result->fetch_assoc()) {
        $purchases[] = [
            'id' => $row['id'],
            'postId' => $row['post_id'],
            'postTitle' => $row['title'],
            'postImage' => $row['image_url'],
            'amount' => $row['amount'],
            'paymentMethod' => $row['payment_method'],
            'status' => $row['status'],
            'transactionId' => $row['transaction_id'],
            'purchasedAt' => $row['created_at']
        ];
    }
    
    sendResponse(true, 'Purchases fetched', [
        'purchases' => $purchases
    ]);
}
?>
