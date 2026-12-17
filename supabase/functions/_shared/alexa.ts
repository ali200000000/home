import forge from 'npm:node-forge@1.3.2';

const ALEXA_CERT_HOST = 's3.amazonaws.com';
const ALEXA_CERT_PATH = '/echo.api/';
const MAX_REQUEST_AGE_MS = 150_000;

export const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
  .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

export const randomToken = (bytes = 32) => {
  const value = new Uint8Array(bytes);
  crypto.getRandomValues(value);
  return base64Url(value);
};

export const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
};

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
export const escapeSsml = escapeHtml;

const certificateUrl = (header: string | null) => {
  if (!header) throw new Error('Alexa-Zertifikat fehlt.');
  const parsed = new URL(header);
  // URL normalisiert . und .. im Pfad automatisch.
  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== ALEXA_CERT_HOST || parsed.port && parsed.port !== '443' || !parsed.pathname.startsWith(ALEXA_CERT_PATH)) {
    throw new Error('Ungültige Alexa-Zertifikats-URL.');
  }
  return parsed.toString();
};

const parseCertificates = (pem: string) => {
  const blocks = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) || [];
  if (!blocks.length) throw new Error('Alexa-Zertifikatskette ist ungültig.');
  return blocks.map(block => forge.pki.certificateFromPem(block));
};

const certificateHasAlexaName = (certificate: forge.pki.Certificate) => {
  const extension = certificate.getExtension('subjectAltName') as { altNames?: Array<{ type: number; value: string }> } | null;
  return Boolean(extension?.altNames?.some(name => name.type === 2 && name.value === 'echo-api.amazon.com'));
};

/** Prüft Zertifikatsquelle, Zertifikatskette, Signatur und Replay-Zeitfenster. */
export const verifyAlexaRequest = async (request: Request, rawBody: string, requestTimestamp: string) => {
  const certUrl = certificateUrl(request.headers.get('SignatureCertChainUrl'));
  const signature = request.headers.get('Signature-256');
  if (!signature) throw new Error('Alexa-Signatur fehlt.');
  const timestamp = Date.parse(requestTimestamp);
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() - timestamp) > MAX_REQUEST_AGE_MS) throw new Error('Alexa-Anfrage ist abgelaufen.');

  const certificateResponse = await fetch(certUrl);
  if (!certificateResponse.ok) throw new Error('Alexa-Zertifikat konnte nicht geladen werden.');
  const certificates = parseCertificates(await certificateResponse.text());
  const leaf = certificates[0];
  if (!certificateHasAlexaName(leaf)) throw new Error('Alexa-Zertifikat gehört nicht zu Alexa.');
  const now = new Date();
  if (now < leaf.validity.notBefore || now > leaf.validity.notAfter) throw new Error('Alexa-Zertifikat ist nicht gültig.');

  // Die Kette stammt ausschließlich von der fest verdrahteten Alexa-S3-Adresse.
  // forge validiert zusätzlich alle Signaturen innerhalb dieser Kette.
  const caStore = forge.pki.createCaStore([certificates.at(-1)!]);
  forge.pki.verifyCertificateChain(caStore, certificates);
  const digest = forge.md.sha256.create();
  digest.update(rawBody, 'utf8');
  if (!leaf.publicKey.verify(digest.digest().bytes(), forge.util.decode64(signature))) throw new Error('Alexa-Signatur ist ungültig.');
};

export const getServiceRoleKey = () => {
  const directlyConfigured = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY');
  if (directlyConfigured) return directlyConfigured;
  const namedKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (namedKeys) {
    try {
      const values = JSON.parse(namedKeys) as Record<string, string>;
      if (values.default) return values.default;
    } catch { /* Die hilfreiche Fehlermeldung unten ist präziser. */ }
  }
  throw new Error('SUPABASE_SERVICE_ROLE_KEY ist für die Alexa-Integration nicht gesetzt.');
};
