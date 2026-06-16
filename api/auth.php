<?php
/**
 * ArtSpace API - Authentication Endpoints
 * Handles: register, login, get current user
 */

require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// Get the action from URL
$action = isset($_GET['action']) ? $_GET['action'] : '';

if ($method === 'POST' && $action === 'register') {
    handleRegister($conn);
} elseif ($method === 'POST' && $action === 'login') {
    handleLogin($conn);
} elseif ($method === 'GET' && $action === 'me') {
    handleGetCurrentUser($conn);
} elseif ($method === 'POST' && $action === 'logout') {
    sendResponse(true, 'Logged out successfully');
} else {
    sendResponse(false, 'Invalid endpoint', null, 404);
}

// ===== REGISTER ENDPOINT =====
function handleRegister($conn) {
    $data = json_decode(file_get_contents("php://input"), true);
    
    if (!isset($data['username']) || !isset($data['password']) || !isset($data['firstname']) || 
        !isset($data['lastname']) || !isset($data['email'])) {
        sendResponse(false, 'All fields (firstname, lastname, email, username, password) are required', null, 400);
    }
    
    $firstname = trim($data['firstname']);
    $lastname = trim($data['lastname']);
    $email = trim($data['email']);
    $username = trim($data['username']);
    $password = trim($data['password']);
    
    // Validate email format
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        sendResponse(false, 'Invalid email format', null, 400);
    }
    
    // Validate password strength
    $passwordPattern = '/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/';
    if (!preg_match($passwordPattern, $password)) {
        sendResponse(false, 'Password must have 8+ chars, uppercase, lowercase, number, and symbol', null, 400);
    }
    
    // Check if username already exists
    $stmt = $conn->prepare("SELECT id FROM users WHERE username = ?");
    $stmt->bind_param("s", $username);
    $stmt->execute();
    $result = $stmt->get_result();
    
    if ($result->num_rows > 0) {
        sendResponse(false, 'Username already exists', null, 409);
    }
    
    // Check if email already exists
    $stmt = $conn->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->bind_param("s", $email);
    $stmt->execute();
    $result = $stmt->get_result();
    
    if ($result->num_rows > 0) {
        sendResponse(false, 'Email already exists', null, 409);
    }
    
    // Hash password
    $passwordHash = password_hash($password, PASSWORD_BCRYPT);
    $avatarUrl = '/Virtual_Art_gallery/image/default-avatar.svg';
    
    // Insert user with all fields
    $stmt = $conn->prepare("INSERT INTO users (firstname, lastname, username, email, password_hash, avatar_url) VALUES (?, ?, ?, ?, ?, ?)");
    
    if (!$stmt) {
        sendResponse(false, 'Database prepare error: ' . $conn->error, null, 500);
    }
    
    $stmt->bind_param("ssssss", $firstname, $lastname, $username, $email, $passwordHash, $avatarUrl);
    
    if ($stmt->execute()) {
        $userId = $conn->insert_id;
        $token = createToken($userId, $username);
        
        sendResponse(true, 'User registered successfully', [
            'token' => $token,
            'user' => [
                'id' => $userId,
                'firstname' => $firstname,
                'lastname' => $lastname,
                'username' => $username,
                'email' => $email,
                'avatar' => $avatarUrl
            ]
        ], 201);
    } else {
        sendResponse(false, 'Registration failed: ' . $stmt->error, null, 500);
    }
}

// ===== LOGIN ENDPOINT =====
function handleLogin($conn) {
    $data = json_decode(file_get_contents("php://input"), true);
    
    if (!isset($data['username']) || !isset($data['password'])) {
        sendResponse(false, 'Username and password required', null, 400);
    }
    
    $username = trim($data['username']);
    $password = trim($data['password']);
    
    // Find user
    $stmt = $conn->prepare("SELECT id, firstname, lastname, username, password_hash, email, bio, avatar_url, followers_count, following_count, downloads_count FROM users WHERE username = ?");
    $stmt->bind_param("s", $username);
    $stmt->execute();
    $result = $stmt->get_result();
    
    if ($result->num_rows === 0) {
        sendResponse(false, 'Invalid credentials', null, 401);
    }
    
    $user = $result->fetch_assoc();
    
    // Verify password
    if (!password_verify($password, $user['password_hash'])) {
        sendResponse(false, 'Invalid credentials', null, 401);
    }
    
    // Create token
    $token = createToken($user['id'], $user['username']);
    
    sendResponse(true, 'Login successful', [
        'token' => $token,
        'user' => [
            'id' => $user['id'],
            'firstname' => $user['firstname'],
            'lastname' => $user['lastname'],
            'username' => $user['username'],
            'email' => $user['email'],
            'bio' => $user['bio'],
            'avatar' => $user['avatar_url'],
            'followers' => $user['followers_count'],
            'following' => $user['following_count'],
            'downloads' => $user['downloads_count']
        ]
    ]);
}

// ===== GET CURRENT USER =====
function handleGetCurrentUser($conn) {
    $token = getAuthToken();
    
    if (!$token) {
        sendResponse(false, 'Access token required', null, 401);
    }
    
    $userData = verifyToken($token);
    if (!$userData) {
        sendResponse(false, 'Invalid or expired token', null, 403);
    }
    
    // Get user from database
    $stmt = $conn->prepare("SELECT id, firstname, lastname, username, email, bio, avatar_url, followers_count, following_count, views_count, downloads_count FROM users WHERE id = ?");
    $stmt->bind_param("i", $userData['id']);
    $stmt->execute();
    $result = $stmt->get_result();
    
    if ($result->num_rows === 0) {
        sendResponse(false, 'User not found', null, 404);
    }
    
    $user = $result->fetch_assoc();
    
    sendResponse(true, 'User fetched', [
        'user' => [
            'id' => $user['id'],
            'firstname' => $user['firstname'],
            'lastname' => $user['lastname'],
            'username' => $user['username'],
            'email' => $user['email'],
            'bio' => $user['bio'],
            'avatar' => $user['avatar_url'],
            'followers' => $user['followers_count'],
            'following' => $user['following_count'],
            'views' => $user['views_count'],
            'downloads' => $user['downloads_count']
        ]
    ]);
}
?>
