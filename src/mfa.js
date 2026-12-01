function disabled() { throw Object.assign(new Error('MFA is disabled for this application'), { code: 'MFA_DISABLED' }); }

export function encryptMfaSecret() { return disabled(); }
export function decryptMfaSecret() { return disabled(); }
export function generateMfaSecret() { return disabled(); }
export async function qrCodeDataUrl() { return disabled(); }
export function verifyMfaCode() { return false; }
