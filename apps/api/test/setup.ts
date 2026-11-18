// Minimal env so modules that read config can load in unit tests (no DB access happens).
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.ENCRYPTION_KEY ??= "test-encryption-key-test-encryption-key-123";
process.env.SESSION_SECRET ??= "test-session-secret-test-session-secret-456";
process.env.APP_URL ??= "https://hotfix.example.com";
