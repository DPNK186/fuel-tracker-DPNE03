// Lưu trữ Token bảo mật cho Offline PWA theo IETF OAuth 2.0 Patterns C & D:
// - Access Token chỉ giữ trong RAM (in-memory closure), không ghi xuống localStorage.
// - Refresh Token mã hóa bằng WebCrypto AES-GCM (CryptoKey non-extractable) trong IndexedDB riêng biệt.

const VAULT_DB_NAME = 'FuelTrackerAuthVault';
const VAULT_STORE_NAME = 'vault';
const VAULT_KEY_ID = 'aes_key';
const VAULT_TOKEN_ID = 'refresh_token_enc';

const HAS_REFRESH_VAULT_KEY = 'google_has_refresh_vault';
const LEGACY_ACCESS_TOKEN_KEY = 'google_access_token';
const LEGACY_EXPIRES_AT_KEY = 'google_token_expires_at';
const LEGACY_REFRESH_TOKEN_KEY = 'google_refresh_token';

// Pattern C: Access Token chỉ tồn tại trong bộ nhớ RAM của module
let inMemoryAccessToken = null;
let inMemoryExpiresAt = 0;

function removeLegacyAccessKeys() {
  try {
    localStorage.removeItem(LEGACY_ACCESS_TOKEN_KEY);
    localStorage.removeItem(LEGACY_EXPIRES_AT_KEY);
  } catch {
    // Bỏ qua nếu localStorage không khả dụng
  }
}

function isWebCryptoAvailable() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.crypto?.subtle) &&
    typeof indexedDB !== 'undefined'
  );
}

function openVaultDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB không khả dụng'));
      return;
    }

    const request = indexedDB.open(VAULT_DB_NAME, 1);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(VAULT_STORE_NAME)) {
        db.createObjectStore(VAULT_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Không mở được Auth Vault'));
  });
}

async function idbGet(db, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VAULT_STORE_NAME, 'readonly');
    const store = tx.objectStore(VAULT_STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(db, key, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VAULT_STORE_NAME, 'readwrite');
    const store = tx.objectStore(VAULT_STORE_NAME);
    const req = store.put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || req.error);
  });
}

async function idbDelete(db, keys) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VAULT_STORE_NAME, 'readwrite');
    const store = tx.objectStore(VAULT_STORE_NAME);
    keys.forEach((k) => store.delete(k));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getOrCreateVaultKey(db) {
  const existingKey = await idbGet(db, VAULT_KEY_ID);
  if (existingKey) {
    return existingKey;
  }

  const newKey = await window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // extractable: false — không thể xuất khóa ra JS ngay cả khi có XSS
    ['encrypt', 'decrypt']
  );

  await idbSet(db, VAULT_KEY_ID, newKey);
  return newKey;
}

export const secureTokenStore = {
  setAccessToken(token, expiresInSeconds) {
    const ttlSeconds = parseInt(expiresInSeconds, 10) || 3600;
    inMemoryAccessToken = token || null;
    inMemoryExpiresAt = token ? Date.now() + ttlSeconds * 1000 : 0;
    removeLegacyAccessKeys();
  },

  getAccessToken() {
    if (inMemoryAccessToken && inMemoryExpiresAt) {
      if (Date.now() + 60000 < inMemoryExpiresAt) {
        return inMemoryAccessToken;
      }
    }
    return null;
  },

  clearAccessToken() {
    inMemoryAccessToken = null;
    inMemoryExpiresAt = 0;
    removeLegacyAccessKeys();
  },

  hasRefreshTokenSync() {
    try {
      return (
        localStorage.getItem(HAS_REFRESH_VAULT_KEY) === 'true' ||
        Boolean(localStorage.getItem(LEGACY_REFRESH_TOKEN_KEY))
      );
    } catch {
      return false;
    }
  },

  async saveRefreshToken(refreshToken) {
    if (!refreshToken) return false;
    if (!isWebCryptoAvailable()) {
      console.warn('WebCrypto/IndexedDB không khả dụng, không thể lưu Refresh Token bảo mật.');
      return false;
    }

    let db = null;
    try {
      db = await openVaultDB();
      const key = await getOrCreateVaultKey(db);
      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(refreshToken);

      const encryptedBuffer = await window.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        encoded
      );

      await idbSet(db, VAULT_TOKEN_ID, {
        iv: Array.from(iv),
        ciphertext: Array.from(new Uint8Array(encryptedBuffer))
      });

      localStorage.setItem(HAS_REFRESH_VAULT_KEY, 'true');
      localStorage.removeItem(LEGACY_REFRESH_TOKEN_KEY);
      return true;
    } catch (err) {
      console.warn('Không thể mã hóa và lưu Refresh Token vào Auth Vault:', err);
      return false;
    } finally {
      if (db) db.close();
    }
  },

  async getRefreshToken() {
    try {
      const legacyToken = localStorage.getItem(LEGACY_REFRESH_TOKEN_KEY);
      if (legacyToken) {
        await this.saveRefreshToken(legacyToken);
        return legacyToken;
      }
    } catch {
      // Bỏ qua lỗi đọc localStorage
    }

    if (!isWebCryptoAvailable()) {
      return null;
    }

    let db = null;
    try {
      db = await openVaultDB();
      const [key, payload] = await Promise.all([
        idbGet(db, VAULT_KEY_ID),
        idbGet(db, VAULT_TOKEN_ID)
      ]);

      if (!key || !payload?.iv || !payload?.ciphertext) {
        return null;
      }

      const iv = new Uint8Array(payload.iv);
      const ciphertext = new Uint8Array(payload.ciphertext);
      const decryptedBuffer = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        ciphertext
      );

      return new TextDecoder().decode(decryptedBuffer) || null;
    } catch (err) {
      console.warn('Không thể giải mã Refresh Token từ Auth Vault:', err);
      return null;
    } finally {
      if (db) db.close();
    }
  },

  async clearRefreshToken() {
    try {
      localStorage.removeItem(HAS_REFRESH_VAULT_KEY);
      localStorage.removeItem(LEGACY_REFRESH_TOKEN_KEY);
    } catch {
      // Bỏ qua
    }

    if (typeof indexedDB === 'undefined') return;

    let db = null;
    try {
      db = await openVaultDB();
      await idbDelete(db, [VAULT_TOKEN_ID, VAULT_KEY_ID]);
    } catch (err) {
      console.warn('Không thể dọn Auth Vault:', err);
    } finally {
      if (db) db.close();
    }
  },

  async migrateLegacyTokens() {
    removeLegacyAccessKeys();
    try {
      const legacyRefresh = localStorage.getItem(LEGACY_REFRESH_TOKEN_KEY);
      if (legacyRefresh) {
        await this.saveRefreshToken(legacyRefresh);
      }
    } catch (err) {
      console.warn('Di trú token cũ sang Auth Vault thất bại:', err);
    }
  }
};
