import { createClient } from "jsr:@supabase/supabase-js@2";

const allowedOrigin = "https://nebiyu-esayass.github.io";
const maxRequestSize = 6 * 1024 * 1024;
const maxPhotoSize = 5 * 1024 * 1024;
const allowedPhotoTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/gif", "gif"],
  ["image/webp", "webp"],
]);
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Vary": "Origin",
};

const respond = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const isString = (value: unknown): value is string =>
  typeof value === "string";

const validateSubmission = (value: unknown) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const submission = value as Record<string, unknown>;
  const textFields = [
    "name",
    "gender",
    "birthday",
    "birthplace",
    "region",
    "zone",
    "district",
    "house",
    "phone",
    "identity",
    "turnstileToken",
  ];
  if (textFields.some((field) => !isString(submission[field]))) return null;

  const data = Object.fromEntries(
    textFields.map((field) => [field, (submission[field] as string).trim()]),
  );
  const date = new Date(`${data.birthday}T00:00:00.000Z`);
  const today = new Date();
  today.setUTCHours(23, 59, 59, 999);

  if (
    data.name.length < 2 ||
    data.name.length > 60 ||
    !/^[\p{L}\p{M}][\p{L}\p{M} '\u2019-]{1,59}$/u.test(data.name) ||
    !["ወንድ", "ሴት"].includes(data.gender) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(data.birthday) ||
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== data.birthday ||
    date > today ||
    data.birthplace.length < 2 ||
    data.birthplace.length > 80 ||
    !/^[\p{L}\p{M}][\p{L}\p{M} .,'\u2019/-]{1,79}$/u.test(data.birthplace) ||
    !["region", "zone", "district"].every((field) =>
      data[field].length >= 2 &&
      data[field].length <= 80 &&
      /^[\p{L}\p{M}][\p{L}\p{M} .,'\u2019/-]{1,79}$/u.test(data[field])
    ) ||
    !/^\d{1,30}$/.test(data.house) ||
    !/^\+251 [79]\d \d{3} \d{4}$/.test(data.phone) ||
    !/^\d{3,30}$/.test(data.identity) ||
    data.turnstileToken.length < 1 ||
    data.turnstileToken.length > 2048
  ) {
    return null;
  }

  return data;
};

const getClientIp = (request: Request) =>
  request.headers.get("cf-connecting-ip")?.trim() ||
  request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
  "";

const hasValidImageSignature = async (photo: File) => {
  const bytes = new Uint8Array(await photo.slice(0, 12).arrayBuffer());
  if (photo.type === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (photo.type === "image/png") {
    return bytes.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10";
  }
  if (photo.type === "image/gif") {
    const signature = new TextDecoder().decode(bytes.slice(0, 6));
    return signature === "GIF87a" || signature === "GIF89a";
  }
  if (photo.type === "image/webp") {
    return new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" &&
      new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP";
  }
  return false;
};

const hashIp = async (ip: string, secret: string) => {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ip)),
  );
  return Array.from(signature, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

const readBoundedBody = async (request: Request) => {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxRequestSize) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
};

const verifyTurnstile = async (
  token: string,
  secret: string,
  ip: string,
) => {
  const response = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        secret,
        response: token,
        remoteip: ip,
      }),
    },
  );
  if (!response.ok) return false;
  const result = await response.json();
  return result.success === true &&
    result.hostname === "nebiyu-esayass.github.io" &&
    result.action === "application_submit";
};

