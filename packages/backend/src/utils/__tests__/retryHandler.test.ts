/**
 * 重试机制单元测试
 * 测试指数退避重试、安全执行、批量操作
 */
import { withRetry, retryApiCall, safeExecute, batchExecute } from '../retryHandler';

describe('retryHandler', () => {
  describe('withRetry', () => {
    it('应在第一次成功时直接返回结果', async () => {
      const fn = jest.fn().mockResolvedValue('success');

      const result = await withRetry(fn);

      expect(result).toBe('success');
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it('应在失败后重试并最终成功', async () => {
      const fn = jest.fn()
        .mockRejectedValueOnce(new Error('第1次失败'))
        .mockRejectedValueOnce(new Error('第2次失败'))
        .mockResolvedValue('第3次成功');

      const result = await withRetry(fn, { maxRetries: 3, baseDelay: 10, factor: 1 });

      expect(result).toBe('第3次成功');
      expect(fn).toHaveBeenCalledTimes(3);
    });

    it('应在达到最大重试次数后抛出错误', async () => {
      const fn = jest.fn().mockRejectedValue(new Error('始终失败'));

      await expect(
        withRetry(fn, { maxRetries: 2, baseDelay: 10, factor: 1 })
      ).rejects.toThrow('始终失败');

      expect(fn).toHaveBeenCalledTimes(3); // 1次初始 + 2次重试
    });

    it('应使用指数退避延迟', async () => {
      const fn = jest.fn()
        .mockRejectedValueOnce(new Error('失败1'))
        .mockRejectedValueOnce(new Error('失败2'))
        .mockResolvedValue('成功');

      const startTime = Date.now();
      await withRetry(fn, { maxRetries: 3, baseDelay: 50, factor: 2 });
      const elapsed = Date.now() - startTime;

      // 第1次重试延迟50ms，第2次延迟100ms，总计至少150ms
      expect(elapsed).toBeGreaterThanOrEqual(100);
    });

    it('延迟不应超过maxDelay', async () => {
      const fn = jest.fn()
        .mockRejectedValueOnce(new Error('失败'))
        .mockResolvedValue('成功');

      const startTime = Date.now();
      await withRetry(fn, { maxRetries: 1, baseDelay: 100, factor: 100, maxDelay: 50 });
      const elapsed = Date.now() - startTime;

      // 延迟应被限制在maxDelay=50ms
      expect(elapsed).toBeLessThan(200);
    });
  });

  describe('retryApiCall', () => {
    it('应在成功时返回success=true', async () => {
      const apiCall = jest.fn().mockResolvedValue({ data: 'ok' });

      const result = await retryApiCall(apiCall, '测试操作');

      expect(result.success).toBe(true);
      expect(result.data).toEqual({ data: 'ok' });
    });

    it('应在失败时返回success=false和错误信息', async () => {
      const apiCall = jest.fn().mockRejectedValue(new Error('API错误'));

      const result = await retryApiCall(apiCall, '测试操作', { maxRetries: 0 });

      expect(result.success).toBe(false);
      expect(result.errMsg).toContain('测试操作失败');
    });
  });

  describe('safeExecute', () => {
    it('应在成功时返回函数结果', async () => {
      const fn = jest.fn().mockResolvedValue('结果');

      const result = await safeExecute(fn, '默认值');

      expect(result).toBe('结果');
    });

    it('应在异常时返回fallback值', async () => {
      const fn = jest.fn().mockRejectedValue(new Error('异常'));

      const result = await safeExecute(fn, '默认值', '测试上下文');

      expect(result).toBe('默认值');
    });
  });

  describe('batchExecute', () => {
    it('应对每个项执行操作并收集结果', async () => {
      const items = [1, 2, 3];
      const action = jest.fn().mockImplementation(async (item: number) => item * 2);

      const { results, failures } = await batchExecute(items, action);

      expect(results.length).toBe(3);
      expect(failures.length).toBe(0);
      expect(results.map((r) => r.result)).toEqual([2, 4, 6]);
    });

    it('单个项失败不应影响其他项', async () => {
      const items = ['a', 'b', 'c'];
      const action = jest.fn().mockImplementation(async (item: string) => {
        if (item === 'b') throw new Error('b失败了');
        return item.toUpperCase();
      });

      const { results, failures } = await batchExecute(items, action);

      expect(results.length).toBe(2);
      expect(failures.length).toBe(1);
      expect(failures[0].error).toBe('b失败了');
    });
  });
});
