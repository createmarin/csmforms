<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode([
        'ok' => false,
        'skipped' => false,
        'message' => 'Method Not Allowed',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// Load secret key from server environment or Git-ignored local PHP file
$secretKey = trim((string)(getenv('TURNSTILE_SECRET_KEY') ?: ''));
$localSecretFile = __DIR__ . '/turnstile-secret.local.php';

if ($secretKey === '' && is_file($localSecretFile) && is_readable($localSecretFile)) {
    $loaded = require $localSecretFile;
    if (is_string($loaded)) {
        $secretKey = trim($loaded);
    }
}

if ($secretKey === '') {
    echo json_encode([
        'ok' => true,
        'skipped' => true,
        'reason' => 'not-configured',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// Bound body size and parse JSON safely
$rawBody = file_get_contents('php://input', false, null, 0, 16384);
if ($rawBody === false) {
    http_response_code(400);
    echo json_encode([
        'ok' => false,
        'skipped' => false,
        'message' => 'リクエスト本文を読み込めませんでした。',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$decoded = json_decode($rawBody, true);
$token = is_array($decoded) && isset($decoded['token']) && is_string($decoded['token'])
    ? trim($decoded['token'])
    : '';

if ($token === '' || strlen($token) > 4096) {
    http_response_code(400);
    echo json_encode([
        'ok' => false,
        'skipped' => false,
        'message' => 'ボット検証トークンが見つからないか、形式が不正です。',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// Resolve client IP safely (Cloudflare header when valid)
$clientIp = '';
$cfIp = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? '';
$remoteIp = $_SERVER['REMOTE_ADDR'] ?? '';
if (is_string($cfIp) && filter_var($cfIp, FILTER_VALIDATE_IP)) {
    $clientIp = $cfIp;
} elseif (is_string($remoteIp) && filter_var($remoteIp, FILTER_VALIDATE_IP)) {
    $clientIp = $remoteIp;
}

$postFields = [
    'secret' => $secretKey,
    'response' => $token,
];
if ($clientIp !== '') {
    $postFields['remoteip'] = $clientIp;
}

$ch = curl_init('https://challenges.cloudflare.com/turnstile/v0/siteverify');
if ($ch === false) {
    http_response_code(502);
    echo json_encode([
        'ok' => false,
        'skipped' => false,
        'message' => '検証クライアントの初期化に失敗しました。',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => http_build_query($postFields),
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_TIMEOUT => 8,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_SSL_VERIFYHOST => 2,
    CURLOPT_HTTPHEADER => [
        'Content-Type: application/x-www-form-urlencoded',
    ],
]);

$responseBody = curl_exec($ch);
$curlErrNo = curl_errno($ch);
$httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($curlErrNo !== 0 || $responseBody === false || $httpCode < 200 || $httpCode >= 300) {
    http_response_code(502);
    echo json_encode([
        'ok' => false,
        'skipped' => false,
        'message' => '検証サーバーへの接続に失敗しました。',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$result = json_decode($responseBody, true);
if (is_array($result) && !empty($result['success'])) {
    echo json_encode([
        'ok' => true,
        'skipped' => false,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

http_response_code(403);
$errorCodes = (is_array($result) && isset($result['error-codes']) && is_array($result['error-codes']))
    ? $result['error-codes']
    : [];

echo json_encode([
    'ok' => false,
    'skipped' => false,
    'errorCodes' => $errorCodes,
    'message' => 'ボット検証を通過できませんでした。もう一度お試しください。',
], JSON_UNESCAPED_UNICODE);
