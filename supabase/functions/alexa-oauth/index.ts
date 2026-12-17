import { createClient } from 'npm:@supabase/supabase-js@2';
import { base64Url, escapeHtml, getServiceRoleKey, randomToken, sha256 } from '../_shared/alexa.ts';

type OAuthRequest = { clientId: string; redirectUri: string; state: string; codeChallenge: string; codeChallengeMethod: string };

const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} ist nicht gesetzt.`);
  return value;
};
const supabaseUrl = () => env('SUPABASE_URL');
const publicKey = () => Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || (() => { throw new Error('SUPABASE_ANON_KEY oder SUPABASE_PUBLISHABLE_KEY ist nicht gesetzt.'); })();
const serviceKey = () => getServiceRoleKey();
const oauthClientId = () => env('ALEXA_OAUTH_CLIENT_ID');
const oauthRedirectUri = () => env('ALEXA_OAUTH_REDIRECT_URI');
const oauthClientSecret = () => env('ALEXA_OAUTH_CLIENT_SECRET');
const authorizationCodeLifetime = 5 * 60 * 1000;
const accessTokenLifetime = 30 * 24 * 60 * 60 * 1000;
const refreshTokenLifetime = 365 * 24 * 60 * 60 * 1000;

const admin = () => createClient(supabaseUrl(), serviceKey(), { auth: { autoRefreshToken: false, persistSession: false } });
const userClient = () => createClient(supabaseUrl(), publicKey(), { auth: { autoRefreshToken: false, persistSession: false } });
const formResponse = (flow: OAuthRequest, error = '') => {
  const headers = new Headers();
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(`<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mealy mit Alexa verbinden</title><style>body{margin:0;background:#fffdf6;color:#20242a;font:16px system-ui,sans-serif}.card{box-sizing:border-box;max-width:440px;margin:8vh auto;padding:32px;border:1px solid #d9d5cc;border-radius:24px;background:#fff}h1{font-size:28px;margin:0 0 10px}p{line-height:1.5;color:#555b64}label{display:block;margin:18px 0 6px;font-weight:650}input{box-sizing:border-box;width:100%;padding:12px;border:1px solid #a9adb4;border-radius:10px;font:inherit}button{width:100%;margin-top:24px;padding:13px;border:0;border-radius:10px;background:#5968ad;color:white;font:700 16px system-ui}.error{color:#a42424;background:#fff0ef;padding:10px;border-radius:8px}</style></head><body><main class="card"><h1>Mealy mit Alexa verbinden</h1><p>Melde dich mit deinem Mealy-Konto an. Alexa darf danach nur Artikel zu deiner gemeinsamen Einkaufsliste hinzufügen.</p>${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}<form method="post"><input type="hidden" name="client_id" value="${escapeHtml(flow.clientId)}"><input type="hidden" name="redirect_uri" value="${escapeHtml(flow.redirectUri)}"><input type="hidden" name="state" value="${escapeHtml(flow.state)}"><input type="hidden" name="code_challenge" value="${escapeHtml(flow.codeChallenge)}"><input type="hidden" name="code_challenge_method" value="${escapeHtml(flow.codeChallengeMethod)}"><label for="email">E-Mail</label><input id="email" name="email" type="email" autocomplete="email" required><label for="password">Passwort</label><input id="password" name="password" type="password" autocomplete="current-password" required><button type="submit">Mit Alexa verbinden</button></form></main></body></html>`, { status: 200, headers });
};
const invalidRequest = (message: string) => new Response(JSON.stringify({ error: 'invalid_request', error_description: message }), { status: 400, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const tokenResponse = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const plus = (ms: number) => new Date(Date.now() + ms).toISOString();

const validateAuthorize = (params: URLSearchParams): OAuthRequest | string => {
  const flow = { clientId: params.get('client_id') || '', redirectUri: params.get('redirect_uri') || '', state: params.get('state') || '', codeChallenge: params.get('code_challenge') || '', codeChallengeMethod: params.get('code_challenge_method') || '' };
  if (params.get('response_type') !== 'code') return 'Nur der OAuth-Flow „authorization code“ wird unterstützt.';
  if (flow.clientId !== oauthClientId() || flow.redirectUri !== oauthRedirectUri()) return 'Alexa-Client oder Rücksprung-Adresse stimmt nicht.';
  if (!flow.state || !flow.codeChallenge || flow.codeChallengeMethod !== 'S256') return 'Diese Alexa-Verbindung benötigt PKCE mit S256.';
  return flow;
};
const clientIsValid = (params: URLSearchParams, request: Request) => {
  const basic = request.headers.get('authorization');
  const [clientId, clientSecret] = basic?.startsWith('Basic ') ? atob(basic.slice(6)).split(':', 2) : [params.get('client_id') || '', params.get('client_secret') || ''];
  return clientId === oauthClientId() && clientSecret === oauthClientSecret();
};
const issueTokens = async (userId: string) => {
  const accessToken = randomToken(); const refreshToken = randomToken();
  const { error } = await admin().from('alexa_oauth_tokens').insert({ user_id: userId, access_token_hash: await sha256(accessToken), refresh_token_hash: await sha256(refreshToken), expires_at: plus(accessTokenLifetime), refresh_expires_at: plus(refreshTokenLifetime) });
  if (error) throw new Error(`Alexa-Token konnte nicht gespeichert werden: ${error.message}`);
  return { access_token: accessToken, token_type: 'Bearer', expires_in: accessTokenLifetime / 1000, refresh_token: refreshToken };
};

Deno.serve(async request => {
  try {
    const url = new URL(request.url);
    const route = url.pathname.split('/').filter(Boolean).at(-1);
    if (route === 'authorize') {
      const params = request.method === 'POST' ? await request.formData().then(data => new URLSearchParams([...data.entries()].map(([key, value]) => [key, String(value)]))) : url.searchParams;
      const checked = validateAuthorize(params);
      if (typeof checked === 'string') return request.method === 'POST' ? formResponse({ clientId: params.get('client_id') || '', redirectUri: params.get('redirect_uri') || '', state: params.get('state') || '', codeChallenge: params.get('code_challenge') || '', codeChallengeMethod: params.get('code_challenge_method') || '' }, checked) : invalidRequest(checked);
      if (request.method === 'GET') return formResponse(checked);
      if (request.method !== 'POST') return new Response(null, { status: 405 });
      const email = params.get('email')?.trim() || ''; const password = params.get('password') || '';
      const { data, error } = await userClient().auth.signInWithPassword({ email, password });
      if (error || !data.user) return formResponse(checked, 'E-Mail oder Passwort ist nicht korrekt.');
      const { data: membership, error: membershipError } = await admin().from('app_members').select('user_id').eq('user_id', data.user.id).maybeSingle();
      if (membershipError || !membership) return formResponse(checked, 'Dieses Konto gehört nicht zum Mealy-Haushalt.');
      const code = randomToken();
      const { error: codeError } = await admin().from('alexa_oauth_authorization_codes').insert({ code_hash: await sha256(code), user_id: data.user.id, client_id: checked.clientId, redirect_uri: checked.redirectUri, code_challenge: checked.codeChallenge, expires_at: plus(authorizationCodeLifetime) });
      if (codeError) throw new Error(codeError.message);
      const redirect = new URL(checked.redirectUri); redirect.searchParams.set('code', code); redirect.searchParams.set('state', checked.state);
      return Response.redirect(redirect, 302);
    }
    if (route === 'token') {
      if (request.method !== 'POST') return new Response(null, { status: 405 });
      const params = new URLSearchParams(await request.text());
      if (!clientIsValid(params, request)) return tokenResponse({ error: 'invalid_client' }, 401);
      if (params.get('grant_type') === 'authorization_code') {
        const code = params.get('code') || ''; const verifier = params.get('code_verifier') || '';
        const { data: row, error } = await admin().from('alexa_oauth_authorization_codes').select('*').eq('code_hash', await sha256(code)).maybeSingle();
        if (error || !row || new Date(row.expires_at) <= new Date() || row.client_id !== oauthClientId() || row.redirect_uri !== params.get('redirect_uri')) return tokenResponse({ error: 'invalid_grant' }, 400);
        const challenge = base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
        if (challenge !== row.code_challenge) return tokenResponse({ error: 'invalid_grant' }, 400);
        await admin().from('alexa_oauth_authorization_codes').delete().eq('code_hash', row.code_hash);
        return tokenResponse(await issueTokens(row.user_id));
      }
      if (params.get('grant_type') === 'refresh_token') {
        const refreshHash = await sha256(params.get('refresh_token') || '');
        const { data: row, error } = await admin().from('alexa_oauth_tokens').select('*').eq('refresh_token_hash', refreshHash).is('revoked_at', null).maybeSingle();
        if (error || !row || new Date(row.refresh_expires_at) <= new Date()) return tokenResponse({ error: 'invalid_grant' }, 400);
        await admin().from('alexa_oauth_tokens').update({ revoked_at: new Date().toISOString() }).eq('id', row.id);
        return tokenResponse(await issueTokens(row.user_id));
      }
      return tokenResponse({ error: 'unsupported_grant_type' }, 400);
    }
    return new Response('Not found', { status: 404 });
  } catch (error) {
    console.error(error);
    return tokenResponse({ error: 'server_error' }, 500);
  }
});
