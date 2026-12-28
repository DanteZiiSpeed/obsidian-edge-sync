import { describe, expect, it } from 'vitest';
import {
  PBKDF2_ITERATIONS,
  createKeyCheck,
  deriveMasterKeys,
  generateRecoveryKey,
  generateSalt,
  hashAuthSecret,
  isValidRecoveryKey,
  normalizeUsername,
  parseRecoveryKey,
  unwrapVaultKey,
  verifyAuthSecretHash,
  verifyKeyCheck,
  wrapVaultKey,
} from '../src/index.js';

describe('Zero-knowledge master password derivation & recovery', () => {
  it('derives deterministic authSecret and vaultKey with default 200,000 PBKDF2 iterations', async () => {
    expect(PBKDF2_ITERATIONS).toBe(200_000);
    const salt = generateSalt();

    const k1 = await deriveMasterKeys({
      username: '  Alice@Example.com ',
      masterPassword: 'correct-horse-battery-staple',
      salt,
    });
    const k2 = await deriveMasterKeys({
      username: 'alice@example.com',
      masterPassword: 'correct-horse-battery-staple',
      salt,
    });

    expect(normalizeUsername('  Alice@Example.com ')).toBe('alice@example.com');
    expect(k1.masterKey.byteLength).toBe(32);
    expect(k1.vaultKey.byteLength).toBe(32);
    expect(k1.authSecret).toBe(k2.authSecret);
    expect(Array.from(k1.vaultKey)).toEqual(Array.from(k2.vaultKey));
    expect(Array.from(k1.masterKey)).toEqual(Array.from(k2.masterKey));

    // Domain separation: vaultKey must differ from masterKey and authSecret
    expect(Array.from(k1.vaultKey)).not.toEqual(Array.from(k1.masterKey));
  });

  it('produces completely different keys for different password, username, or salt', async () => {
    const salt1 = generateSalt();
    const salt2 = generateSalt();

    const base = await deriveMasterKeys({
      username: 'alice',
      masterPassword: 'password-1',
      salt: salt1,
      iterations: 1000,
    });
    const diffPwd = await deriveMasterKeys({
      username: 'alice',
      masterPassword: 'password-2',
      salt: salt1,
      iterations: 1000,
    });
    const diffUser = await deriveMasterKeys({
      username: 'bob',
      masterPassword: 'password-1',
      salt: salt1,
      iterations: 1000,
    });
    const diffSalt = await deriveMasterKeys({
      username: 'alice',
      masterPassword: 'password-1',
      salt: salt2,
      iterations: 1000,
    });

    expect(base.authSecret).not.toBe(diffPwd.authSecret);
    expect(base.authSecret).not.toBe(diffUser.authSecret);
    expect(base.authSecret).not.toBe(diffSalt.authSecret);
    expect(Array.from(base.vaultKey)).not.toEqual(Array.from(diffPwd.vaultKey));
    expect(Array.from(base.vaultKey)).not.toEqual(Array.from(diffUser.vaultKey));
    expect(Array.from(base.vaultKey)).not.toEqual(Array.from(diffSalt.vaultKey));
  });

  it('hashes and verifies authSecret with server salt in constant time', async () => {
    const serverSalt = generateSalt();
    const authSecret = 'test-auth-secret-base64url';
    const hash = await hashAuthSecret(authSecret, serverSalt);

    expect(hash).not.toContain(authSecret);
    expect(await verifyAuthSecretHash(authSecret, serverSalt, hash)).toBe(true);
    expect(await verifyAuthSecretHash('wrong-secret', serverSalt, hash)).toBe(false);
    expect(await verifyAuthSecretHash(authSecret, generateSalt(), hash)).toBe(false);
  });

  it('generates grouped Base32 Recovery Key and wraps/unwraps vaultKey accurately', async () => {
    const recoveryKey = generateRecoveryKey();
    // 32 bytes -> 52 Base32 chars -> 13 groups of 4 joined by '-'
    expect(recoveryKey.split('-')).toHaveLength(13);
    expect(isValidRecoveryKey(recoveryKey)).toBe(true);
    expect(parseRecoveryKey(recoveryKey).byteLength).toBe(32);

    // Lowercase and spaces should also parse cleanly
    const messyInput = recoveryKey.toLowerCase().replace(/-/g, ' ');
    expect(Array.from(parseRecoveryKey(messyInput))).toEqual(
      Array.from(parseRecoveryKey(recoveryKey)),
    );
    expect(isValidRecoveryKey('NOT-VALID-KEY')).toBe(false);

    const salt = generateSalt();
    const { masterKey, vaultKey } = await deriveMasterKeys({
      username: 'alice',
      masterPassword: 'my-secret-password',
      salt,
      iterations: 1000,
    });

    // Wrap with Recovery Key and recover vaultKey
    const recoveryWrapped = await wrapVaultKey(vaultKey, recoveryKey);
    const recoveredViaRecoveryKey = await unwrapVaultKey(recoveryWrapped, recoveryKey);
    expect(Array.from(recoveredViaRecoveryKey)).toEqual(Array.from(vaultKey));

    // Wrap with Master Key and unwrap
    const masterWrapped = await wrapVaultKey(vaultKey, masterKey);
    const recoveredViaMasterKey = await unwrapVaultKey(masterWrapped, masterKey);
    expect(Array.from(recoveredViaMasterKey)).toEqual(Array.from(vaultKey));

    // Wrong recovery key must fail to unwrap
    const wrongRecoveryKey = generateRecoveryKey();
    await expect(unwrapVaultKey(recoveryWrapped, wrongRecoveryKey)).rejects.toThrow();
  });

  it('blocks wrong master password immediately via keyCheck', async () => {
    const salt = generateSalt();
    const correct = await deriveMasterKeys({
      username: 'alice',
      masterPassword: 'correct-password',
      salt,
      iterations: 1000,
    });
    const wrong = await deriveMasterKeys({
      username: 'alice',
      masterPassword: 'wrong-password',
      salt,
      iterations: 1000,
    });

    const keyCheck = await createKeyCheck(correct.vaultKey);

    expect(await verifyKeyCheck(correct.vaultKey, keyCheck)).toBe(true);
    expect(await verifyKeyCheck(wrong.vaultKey, keyCheck)).toBe(false);
    expect(await verifyKeyCheck(correct.vaultKey, 'v1.corrupted.payload')).toBe(false);
  });
});
