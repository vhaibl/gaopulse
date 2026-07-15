import axios from 'axios';
import { getServiceClient, getAnonClient } from '../config/db';
import { encryptToken } from '../utils/encryption';
import { logger } from '../utils/logger';

const GITCODE_AUTHORIZE_URL = 'https://gitcode.com/oauth/authorize';
const GITCODE_TOKEN_URL = 'https://gitcode.com/oauth/token';
const GITCODE_USER_URL = 'https://api.gitcode.com/api/v5/user';
const OAUTH_SCOPE = 'all_repository all_pr';

export interface GitCodeTokenResponse {
  access_token: string;
  token_type: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  created_at?: number;
}

export interface GitCodeUserInfo {
  id: number;
  login: string;
  name: string | null;
  email: string | null;
  avatar_url: string | null;
  html_url?: string;
  web_url?: string;
}

export interface OAuthSessionResult {
  user: {
    id: string;
    email: string;
    name: string;
    avatar_url: string | null;
  };
  session: {
    access_token: string;
    refresh_token: string;
    expires_at: number;
  };
}

export class GitCodeOAuthService {
  private getClientId(): string {
    const id = process.env.GITCODE_CLIENT_ID;
    if (!id) throw new Error('GITCODE_CLIENT_ID is not set');
    return id;
  }

  private getClientSecret(): string {
    const secret = process.env.GITCODE_CLIENT_SECRET;
    if (!secret) throw new Error('GITCODE_CLIENT_SECRET is not set');
    return secret;
  }

  private getRedirectUri(): string {
    const uri = process.env.GITCODE_REDIRECT_URI;
    if (!uri) throw new Error('GITCODE_REDIRECT_URI is not set');
    return uri;
  }

  getAuthorizationUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.getClientId(),
      redirect_uri: this.getRedirectUri(),
      response_type: 'code',
      scope: OAUTH_SCOPE,
      state,
    });
    return `${GITCODE_AUTHORIZE_URL}?${params.toString()}`;
  }

  async exchangeCodeForToken(code: string): Promise<GitCodeTokenResponse> {
    try {
      const params = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: this.getClientId(),
        client_secret: this.getClientSecret(),
        redirect_uri: this.getRedirectUri(),
      });
      const response = await axios.post(GITCODE_TOKEN_URL, params.toString(), {
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      });
      return response.data;
    } catch (error: any) {
      const msg =
        error?.response?.data?.error_message ||
        error?.response?.data?.error_description ||
        error?.response?.data?.error ||
        error?.message ||
        'Token exchange failed';
      throw new Error(`GitCode token exchange failed: ${msg}`);
    }
  }

  async getUserInfo(accessToken: string): Promise<GitCodeUserInfo> {
    try {
      const response = await axios.get(GITCODE_USER_URL, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      });
      return response.data;
    } catch (error: any) {
      const msg =
        error?.response?.data?.error_message ||
        error?.response?.data?.message ||
        error?.message ||
        'User info fetch failed';
      throw new Error(`GitCode user info fetch failed: ${msg}`);
    }
  }

  async storeOAuthTokens(
    userId: string,
    gitcodeUser: GitCodeUserInfo,
    tokens: GitCodeTokenResponse
  ): Promise<void> {
    const admin = getServiceClient();

    const encryptedAccessToken = tokens.access_token
      ? encryptToken(tokens.access_token)
      : null;
    const encryptedRefreshToken = tokens.refresh_token
      ? encryptToken(tokens.refresh_token)
      : null;
    const expiresAt = tokens.expires_in
      ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
      : null;

    const { error } = await admin.from('oauth_identities').upsert(
      {
        user_id: userId,
        provider: 'gitcode',
        provider_user_id: String(gitcodeUser.id),
        provider_login: gitcodeUser.login,
        provider_email: gitcodeUser.email,
        avatar_url: gitcodeUser.avatar_url,
        profile_url: gitcodeUser.html_url || gitcodeUser.web_url,
        access_token_encrypted: encryptedAccessToken,
        refresh_token_encrypted: encryptedRefreshToken,
        expires_at: expiresAt,
      },
      { onConflict: 'provider,provider_user_id' }
    );

    if (error) {
      logger.error('Failed to store OAuth tokens:', error);
      throw new Error(`Failed to store OAuth tokens: ${error.message}`);
    }
  }

  async handleOAuthCallback(code: string): Promise<OAuthSessionResult> {
    const admin = getServiceClient();
    const anon = getAnonClient();

    const tokens = await this.exchangeCodeForToken(code);
    if (!tokens.access_token) {
      throw new Error('No access_token in GitCode token response');
    }

    const gitcodeUser = await this.getUserInfo(tokens.access_token);
    logger.info(
      `GitCode OAuth user: ${gitcodeUser.login} (id=${gitcodeUser.id})`
    );

    const email = gitcodeUser.email || `${gitcodeUser.login}@gitcode.com`;

    const { data: linkData, error: linkError } =
      await admin.auth.admin.generateLink({
        type: 'magiclink',
        email,
        options: {
          data: {
            name: gitcodeUser.name || gitcodeUser.login,
            username: gitcodeUser.login,
            provider: 'gitcode',
            gitcode_id: String(gitcodeUser.id),
            avatar_url: gitcodeUser.avatar_url,
          },
        },
      });

    if (linkError) {
      throw new Error(`Failed to generate auth link: ${linkError.message}`);
    }

    const userId = linkData.user.id;
    const hashedToken = linkData.properties?.hashed_token;
    if (!hashedToken) {
      throw new Error('No hashed_token in generateLink response');
    }

    const { data: sessionData, error: sessionError } =
      await anon.auth.verifyOtp({
        token_hash: hashedToken,
        type: 'magiclink',
      });

    if (sessionError) {
      throw new Error(`Failed to verify OTP: ${sessionError.message}`);
    }

    if (!sessionData.session) {
      throw new Error('No session returned from verifyOtp');
    }

    await this.storeOAuthTokens(userId, gitcodeUser, tokens);

    logger.info(`GitCode OAuth login successful for user ${userId} (${email})`);

    return {
      user: {
        id: userId,
        email,
        name: gitcodeUser.name || gitcodeUser.login,
        avatar_url: gitcodeUser.avatar_url,
      },
      session: {
        access_token: sessionData.session.access_token,
        refresh_token: sessionData.session.refresh_token,
        expires_at: sessionData.session.expires_at as number,
      },
    };
  }
}

export const gitcodeOAuthService = new GitCodeOAuthService();
