/**
 * 错误处理与重试机制模块
 * 提供指数退避重试、全局异常捕获等功能
 */

// 重试配置
export interface RetryConfig {
  maxRetries: number;      // 最大重试次数，默认3
  baseDelay: number;       // 基础延迟（毫秒），默认1000
  maxDelay: number;        // 最大延迟（毫秒），默认30000
  factor: number;          // 退避因子，默认2
}

const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelay: 1000,
  maxDelay: 30000,
  factor: 2,
};

/**
 * 指数退避延迟计算
 * delay = min(baseDelay * factor^attempt, maxDelay)
 */
function getDelay(attempt: number, config: RetryConfig): number {
  return Math.min(config.baseDelay * Math.pow(config.factor, attempt), config.maxDelay);
}

/**
 * 延迟Promise
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 带指数退避的重试执行器
 * @param fn 要重试的异步函数
 * @param config 重试配置
 * @returns 函数执行结果或抛出最后一次错误
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  config: Partial<RetryConfig> = {}
): Promise<T> {
  const cfg = { ...DEFAULT_RETRY_CONFIG, ...config };
  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= cfg.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;

      if (attempt < cfg.maxRetries) {
        const delay = getDelay(attempt, cfg);
        console.warn(
          `操作失败（第${attempt + 1}次），${delay}ms后重试...`,
          error.message
        );
        await sleep(delay);
      } else {
        console.error(
          `操作失败，已达最大重试次数（${cfg.maxRetries}次）`,
          error.message
        );
      }
    }
  }

  throw lastError || new Error('操作失败，未知错误');
}

/**
 * API调用重试包装器（针对腾讯会议API）
 * @param apiCall API调用函数
 * @param description 操作描述（用于日志）
 * @param config 重试配置
 */
export async function retryApiCall<T>(
  apiCall: () => Promise<T>,
  description: string,
  config?: Partial<RetryConfig>
): Promise<{ success: boolean; data?: T; errMsg?: string }> {
  try {
    const data = await withRetry(apiCall, config);
    return { success: true, data };
  } catch (error: any) {
    const errMsg = `${description}失败: ${error.message}`;
    console.error(errMsg);
    return { success: false, errMsg };
  }
}

/**
 * 全局异常捕获包装器
 * 捕获未预期的异常，标记当前任务失败而不中断整体流程
 */
export async function safeExecute<T>(
  fn: () => Promise<T>,
  fallbackValue: T,
  context?: string
): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    const ctx = context ? `（${context}）` : '';
    console.error(`全局异常捕获${ctx}:`, error.message, error.stack);
    return fallbackValue;
  }
}

/**
 * 批量操作执行器
 * 对列表中的每个项执行操作，单个项失败不影响其他项
 * @param items 要处理的项目列表
 * @param action 对每个项执行的操作
 * @param getItemName 获取项目名称的函数（用于日志）
 */
export async function batchExecute<T, R>(
  items: T[],
  action: (item: T, index: number) => Promise<R>,
  getItemName: (item: T) => string = (item) => String(item)
): Promise<{
  results: { item: T; index: number; result: R; success: boolean }[];
  failures: { item: T; index: number; error: string }[];
}> {
  const results: { item: T; index: number; result: R; success: boolean }[] = [];
  const failures: { item: T; index: number; error: string }[] = [];

  for (let i = 0; i < items.length; i++) {
    try {
      const result = await action(items[i], i);
      results.push({ item: items[i], index: i, result, success: true });
    } catch (error: any) {
      console.error(`处理"${getItemName(items[i])}"失败:`, error.message);
      failures.push({ item: items[i], index: i, error: error.message });
    }
  }

  return { results, failures };
}
