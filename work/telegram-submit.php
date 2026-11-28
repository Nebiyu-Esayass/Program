<?php

declare(strict_types=1);

header("Content-Type: application/json");

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    http_response_code(405);
    echo json_encode(["message" => "Method not allowed"]);
    exit;
}

$token = getenv("TELEGRAM_BOT_TOKEN");
$chatId = getenv("TELEGRAM_CHAT_ID") ?: "8377236518";

if (!$token || !$chatId) {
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
    ? substr(preg_replace("/[^A-Za-z0-9-]/", "", $body["receipt"]), 0, 36)
    : "";

if ($receipt === "") {
    http_response_code(400);
    echo json_encode(["message" => "Missing confirmation receipt"]);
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

if ($telegramResponse === false || $httpStatus < 200 || $httpStatus >= 300) {
    http_response_code(502);
    echo json_encode(["message" => "Telegram delivery failed"]);
    exit;
}

echo json_encode([
    "ok" => true,
    "receipt" => $receipt,
]);
