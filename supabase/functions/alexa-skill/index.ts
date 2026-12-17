import { createClient } from 'npm:@supabase/supabase-js@2';
import { escapeSsml, getServiceRoleKey, sha256, verifyAlexaRequest } from '../_shared/alexa.ts';

type Envelope = {
  context?: { System?: { application?: { applicationId?: string }; user?: { accessToken?: string } } };
  session?: { application?: { applicationId?: string }; user?: { accessToken?: string } };
  request?: { type?: string; timestamp?: string; intent?: { name?: string; slots?: Record<string, { value?: string }> } };
};

const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} ist nicht gesetzt.`);
  return value;
};
const admin = () => createClient(env('SUPABASE_URL'), getServiceRoleKey(), { auth: { autoRefreshToken: false, persistSession: false } });
const response = (text: string) => ({ version: '1.0', response: { outputSpeech: { type: 'SSML', ssml: `<speak>${escapeSsml(text)}</speak>` }, shouldEndSession: true } });
const linkAccount = () => ({ version: '1.0', response: { outputSpeech: { type: 'SSML', ssml: '<speak>Bitte verbinde zuerst dein Mealy-Konto in der Alexa App.</speak>' }, card: { type: 'LinkAccount' }, shouldEndSession: true } });

const userForAccessToken = async (token: string) => {
  const { data, error } = await admin().from('alexa_oauth_tokens').select('user_id').eq('access_token_hash', await sha256(token)).is('revoked_at', null).gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.user_id || null;
};
const addShoppingItem = async (userId: string, item: string) => {
  const { error } = await admin().rpc('alexa_update_shopping_item', { p_user_id: userId, p_action: 'add', p_item: item });
  if (error) throw new Error(error.message);
};

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const rawBody = await request.text();
  let envelope: Envelope;
  try { envelope = JSON.parse(rawBody) as Envelope; }
  catch { return new Response('Malformed JSON', { status: 400 }); }
  try {
    await verifyAlexaRequest(request, rawBody, envelope.request?.timestamp || '');
    const actualSkillId = envelope.context?.System?.application?.applicationId || envelope.session?.application?.applicationId;
    if (actualSkillId !== env('ALEXA_SKILL_ID')) return new Response('Wrong skill', { status: 400 });
    if (envelope.request?.type === 'SessionEndedRequest') return Response.json({ version: '1.0', response: {} });
    const accessToken = envelope.context?.System?.user?.accessToken || envelope.session?.user?.accessToken;
    const userId = accessToken ? await userForAccessToken(accessToken) : null;
    if (!userId) return Response.json(linkAccount());
    const intent = envelope.request?.intent;
    if (intent?.name === 'AddShoppingItemIntent') {
      const item = intent.slots?.item?.value?.trim();
      if (!item) return Response.json(response('Welchen Artikel soll ich auf die Einkaufsliste schreiben?'));
      await addShoppingItem(userId, item);
      return Response.json(response(`${item} ist auf deiner Einkaufsliste.`));
    }
    return Response.json(response('Sage zum Beispiel: Schreib Milch auf die Einkaufsliste.'));
  } catch (error) {
    console.error(error);
    return new Response('Invalid Alexa request', { status: 400 });
  }
});
