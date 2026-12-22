import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";

/* ============================================
   GET ENCRYPTION KEY
============================================ */

const getEncryptionKey = (rawKey = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY) => {

  if (!rawKey) {
    throw new Error(
      "GOOGLE_TOKEN_ENCRYPTION_KEY no está definida"
    );
  }

  const key = Buffer.from(
    rawKey,
    "base64"
  );

  if (key.length !== 32) {
    throw new Error(
      "GOOGLE_TOKEN_ENCRYPTION_KEY debe representar exactamente 32 bytes"
    );
  }

  return key;
};

/* ============================================
   ENCRYPT
============================================ */

export const encryptToken = (value, secret) => {
  if (!value) {
    return null;
  }

  const key = getEncryptionKey(secret);

  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(
    ALGORITHM,
    key,
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(
      value,
      "utf8"
    ),
    cipher.final(),
  ]);

  const authTag =
    cipher.getAuthTag();

  return [
    iv.toString("base64"),
    authTag.toString("base64"),
    encrypted.toString("base64"),
  ].join(".");
};

/* ============================================
   DECRYPT
============================================ */

export const decryptToken = (
  encryptedValue, secret
) => {
  if (!encryptedValue) {
    return null;
  }

  const [
    ivBase64,
    authTagBase64,
    encryptedBase64,
  ] = encryptedValue.split(".");

  if (
    !ivBase64 ||
    !authTagBase64 ||
    !encryptedBase64
  ) {
    throw new Error(
      "Formato de token cifrado inválido"
    );
  }

  const key = getEncryptionKey(secret);

  const decipher =
    crypto.createDecipheriv(
      ALGORITHM,
      key,
      Buffer.from(
        ivBase64,
        "base64"
      )
    );

  decipher.setAuthTag(
    Buffer.from(
      authTagBase64,
      "base64"
    )
  );

  const decrypted = Buffer.concat([
    decipher.update(
      Buffer.from(
        encryptedBase64,
        "base64"
      )
    ),
    decipher.final(),
  ]);

  return decrypted.toString(
    "utf8"
  );
};