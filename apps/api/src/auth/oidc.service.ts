import { Inject, Injectable } from "@nestjs/common";
import { oidcSettings, type ApiEnv } from "@7chat/config";
import type * as OpenIdClient from "openid-client";
import { API_ENV } from "../env";
import {
  OIDC_SCOPES,
  OidcFlowError,
  authorizationErrorCode,
  identityFromClaims,
  type OidcIdentity,
  type OidcTransaction,
} from "./oidc-flow";

export interface OidcStart {
  url: string;
  transaction: OidcTransaction;
}

@Injectable()
export class OidcService {
  private configuration: Promise<OpenIdClient.Configuration> | null = null;

  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}

  async begin(): Promise<OidcStart> {
    const settings = this.settings();
    const client = await this.library();
    const config = await this.discovered(client, settings);
    const codeVerifier = client.randomPKCECodeVerifier();
    const state = client.randomState();
    const nonce = client.randomNonce();
    const url = client.buildAuthorizationUrl(config, {
      redirect_uri: settings.redirectUri,
      scope: OIDC_SCOPES,
      code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
      code_challenge_method: "S256",
      state,
      nonce,
    });
    const issuer = new URL(settings.issuer);
    if (url.protocol !== issuer.protocol || url.host !== issuer.host) {
      throw new OidcFlowError("invalid");
    }
    return { url: url.href, transaction: { state, nonce, codeVerifier } };
  }

  async finish(callbackUrl: URL, transaction: OidcTransaction | null): Promise<OidcIdentity> {
    if (!transaction) throw new OidcFlowError("invalid");
    const error = callbackUrl.searchParams.get("error");
    if (error) throw new OidcFlowError(authorizationErrorCode(error));
    const settings = this.settings();
    const client = await this.library();
    const config = await this.discovered(client, settings);
    const tokens = await client.authorizationCodeGrant(config, callbackUrl, {
      pkceCodeVerifier: transaction.codeVerifier,
      expectedState: transaction.state,
      expectedNonce: transaction.nonce,
      idTokenExpected: true,
    });
    const claims = tokens.claims();
    if (!claims) throw new OidcFlowError("invalid");
    return identityFromClaims(claims as Record<string, unknown>, settings.issuer);
  }

  private settings() {
    const settings = oidcSettings(this.env);
    if (!settings) throw new OidcFlowError("unavailable");
    return settings;
  }

  private library(): Promise<typeof OpenIdClient> {
    return import("openid-client");
  }

  private discovered(
    client: typeof OpenIdClient,
    settings: { issuer: string; clientId: string },
  ): Promise<OpenIdClient.Configuration> {
    if (!this.configuration) {
      const pending = client.discovery(
        new URL(settings.issuer),
        settings.clientId,
        { token_endpoint_auth_method: "none" },
        client.None(),
        {
          timeout: 8,
          execute: settings.issuer.startsWith("https://") ? undefined : [client.allowInsecureRequests],
        },
      );
      this.configuration = pending;
      pending.catch(() => {
        if (this.configuration === pending) this.configuration = null;
      });
    }
    return this.configuration;
  }
}