Deno.serve(async (request) => {
  if (request.headers.get("origin") !== allowedOrigin) {
    return respond(403, { error: "Origin not allowed" });
  }

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return respond(405, { error: "Method not allowed" });
  }

  if (Deno.env.get("PUBLIC_SUBMISSIONS_ENABLED") !== "true") {
    return respond(503, { error: "Public submissions are temporarily disabled." });
  }

  const contentLengthHeader = request.headers.get("content-length");
  const contentLength = contentLengthHeader === null
    ? null
    : Number(contentLengthHeader);
  if (
    contentLength !== null &&
    (!Number.isSafeInteger(contentLength) || contentLength < 1 ||
      contentLength > maxRequestSize)
  ) {
    return respond(413, { error: "Request size is invalid or too large." });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");
  const rateLimitSecret = Deno.env.get("RATE_LIMIT_HMAC_KEY");
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  const resendFrom = Deno.env.get("RESEND_FROM");
  const notifyEmail = Deno.env.get("NOTIFY_EMAIL");
  if (
    !supabaseUrl || !serviceRoleKey || !turnstileSecret ||
    !rateLimitSecret || !resendApiKey || !resendFrom || !notifyEmail
  ) {
    console.error("One or more required server secrets are missing.");
    return respond(503, { error: "Submission service is not configured." });
  }

  const ip = getClientIp(request);
  if (!ip || ip.length > 64) {
    return respond(503, { error: "Could not verify the request source." });
  }

  let formData: FormData;
  try {
    const body = await readBoundedBody(request);
    if (!body) return respond(413, { error: "Request size is invalid or too large." });
    const bodyHeaders = new Headers(request.headers);
    bodyHeaders.delete("content-length");
    formData = await new Request(request.url, {
      method: "POST",
      headers: bodyHeaders,
      body,
    }).formData();
  } catch {
    return respond(400, { error: "Expected multipart form data." });
  }

  const rawSubmission = formData.get("submission");
  const photo = formData.get("photo");
  if (!isString(rawSubmission) || !(photo instanceof File)) {
    return respond(400, { error: "Required submission fields are missing." });
  }

  let parsedSubmission: unknown;
  try {
    parsedSubmission = JSON.parse(rawSubmission);
  } catch {
    return respond(400, { error: "Submission data is invalid." });
  }

  const submission = validateSubmission(parsedSubmission);
  if (!submission) return respond(400, { error: "Submission data is invalid." });

  const photoExtension = allowedPhotoTypes.get(photo.type);
  if (
    !photoExtension ||
    photo.size < 1 ||
    photo.size > maxPhotoSize ||
    photo.name.length > 128
  ) {
    return respond(400, { error: "The photo is invalid or too large." });
  }
  if (!(await hasValidImageSignature(photo))) {
    return respond(400, { error: "The uploaded file is not a valid image." });
  }

  try {
    const captchaValid = await verifyTurnstile(
      submission.turnstileToken,
      turnstileSecret,
      ip,
    );
    if (!captchaValid) {
      return respond(403, { error: "CAPTCHA verification failed." });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const ipHash = await hashIp(ip, rateLimitSecret);
    const { data: rateAllowed, error: rateError } = await supabase.rpc(
      "consume_application_rate_limit",
      {
        p_ip_hash: ipHash,
        p_max_requests: 5,
        p_window_seconds: 3600,
      },
    );
    if (rateError) throw rateError;
    if (rateAllowed !== true) {
      return respond(429, { error: "Submission limit reached. Try again later." });
    }

    const id = crypto.randomUUID();
    const submittedAt = new Date().toISOString();
    const photoPath = `${id}.${photoExtension}`;
    const { error: uploadError } = await supabase.storage
      .from("application-photos")
      .upload(photoPath, photo, {
        contentType: photo.type,
        upsert: false,
      });
    if (uploadError) throw uploadError;

    const { error: insertError } = await supabase
      .from("application_submissions")
      .insert({
        id,
        submitted_at: submittedAt,
        name: submission.name,
        gender: submission.gender,
        birthday: submission.birthday,
        birthplace: submission.birthplace,
        region: submission.region,
        zone: submission.zone,
        district: submission.district,
        house: submission.house,
        phone: submission.phone,
        identity: submission.identity,
        photo_name: photo.name.slice(0, 128),
        photo_type: photo.type,
        photo_size: photo.size,
        photo_path: photoPath,
      });

    if (insertError) {
      const { error: cleanupError } = await supabase.storage
        .from("application-photos")
        .remove([photoPath]);
      if (cleanupError) {
        console.error("Could not remove the unreferenced photo.");
      }
      throw insertError;
    }

    let notificationSent = false;
    try {
      const emailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: resendFrom,
          to: [notifyEmail],
          subject: "New application received",
          text: [
            "A new application was saved in Supabase.",
            `Submission ID: ${id}`,
            `Submitted at: ${submittedAt}`,
            "Review the record in the Supabase dashboard.",
          ].join("\n"),
        }),
      });
      notificationSent = emailResponse.ok;
      if (!emailResponse.ok) {
        console.error("Resend rejected the notification.");
      }
    } catch (error) {
      console.error("Could not reach Resend.", error);
    }

    return respond(notificationSent ? 201 : 202, {
      stored: true,
      notificationSent,
    });
  } catch (error) {
    console.error("Submission processing failed.", error);
    return respond(500, { error: "Could not process the submission." });
  }
});
