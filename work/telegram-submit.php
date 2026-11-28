<?php

declare(strict_types=1);

header("Content-Type: application/json");
header("Cache-Control: no-store");
header("X-Content-Type-Options: nosniff");

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    http_response_code(405);
    echo json_encode(["message" => "Method not allowed"]);
    exit;
}

$token = getenv("TELEGRAM_BOT_TOKEN");
$chatId = getenv("TELEGRAM_CHAT_ID") ?: "8377236518";

if (!$token || !preg_match('/^\d+:[A-Za-z0-9_-]+$/D', $token)
    || !preg_match('/^-?\d+$/D', $chatId)) {
    http_response_code(500);
    echo json_encode(["message" => "Telegram delivery is not configured"]);
    exit;
}

$body = json_decode((string) file_get_contents("php://input"), true);
if (!is_array($body)) {
    http_response_code(400);
    echo json_encode(["message" => "Invalid request"]);
    exit;
}

$receipt = isset($body["receipt"]) && is_string($body["receipt"])
    ? $body["receipt"]
    : "";

if (!preg_match(
    '/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iD',
    $receipt
)) {
    http_response_code(400);
    echo json_encode(["message" => "Invalid confirmation receipt"]);
    exit;
}

$text = "New anonymous demo submission\n"
    . "Receipt: " . $receipt . "\n"
    . "Status: Confirmation only";

$telegramUrl = "https://api.telegram.org/bot" . $token . "/sendMessage";
$payload = http_build_query([
    "chat_id" => $chatId,
    "text" => $text,
    "disable_web_page_preview" => "true",
]);

$ch = curl_init($telegramUrl);
if ($ch === false) {
    http_response_code(500);
    echo json_encode(["message" => "Telegram delivery could not be initialized"]);
    exit;
}

curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => $payload,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_TIMEOUT => 10,
]);
$telegramResponse = curl_exec($ch);
$httpStatus = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);
curl_close($ch);

if ($telegramResponse === false) {
    error_log("Telegram confirmation request failed: " . $curlError);
    http_response_code(502);
    echo json_encode(["message" => "Telegram delivery failed"]);
    exit;
}

$telegramResult = json_decode($telegramResponse, true);
if ($httpStatus < 200 || $httpStatus >= 300
    || !is_array($telegramResult)
    || ($telegramResult["ok"] ?? false) !== true) {
    http_response_code(502);
    echo json_encode(["message" => "Telegram delivery failed"]);
    exit;
}

echo json_encode([
    "ok" => true,
    "receipt" => $receipt,
]);
