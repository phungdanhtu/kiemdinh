export const MIN_PASSWORD_LENGTH = 8;

export const PASSWORD_POLICY_MESSAGE = `Mật khẩu cần tối thiểu ${MIN_PASSWORD_LENGTH} ký tự.`;

// Chỉ áp dụng khi đặt mật khẩu mới (đăng ký, đặt lại, đổi mật khẩu). Đăng nhập không kiểm tra độ dài
// để tài khoản cũ có mật khẩu ngắn hơn vẫn vào được và đổi sang mật khẩu mới.
export function isAcceptablePassword(password: string) {
  return password.length >= MIN_PASSWORD_LENGTH;
}
