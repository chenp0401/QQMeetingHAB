import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import CryptoJS from 'crypto-js';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

// Token存储文件路径
const TOKEN_FILE_PATH = path.join(__dirname, '../../.token_store.enc');

// 腾讯会议API基础配置
const API_BASE = 'https://api.meeting.qq.com';

// Token缓存
interface TokenInfo {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  refreshExpiresAt: number;
}

// 加密存储键
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'default-encryption-key-32ch';

/**
 * 加密数据
 */
function encrypt(data: string): string {
  return CryptoJS.AES.encrypt(data, ENCRYPTION_KEY).toString();
}

/**
 * 解密数据
 */
function decrypt(encryptedData: string): string {
  const bytes = CryptoJS.AES.decrypt(encryptedData, ENCRYPTION_KEY);
  return bytes.toString(CryptoJS.enc.Utf8);
}

/**
 * 安全存储Token（加密后写入文件）
 */
export function storeToken(tokenInfo: TokenInfo): void {
  try {
    const encrypted = encrypt(JSON.stringify(tokenInfo));
    fs.writeFileSync(TOKEN_FILE_PATH, encrypted, 'utf-8');
  } catch (error) {
    console.error('Token存储失败:', error);
  }
}

/**
 * 读取存储的Token（从加密文件读取）
 */
export function getStoredToken(): TokenInfo | null {
  try {
    if (!fs.existsSync(TOKEN_FILE_PATH)) return null;
    const encrypted = fs.readFileSync(TOKEN_FILE_PATH, 'utf-8');
    if (!encrypted) return null;
    const decrypted = decrypt(encrypted);
    return JSON.parse(decrypted) as TokenInfo;
  } catch {
    return null;
  }
}

/**
 * 清除存储的Token
 */
export function clearToken(): void {
  try {
    if (fs.existsSync(TOKEN_FILE_PATH)) {
      fs.unlinkSync(TOKEN_FILE_PATH);
    }
  } catch (error) {
    console.error('Token清除失败:', error);
  }
}

/**
 * 腾讯会议API客户端类
 */
export class TencentMeetingClient {
  private axiosInstance: AxiosInstance;
  private corpId: string;
  private secret: string;
  private tokenInfo: TokenInfo | null = null;

  constructor(corpId?: string, secret?: string) {
    this.corpId = corpId || process.env.TENCENT_MEETING_CORP_ID || '';
    this.secret = secret || process.env.TENCENT_MEETING_SECRET || '';

    this.axiosInstance = axios.create({
      baseURL: API_BASE,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // 请求拦截器：自动附加Token
    this.axiosInstance.interceptors.request.use(async (config) => {
      const token = await this.getAccessToken();
      if (token) {
        config.headers['Authorization'] = `Bearer ${token}`;
      }
      return config;
    });

    // 响应拦截器：处理Token过期
    this.axiosInstance.interceptors.response.use(
      (response) => response,
      async (error) => {
        const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean };
        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;
          const newToken = await this.refreshAccessToken();
          if (newToken && originalRequest.headers) {
            originalRequest.headers['Authorization'] = `Bearer ${newToken}`;
            return this.axiosInstance(originalRequest);
          }
        }
        return Promise.reject(error);
      }
    );
  }

  /**
   * 获取Access Token
   */
  async getAccessToken(): Promise<string | null> {
    // 检查缓存中的Token是否有效
    const storedToken = getStoredToken();
    if (storedToken && storedToken.expiresAt > Date.now()) {
      this.tokenInfo = storedToken;
      return storedToken.accessToken;
    }

    // Token过期或不存在，尝试刷新
    if (storedToken?.refreshToken && storedToken.refreshExpiresAt > Date.now()) {
      return await this.refreshAccessToken();
    }

    // 获取新Token
    return await this.fetchNewToken();
  }

  /**
   * 从API获取新Token
   */
  private async fetchNewToken(): Promise<string | null> {
    try {
      const response = await axios.get(`${API_BASE}/cgi-bin/gettoken`, {
        params: {
          corpid: this.corpId,
          corpsecret: this.secret,
        },
      });

      const { access_token, expires_in, refresh_token, refresh_expires_in } = response.data;

      const tokenInfo: TokenInfo = {
        accessToken: access_token,
        refreshToken: refresh_token,
        expiresAt: Date.now() + expires_in * 1000,
        refreshExpiresAt: Date.now() + refresh_expires_in * 1000,
      };

      storeToken(tokenInfo);
      this.tokenInfo = tokenInfo;
      return access_token;
    } catch (error) {
      console.error('获取Token失败:', error);
      return null;
    }
  }

  /**
   * 刷新Access Token
   */
  private async refreshAccessToken(): Promise<string | null> {
    try {
      const storedToken = getStoredToken();
      if (!storedToken?.refreshToken) return await this.fetchNewToken();

      const response = await axios.get(`${API_BASE}/cgi-bin/refreshtoken`, {
        params: {
          corpid: this.corpId,
          refresh_token: storedToken.refreshToken,
        },
      });

      const { access_token, expires_in, refresh_token, refresh_expires_in } = response.data;

      const tokenInfo: TokenInfo = {
        accessToken: access_token,
        refreshToken: refresh_token,
        expiresAt: Date.now() + expires_in * 1000,
        refreshExpiresAt: Date.now() + refresh_expires_in * 1000,
      };

      storeToken(tokenInfo);
      this.tokenInfo = tokenInfo;
      return access_token;
    } catch (error) {
      console.error('刷新Token失败:', error);
      clearToken();
      return null;
    }
  }

