/**
 * Chuẩn hóa định danh học sinh (dùng chung cho cả Frontend & Backend)
 * - Giữ nguyên dấu tiếng Việt (CHỈ chuẩn hóa Unicode NFC, khoảng trắng và chữ hoa/thường).
 * - Không bao giờ bỏ dấu tiếng Việt khi xác thực họ tên.
 */

export function normalizeDisplayName(input: string): string {
  return String(input || '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeStudentNameForAuth(input: string): string {
  return normalizeDisplayName(input).toLocaleLowerCase('vi-VN');
}

export function normalizeStudentCode(input: string): string {
  return String(input || '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

/**
 * Đánh giá nhanh xem mã học sinh có quá ngắn hoặc dễ đoán hay không
 * để cảnh báo giáo viên (không chặn cứng nếu nhà trường bắt buộc dùng mã có sẵn).
 */
export function isWeakOrGuessableCode(rawCode: string): { weak: boolean; reason?: string } {
  const code = normalizeStudentCode(rawCode);
  if (code.length < 6) {
    return {
      weak: true,
      reason: 'Mã ngắn dưới 6 ký tự, dễ bị dò đoán khi học trực tuyến.',
    };
  }
  // Chỉ gồm chữ số hoặc mẫu HS + dãy số tuần tự đơn giản (VD: HS1101, 202601)
  if (/^\d+$/.test(code)) {
    return {
      weak: true,
      reason: 'Mã chỉ gồm chữ số nên dễ đoán hơn mã có kèm chữ cái ngẫu nhiên.',
    };
  }
  if (/^[A-Z]{1,3}\d{1,5}$/.test(code)) {
    return {
      weak: true,
      reason: 'Mã có dạng tiền tố + số tuần tự (dễ đoán). Khuyến nghị dùng nút Tự sinh mã an toàn.',
    };
  }
  const hasLetter = /[A-Z]/.test(code);
  const hasDigit = /\d/.test(code);
  if (!hasLetter || !hasDigit) {
    return {
      weak: true,
      reason: 'Nên kết hợp cả chữ cái và chữ số ngẫu nhiên để tăng độ an toàn.',
    };
  }
  return { weak: false };
}

/**
 * Tiện ích sinh mã an toàn ở phía trình duyệt (gợi ý cho giáo viên khi nhập/tạo lẻ).
 * Máy chủ luôn kiểm tra trùng lặp và có thể tự sinh bằng `crypto.randomInt`.
 */
export function generateClientStudentCodeSuggestion(grade?: 10 | 11 | 12 | number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < buf.length; i++) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < buf.length; i++) {
    suffix += alphabet[buf[i] % alphabet.length];
  }
  const prefix = grade && [10, 11, 12].includes(Number(grade)) ? `HS${grade}` : 'HS';
  return `${prefix}-${suffix}`;
}
