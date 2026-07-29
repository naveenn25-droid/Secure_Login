import crypto from 'crypto';
import http from 'https';
import { logger } from './logger';

/**
 * Checks Have I Been Pwned k-anonymity API to see if a password has appeared in data breaches.
 * Uses a circuit breaker (2s timeout, fails open with warning log).
 */
export async function isPasswordPwned(password: string): Promise<boolean> {
  try {
    const sha1Hash = crypto.createHash('sha1').update(password).digest('hex').toUpperCase();
    const prefix = sha1Hash.substring(0, 5);
    const suffix = sha1Hash.substring(5);

    const data = await new Promise<string>((resolve, reject) => {
      const req = http.get(
        `https://api.pwnedpasswords.com/range/${prefix}`,
        { headers: { 'User-Agent': 'SecureAuthApp-HIBP-Check' }, timeout: 2000 },
        (res) => {
          if (res.statusCode !== 200) {
            return reject(new Error(`HIBP API returned status code ${res.statusCode}`));
          }
          let body = '';
          res.on('data', (chunk) => (body += chunk));
          res.on('end', () => resolve(body));
        }
      );

      req.on('error', (err) => reject(err));
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('HIBP API request timed out'));
      });
    });

    const lines = data.split('\r\n');
    for (const line of lines) {
      const [hashSuffix, countStr] = line.split(':');
      if (hashSuffix === suffix) {
        const count = parseInt(countStr, 10);
        logger.warn({ count }, 'Password found in HIBP breach database');
        return true;
      }
    }

    return false;
  } catch (error) {
    logger.warn({ error: (error as Error).message }, 'HIBP check failed or timed out. Failing open per security policy.');
    return false;
  }
}
