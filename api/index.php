<?php
/**
 * ArtSpace API - Main Router
 * Routes all API requests to appropriate handlers
 */

require_once 'config.php';

// Get endpoint from query parameter
$endpoint = isset($_GET['endpoint']) ? $_GET['endpoint'] : '';

// Route to appropriate API file
switch ($endpoint) {
    case 'auth':
        require_once 'auth.php';
        break;
    case 'posts':
        require_once 'posts.php';
        break;
    case 'likes':
        require_once 'likes.php';
        break;
    case 'purchases':
        require_once 'purchases.php';
        break;
    case 'follows':
        require_once 'follows.php';
        break;
    case 'users':
        require_once 'users.php';
        break;
    case 'notifications':
        require_once 'notifications.php';
        break;
    case 'health':
        sendResponse(true, 'API Server is running', [
            'timestamp' => date('Y-m-d H:i:s'),
            'status' => 'healthy'
        ]);
        break;
    default:
        sendResponse(false, 'Endpoint not found. Received endpoint: ' . $endpoint, null, 404);
}
?>
