export function isStubMode(): boolean {
  const value = process.env.USE_STUBS;
  if (value === undefined) {
    // On Vercel, default to local deterministic stubs unless an external ML_SERVICE_URL is configured.
    return process.env.VERCEL === '1' && !process.env.ML_SERVICE_URL?.trim();
  }
  return !['false', '0', 'no', 'off'].includes(value.trim().toLowerCase());
}

export function getMlServiceUrl(): string {
  return (process.env.ML_SERVICE_URL ?? 'http://127.0.0.1:8000').replace(/\/+$/, '');
}

export function getAllowedOrigins(): string[] {
  const configured = process.env.ALLOWED_ORIGINS;
  if (configured !== undefined) {
    return configured
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }
  if (process.env.VERCEL === '1') {
    const frontendUrl = process.env.FRONTEND_URL?.trim();
    return frontendUrl ? [frontendUrl.replace(/\/+$/, '')] : ['*'];
  }
  return ['http://localhost:3000', 'http://127.0.0.1:3000'];
}

export const SERVICE_VERSION = process.env.npm_package_version ?? '0.1.0';
