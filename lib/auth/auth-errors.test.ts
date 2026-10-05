import { describe, expect, it } from "vitest";
import { LOGIN_FAILURE_REASONS } from "@/lib/observability/auth-events";
import { authErrorMessage, authFailureReason, classifyAuthError } from "./auth-errors";
import { MIN_PASSWORD_LENGTH, isAcceptablePassword } from "./password-policy";

describe("lỗi xác thực khi đăng ký", () => {
  it("nhận diện giới hạn email theo mã lỗi của Supabase", () => {
    const error = { code: "over_email_send_rate_limit", message: "email rate limit exceeded", status: 429 };

    expect(classifyAuthError(error)).toBe("rate_limited_email");
    expect(authErrorMessage(error)).toContain("giới hạn số email");
    expect(authFailureReason(error)).toBe("rate_limited_email");
  });

  it("phân biệt giới hạn email với giới hạn yêu cầu theo mạng", () => {
    expect(classifyAuthError({ code: "over_request_rate_limit", status: 429 })).toBe("rate_limited_request");
    expect(classifyAuthError({ message: "Too many requests", status: 429 })).toBe("rate_limited_request");
    expect(authFailureReason({ code: "over_request_rate_limit" })).toBe("rate_limited");
  });

  it("nhận diện lỗi gửi email xác thực (hook hoặc SMTP)", () => {
    expect(classifyAuthError({ message: "Error sending confirmation email", status: 500 })).toBe("email_delivery_failed");
    expect(classifyAuthError({ code: "hook_timeout", status: 422 })).toBe("email_delivery_failed");
    expect(authFailureReason({ message: "Error sending confirmation email" })).toBe("email_delivery_failed");
  });

  it("giữ các thông báo cũ cho mật khẩu, email trùng và đăng nhập sai", () => {
    expect(classifyAuthError({ code: "weak_password" })).toBe("weak_password");
    expect(authErrorMessage({ code: "weak_password" })).toContain(`${MIN_PASSWORD_LENGTH} ký tự`);
    expect(classifyAuthError("User already registered")).toBe("user_exists");
    expect(classifyAuthError("Invalid login credentials")).toBe("invalid_credentials");
    expect(classifyAuthError({ code: "email_not_confirmed" })).toBe("email_not_confirmed");
  });

  it("chỉ trả mã nguyên nhân nằm trong danh sách cho phép của nhật ký vận hành", () => {
    const samples = [
      { code: "over_email_send_rate_limit" },
      { code: "over_request_rate_limit" },
      { code: "weak_password" },
      { code: "signup_disabled" },
      { code: "invalid_credentials" },
      { message: "Error sending confirmation email" },
      { message: "Failed to fetch" },
      { message: "điều gì đó lạ" },
    ];

    for (const sample of samples) {
      expect(LOGIN_FAILURE_REASONS).toContain(authFailureReason(sample));
    }
  });

  it("lỗi chưa biết vẫn có thông báo chung", () => {
    expect(classifyAuthError({ message: "điều gì đó lạ" })).toBe("unknown");
    expect(authErrorMessage({ message: "điều gì đó lạ" })).toContain("Không xử lý được yêu cầu");
  });
});

describe("chính sách mật khẩu", () => {
  it("yêu cầu tối thiểu 8 ký tự", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8);
    expect(isAcceptablePassword("1234567")).toBe(false);
    expect(isAcceptablePassword("12345678")).toBe(true);
  });
});
