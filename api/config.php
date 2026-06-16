<?php
/**
 * ArtSpace API - Database Configuration
 * Database connection for all API endpoints
 */

// Database credentials
define('DB_HOST', 'localhost');
define('DB_USER', 'root');
define('DB_PASSWORD', '');
define('DB_NAME', 'artspace_db');

// Create connection
$conn = new mysqli(DB_HOST, DB_USER, DB_PASSWORD, DB_NAME);

// Set charset to UTF8
$conn->set_charset("utf8mb4");

// Check connection
if ($conn->connect_error) {
    http_response_code(500);
    die(json_encode([
        'success' => false,
        'message' => 'Database connection failed: ' . $conn->connect_error,
        'debug' => [
            'host' => DB_HOST,
            'user' => DB_USER,
            'database' => DB_NAME
        ]
    ]));
}

// Set header for JSON response
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

// Handle preflight requests
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

/**
 * Helper function to send JSON response
 */
function sendResponse($success, $message, $data = null, $statusCode = 200) {
    http_response_code($statusCode);
    $response = [
        'success' => $success,
        'message' => $message
    ];
    if ($data !== null) {
        $response['data'] = $data;
    }
    echo json_encode($response);
    exit;
}

/**
 * Helper function to verify JWT token
 */
function verifyToken($token) {
    // For simplicity, we'll store user_id and username in the token
    // In production, use a proper JWT library
    if (!$token) {
        return null;
    }
    
    // Decode the token (simple base64 - in production use proper JWT)
    $decoded = json_decode(base64_decode($token), true);
    return $decoded;
}

/**
 * Helper function to create JWT token
 */
function createToken($userId, $username) {
    // Create a simple token (in production use proper JWT library)
    $token = [
        'id' => $userId,
        'username' => $username,
        'iat' => time()
    ];
    return base64_encode(json_encode($token));
}

/**
 * Get authorization header
 */
function getAuthToken() {
    $headers = getallheaders();
    if (isset($headers['Authorization'])) {
        $auth = $headers['Authorization'];
        if (strpos($auth, 'Bearer ') === 0) {
            return substr($auth, 7);
        }
    }
    return null;
}
?>
