/**
 * Bộ giới hạn tần suất trong tiến trình (cửa sổ cố định) cho các endpoint quan sát
 * khi chạy ngoài Cloudflare Workers (ví dụ máy chủ riêng). Không chia sẻ trạng thái
 * giữa nhiều tiến trình: mỗi tiến trình có bộ đếm riêng, khởi động lại thì đếm lại.
 *
 * Thiết kế đóng (fail-closed) để khóa do kẻ gửi tự chọn (header giả) không lách được:
 * - mỗi khóa tối đa `perKeyLimit` lần trong `windowMs`;
 * - tổng mọi khóa tối đa `globalLimit` lần trong `windowMs`;
 * - số khóa theo dõi tối đa `maxKeys`; đầy mà không dọn được thì từ chối khóa mới.
 */
export type MemoryRateLimiterOptions = {
  perKeyLimit: number;
  globalLimit: number;
  windowMs: number;
  maxKeys: number;
  now?: () => number;
};

type Bucket = { count: number; resetAt: number };

export function createMemoryRateLimiter(options: MemoryRateLimiterOptions) {
  const { perKeyLimit, globalLimit, windowMs, maxKeys } = options;
  const now = options.now ?? Date.now;
  const buckets = new Map<string, Bucket>();
  let globalBucket: Bucket = { count: 0, resetAt: 0 };

  function prune(at: number) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= at) buckets.delete(key);
    }
  }

  return {
    allow(key: string): boolean {
      const at = now();

      if (globalBucket.resetAt <= at) {
        globalBucket = { count: 0, resetAt: at + windowMs };
      }
      if (globalBucket.count >= globalLimit) return false;

      let bucket = buckets.get(key);
      if (bucket && bucket.resetAt <= at) {
        buckets.delete(key);
        bucket = undefined;
      }
      if (!bucket) {
        if (buckets.size >= maxKeys) prune(at);
        if (buckets.size >= maxKeys) return false;
        bucket = { count: 0, resetAt: at + windowMs };
        buckets.set(key, bucket);
      }
      if (bucket.count >= perKeyLimit) return false;

      bucket.count += 1;
      globalBucket.count += 1;
      return true;
    },
  };
}
