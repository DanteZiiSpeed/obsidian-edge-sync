/**
 * Core protocol constants for Obsidian Edge Sync.
 * Pure Web Standard — zero Node.js runtime dependencies.
 */

export const PROTOCOL_VERSION = 1 as const;

/** Canonical Obsidian Community Plugin ID (no prohibited `obsidian-` prefix). */
export const PLUGIN_ID = 'edge-sync';

/** Current release version shared across protocol, server, and plugin. */
export const APP_VERSION = '0.3.6';

/** Canonical GitHub repository slug (`owner/repo`). */
export const GITHUB_REPO = 'DanteZiiSpeed/obsidian-edge-sync';

/** Default plaintext chunk size for notes & small files: 512 KiB (524,288 bytes). */
export const CHUNK_SIZE = 512 * 1024;

/** Adaptive plaintext chunk size for large files (> 2 MiB): 2 MiB (reduces Worker requests by 75%). */
export const LARGE_CHUNK_SIZE = 2 * 1024 * 1024;

/** Threshold separating fast-lane small files from bulk large files & adaptive 2 MiB chunking. */
export const LARGE_FILE_CHUNK_THRESHOLD_BYTES = 2 * 1024 * 1024;

/** Version byte (1) + AES-GCM IV (12) + AES-GCM Auth Tag (16) = 29 bytes. */
export const CHUNK_ENCRYPTION_OVERHEAD_BYTES = 29;

/** Maximum accepted encrypted chunk payload size on the server (2 MiB + safety margin; compatible with 512 KiB). */
export const MAX_ENCRYPTED_CHUNK_BYTES = LARGE_CHUNK_SIZE + 64;

/** Hard upper bound for a single synced file: 200 MiB. */
export const MAX_SINGLE_FILE_MB = 200;
export const MAX_SINGLE_FILE_BYTES = MAX_SINGLE_FILE_MB * 1024 * 1024;

/** Soft mobile warning threshold: above 50 MB warns about WebView memory pressure. */
export const MOBILE_SOFT_WARN_FILE_MB = 50;

/** Maximum number of historical versions retained per normal pathId (<= 10 MiB) in VaultDO. */
export const MAX_HISTORY_VERSIONS = 10;

/** Files larger than 10 MiB retain only the latest version (sync-first, light storage). */
export const LARGE_FILE_HISTORY_THRESHOLD_BYTES = 10 * 1024 * 1024;
export const LARGE_FILE_MAX_HISTORY_VERSIONS = 1;

/** Soft-delete tombstone retention period in days before DO Alarm GC purges it. */
export const TOMBSTONE_TTL_DAYS = 14;

/** Soft-delete tombstone retention period in milliseconds. */
export const TOMBSTONE_TTL_MS = TOMBSTONE_TTL_DAYS * 24 * 60 * 60 * 1000;

/** Default per-user vault storage quota: 1 GiB. */
export const DEFAULT_USER_QUOTA_BYTES = 1024 * 1024 * 1024;

/** Default maximum single file size: 20 MiB. */
export const DEFAULT_MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Default mobile large-attachment skip threshold: 5 MiB. */
export const DEFAULT_MOBILE_SKIP_BYTES = 5 * 1024 * 1024;

/** Device pairing code TTL: 5 minutes (300 seconds). */
export const PAIRING_TTL_SECONDS = 300;
export const PAIRING_TTL_MS = PAIRING_TTL_SECONDS * 1000;

/** Default invite link TTL: 7 days. */
export const DEFAULT_INVITE_TTL_DAYS = 7;

/** Default invite link max uses. */
export const DEFAULT_INVITE_MAX_USES = 5;

/** PBKDF2-SHA256 iteration count for master password derivation. */
export const PBKDF2_ITERATIONS = 200_000;

/** Per-user random salt length in bytes. */
export const SALT_BYTES = 16;

/** Symmetric key length in bytes (256-bit). */
export const KEY_BYTES = 32;

/** AES-GCM standard IV length in bytes (96-bit). */
export const AES_GCM_IV_BYTES = 12;

/** Recovery key raw entropy length in bytes (256-bit). */
export const RECOVERY_KEY_BYTES = 32;

/** Binary envelope version prefix for encrypted chunks. */
export const CHUNK_FORMAT_VERSION = 0x01;

/** String envelope version prefix for serialized AES-GCM payloads. */
export const ENVELOPE_VERSION = 'v1';

/** Obsidian custom protocol handler action name: obsidian://edge-sync-pair */
export const DEEP_LINK_ACTION = 'edge-sync-pair';

/** Pairing payload compact string prefix. */
export const PAIRING_PAYLOAD_PREFIX = 'edgesync1:';

/** Domain separation strings for HKDF / AAD / KeyCheck. */
export const KEY_CHECK_PLAINTEXT = 'edge-sync:key-check:v1';
export const KEY_CHECK_AAD = 'edge-sync:key-check-aad:v1';
export const HKDF_INFO_AUTH = 'edge-sync:auth-secret:v1';
export const HKDF_INFO_VAULT = 'edge-sync:vault-key:v1';
export const HKDF_INFO_PATH_HMAC = 'edge-sync:path-hmac:v1';
export const HKDF_INFO_CHUNK_IV = 'edge-sync:chunk-iv:v1';
export const WRAP_VAULT_KEY_AAD = 'edge-sync:wrap-vault-key:v1';
export const META_AAD = 'edge-sync:meta:v1';
export const CHUNK_AAD = 'edge-sync:chunk:v1';
export const HKDF_STATIC_SALT = 'edge-sync:subkey-salt:v1';