  /**
   * 创建部门
   * API文档: https://cloud.tencent.com/document/product/1095/60794
   */
  async createDepartment(params: {
    name: string;
    parentId?: string;
    order?: number;
  }): Promise<{ deptId: string; errMsg?: string }> {
    try {
      const response = await this.axiosInstance.post(
        `${API_BASE}/cgi-bin/department/create`,
        {
          name: params.name,
          parentid: params.parentId || 1, // 默认根部门
          order: params.order || 0,
        }
      );
      return { deptId: response.data.dept_id };
    } catch (error: any) {
      return { deptId: '', errMsg: error.response?.data?.errmsg || error.message };
    }
  }

  /**
   * 更新部门
   * API文档: https://cloud.tencent.com/document/product/1095/60805
   */
  async updateDepartment(params: {
    deptId: string;
    name?: string;
    parentId?: string;
  }): Promise<{ success: boolean; errMsg?: string }> {
    try {
      await this.axiosInstance.post(
        `${API_BASE}/cgi-bin/department/update`,
        {
          dept_id: params.deptId,
          name: params.name,
          parentid: params.parentId,
        }
      );
      return { success: true };
    } catch (error: any) {
      return { success: false, errMsg: error.response?.data?.errmsg || error.message };
    }
  }

  /**
   * 删除部门
   * API文档: https://cloud.tencent.com/document/product/1095/60806
   */
  async deleteDepartment(deptId: string): Promise<{ success: boolean; errMsg?: string }> {
    try {
      await this.axiosInstance.get(
        `${API_BASE}/cgi-bin/department/delete`,
        { params: { dept_id: deptId } }
      );
      return { success: true };
    } catch (error: any) {
      return { success: false, errMsg: error.response?.data?.errmsg || error.message };
    }
  }

  /**
   * 创建用户
   * API文档: https://cloud.tencent.com/document/product/1095/43675
   */
  async createUser(params: {
    name: string;
    mobile: string;
    deptId: string;
    email?: string;
    userId?: string;
  }): Promise<{ userId: string; errMsg?: string }> {
    try {
      const response = await this.axiosInstance.post(
        `${API_BASE}/cgi-bin/user/create`,
        {
          name: params.name,
          mobile: params.mobile,
          dept_id: [params.deptId],
          email: params.email,
          userid: params.userId || params.mobile,
        }
      );
      return { userId: response.data.userid };
    } catch (error: any) {
      return { userId: '', errMsg: error.response?.data?.errmsg || error.message };
    }
  }

  /**
   * 更新用户
   * API文档: https://cloud.tencent.com/document/product/1095/93441
   */
  async updateUser(params: {
    userId: string;
    name?: string;
    mobile?: string;
    deptId?: string;
    email?: string;
  }): Promise<{ success: boolean; errMsg?: string }> {
    try {
      const data: any = { userid: params.userId };
      if (params.name) data.name = params.name;
      if (params.mobile) data.mobile = params.mobile;
      if (params.deptId) data.dept_id = [params.deptId];
      if (params.email) data.email = params.email;

      await this.axiosInstance.post(
        `${API_BASE}/cgi-bin/user/update`,
        data
      );
      return { success: true };
    } catch (error: any) {
      return { success: false, errMsg: error.response?.data?.errmsg || error.message };
    }
  }

  /**
   * 删除用户
   * API文档: https://cloud.tencent.com/document/product/1095/93436
   */
  async deleteUser(userId: string): Promise<{ success: boolean; errMsg?: string }> {
    try {
      await this.axiosInstance.get(
        `${API_BASE}/cgi-bin/user/delete`,
        { params: { userid: userId } }
      );
      return { success: true };
    } catch (error: any) {
      return { success: false, errMsg: error.response?.data?.errmsg || error.message };
    }
  }

  /**
   * 获取部门列表
   */
  async getDepartments(parentId?: string): Promise<any[]> {
    try {
      const response = await this.axiosInstance.get(
        `${API_BASE}/cgi-bin/department/list`,
        { params: { id: parentId || 1 } }
      );
      return response.data.department || [];
    } catch {
      return [];
    }
  }

  /**
   * 获取用户列表
   */
  async getUsers(deptId: string): Promise<any[]> {
    try {
      const response = await this.axiosInstance.get(
        `${API_BASE}/cgi-bin/user/list`,
        { params: { department_id: deptId } }
      );
      return response.data.userlist || [];
    } catch {
      return [];
    }
  }
}

// 导出单例
let clientInstance: TencentMeetingClient | null = null;

export function getClient(corpId?: string, secret?: string): TencentMeetingClient {
  if (!clientInstance) {
    clientInstance = new TencentMeetingClient(corpId, secret);
  }
  return clientInstance;
}

export function resetClient(): void {
  clientInstance = null;
  clearToken();
}
