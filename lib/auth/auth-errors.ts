import { MIN_PASSWORD_LENGTH } from "./password-policy";
import type { LoginFailureReason } from "@/lib/observability/auth-events";

export type AuthErrorLike = {
  code?: unknown;
  message?: unknown;
  status?: unknown;
};

export type AuthErrorKind =
  | "invalid_credentials"
  | "email_not_confirmed"
  | "user_exists"
  | "weak_password"
  | "rate_limited_email"
  | "rate_limited_request"
  | "email_delivery_failed"
  | "signup_disabled"
  | "invalid_email"
  | "network"
  | "unknown";

function text(value: unknown) {
  return typeof value === "string" ? value.toLowerCase() : "";
}

// Nhận diện theo mã lỗi của Supabase Auth trước, rồi mới đến nội dung thông báo.
export function classifyAuthError(error: AuthErrorLike | string): AuthErrorKind {
  const code = typeof error === "string" ? "" : text(error.code);
  const message = typeof error === "string" ? text(error) : text(error.message);
  const status = typeof error === "string" || typeof error.status !== "number" ? 0 : error.status;

  if (code === "over_email_send_rate_limit" || message.includes("email rate limit")) return "rate_limited_email";
  if (code === "over_request_rate_limit" || message.includes("request rate limit")) return "rate_limited_request";
  if (code === "weak_password" || (message.includes("password") && message.includes("at least"))) return "weak_password";
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) return "email_not_confirmed";
  if (code === "invalid_credentials" || message.includes("invalid login") || message.includes("invalid credentials")) {
    return "invalid_credentials";
  }
  if (code === "user_already_exists" || code === "email_exists" || message.includes("already registered")) return "user_exists";
  if (code === "signup_disabled" || code === "email_provider_disabled") return "signup_disabled";
  if (code === "email_address_invalid" || message.includes("email address") && message.includes("invalid")) return "invalid_email";
  if (
    code.startsWith("hook_")
    || message.includes("error sending")
    || message.includes("sending confirmation")
    || message.includes("hook")
  ) {
    return "email_delivery_failed";
  }
  if (status === 429 || message.includes("too many") || message.includes("rate limit")) return "rate_limited_request";
  if (message.includes("fetch") || message.includes("network") || status === 0 && message.includes("failed")) return "network";
  if (status >= 500) return "email_delivery_failed";
  return "unknown";
}

const messages: Record<AuthErrorKind, string> = {
  invalid_credentials: "Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại thông tin đăng nhập.",
  email_not_confirmed: "Tài khoản chưa xác nhận email. Hãy mở email xác nhận trước khi đăng nhập.",
  user_exists: "Email này đã có tài khoản. Hãy chuyển sang tab Đăng nhập.",
  weak_password: `Mật khẩu chưa hợp lệ. Vui lòng dùng mật khẩu tối thiểu ${MIN_PASSWORD_LENGTH} ký tự.`,
  rate_limited_email:
    "Hệ thống đang giới hạn số email xác thực gửi đi trong một giờ nên chưa gửi được email cho bạn. Vui lòng thử lại sau ít phút. Nếu nhiều người cùng đăng ký, hãy báo quản trị hệ thống nâng giới hạn gửi email.",
  rate_limited_request:
    "Có quá nhiều yêu cầu đăng ký hoặc đăng nhập từ cùng một mạng trong thời gian ngắn. Vui lòng đợi vài phút rồi thử lại.",
  email_delivery_failed:
    "Hệ thống chưa gửi được email xác thực. Lỗi đã được ghi nhận cho quản trị hệ thống; vui lòng thử lại sau ít phút.",
  signup_disabled: "Hệ thống đang tạm dừng đăng ký tài khoản mới. Vui lòng liên hệ quản trị hệ thống.",
  invalid_email: "Địa chỉ email chưa hợp lệ hoặc không được hệ thống chấp nhận.",
  network: "Không kết nối được với hệ thống. Vui lòng kiểm tra mạng và thử lại.",
  unknown: "Không xử lý được yêu cầu. Vui lòng thử lại hoặc liên hệ quản trị hệ thống.",
};

export function authErrorMessage(error: AuthErrorLike | string) {
  return messages[classifyAuthError(error)];
}

// Mã ổn định gửi về nhật ký vận hành; không chứa nội dung lỗi gốc hay email người dùng.
export function authFailureReason(error: AuthErrorLike | string): LoginFailureReason {
  switch (classifyAuthError(error)) {
    case "invalid_credentials":
      return "invalid_credentials";
    case "email_not_confirmed":
      return "email_not_confirmed";
    case "rate_limited_email":
      return "rate_limited_email";
    case "rate_limited_request":
      return "rate_limited";
    case "email_delivery_failed":
      return "email_delivery_failed";
    case "weak_password":
      return "weak_password";
    case "signup_disabled":
      return "signup_disabled";
    case "network":
      return "service_unavailable";
    default:
      return "unknown";
  }
}
