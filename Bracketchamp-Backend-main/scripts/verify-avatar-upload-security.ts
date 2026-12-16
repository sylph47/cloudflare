import 'reflect-metadata';
import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Module, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { UploadsController } from '../src/modules/uploads/uploads.controller';
import { UploadsService } from '../src/modules/uploads/uploads.service';
import { ProfilesService } from '../src/modules/profiles/profiles.service';
import { AccountLinkingService } from '../src/modules/profiles/account-linking.service';
import { AuthGuard } from '../src/modules/auth/auth.guard';
import { AuthService } from '../src/modules/auth/auth.service';
import { UsersService } from '../src/modules/users/users.service';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';

const USER_A_ID = '11111111-1111-4111-8111-111111111111';
const USER_B_ID = '22222222-2222-4222-8222-222222222222';

// Minimal valid 1x1 PNG binary
const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

// Minimal valid JPEG header + EOI
const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);

// Minimal valid WEBP RIFF header
const VALID_WEBP = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x18, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8 ', 'ascii'),
  Buffer.from([0x04, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
]);

const MOCK_USERS: Record<string, any> = {
  'token-user-a': {
    id: USER_A_ID,
    email: 'a@bractrac.test',
    role: 'PLAYER',
    status: 'ACTIVE',
  },
  'token-user-b': {
    id: USER_B_ID,
    email: 'b@bractrac.test',
    role: 'PLAYER',
    status: 'ACTIVE',
  },
};

const MOCK_AUTH_SERVICE = {
  verifyNativeToken: async (token: string) => {
    const u = MOCK_USERS[token];
    if (!u) throw new Error('Invalid token');
    return { sub: u.id, email: u.email, role: u.role };
  },
  verifyIdToken: async () => {
    throw new Error('No Firebase token');
  },
};

const MOCK_USERS_SERVICE = {
  findById: async (id: string) => {
    return Object.values(MOCK_USERS).find((u) => u.id === id) || null;
  },
  findByFirebaseUid: async () => null,
};

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  controllers: [UploadsController],
  providers: [
    UploadsService,
    AuthGuard,
    {
      provide: AuthService,
      useValue: MOCK_AUTH_SERVICE,
    },
    {
      provide: UsersService,
      useValue: MOCK_USERS_SERVICE,
    },
  ],
})
class TestUploadsAppModule {}

async function main() {
  const tempUploadRoot = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), 'bractrac-avatar-test-'),
  );
  const originalEnv = { ...process.env };

  try {
    process.env.NODE_ENV = 'test';
    process.env.UPLOADS_DIR = tempUploadRoot;
    process.env.UPLOAD_STORAGE_DRIVER = 'local';

    const app = await NestFactory.create(TestUploadsAppModule, { logger: false });
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.listen(0, '127.0.0.1');

    const address = app.getHttpServer().address() as { port: number };
    const baseUrl = `http://127.0.0.1:${address.port}`;
    process.env.BACKEND_PUBLIC_URL = baseUrl;

    try {
      // 1. Unauthenticated upload rejected with 401
      {
        const form = new FormData();
        form.append('file', new Blob([VALID_PNG], { type: 'image/png' }), 'avatar.png');
        const res = await fetch(`${baseUrl}/api/v1/uploads/avatar`, {
          method: 'POST',
          body: form,
        });
        assert.equal(res.status, 401, 'Unauthenticated avatar upload must return 401');
      }

      // 2. Reject SVG / XSS script payload even if disguised as PNG filename or image/png MIME
      {
        const svgBytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
        const form = new FormData();
        form.append('file', new Blob([svgBytes], { type: 'image/svg+xml' }), 'evil.svg');
        const res = await fetch(`${baseUrl}/api/v1/uploads/avatar`, {
          method: 'POST',
          headers: { Authorization: 'Bearer token-user-a' },
          body: form,
        });
        if (res.status !== 400) {
          console.error('SVG rejection unexpected response:', res.status, await res.text());
        }
        assert.equal(res.status, 400, 'SVG payload must be rejected with 400');
      }

      {
        // Spoofed MIME: declares image/png, content is HTML/script
        const htmlBytes = Buffer.from('<html><script>alert(1)</script></html>');
        const form = new FormData();
        form.append('file', new Blob([htmlBytes], { type: 'image/png' }), 'fake.png');
        const res = await fetch(`${baseUrl}/api/v1/uploads/avatar`, {
          method: 'POST',
          headers: { Authorization: 'Bearer token-user-a' },
          body: form,
        });
        assert.equal(res.status, 400, 'Spoofed PNG with HTML bytes must be rejected with 400');
      }

      {
        // Mismatched declared MIME: valid PNG bytes claiming image/jpeg
        const form = new FormData();
        form.append('file', new Blob([VALID_PNG], { type: 'image/jpeg' }), 'mismatch.jpg');
        const res = await fetch(`${baseUrl}/api/v1/uploads/avatar`, {
          method: 'POST',
          headers: { Authorization: 'Bearer token-user-a' },
          body: form,
        });
        assert.equal(res.status, 400, 'Mismatched MIME vs magic bytes must be rejected');
      }

      // 3. Enforce 5 MB max file limit (Multer rejects oversized upload cleanly with 413)
      {
        const oversized = Buffer.alloc(5 * 1024 * 1024 + 64, 0x00);
        VALID_PNG.copy(oversized, 0);
        const form = new FormData();
        form.append('file', new Blob([oversized], { type: 'image/png' }), 'big.png');
        const res = await fetch(`${baseUrl}/api/v1/uploads/avatar`, {
          method: 'POST',
          headers: { Authorization: 'Bearer token-user-a' },
          body: form,
        });
        assert.equal(res.status, 413, 'Files > 5 MB must return 413 Payload Too Large');
      }

      // 4. Valid PNG upload ignores malicious path/userId fields, scopes strictly to authenticated USER_A_ID
      let uploadedPngUrl = '';
      {
        const form = new FormData();
        form.append('file', new Blob([VALID_PNG], { type: 'image/png' }), '../../etc/passwd.png');
        form.append('path', `avatars/${USER_B_ID}/hijacked.png`);
        form.append('userId', USER_B_ID);

        const res = await fetch(`${baseUrl}/api/v1/uploads/avatar`, {
          method: 'POST',
          headers: { Authorization: 'Bearer token-user-a' },
          body: form,
        });
        assert.equal(res.status, 201, 'Valid authenticated PNG upload must return 201');
        const data: any = await res.json();

        assert.ok(data.url.startsWith(`${baseUrl}/api/v1/uploads/avatars/${USER_A_ID}/`), 'URL must bind strictly to authenticated userId');
        assert.equal(data.url.includes(USER_B_ID), false, 'Other user ID in body must be ignored');
        assert.equal(data.url.includes(tempUploadRoot), false, 'Internal filesystem dir must NEVER leak in response');
        assert.equal(data.mimeType, 'image/png');
        assert.equal(data.size, VALID_PNG.length);
        uploadedPngUrl = data.url;

        // Verify uploaded image can be fetched cleanly and has security headers
        const getRes = await fetch(uploadedPngUrl);
        assert.equal(getRes.status, 200);
        assert.equal(getRes.headers.get('content-type'), 'image/png');
        assert.equal(getRes.headers.get('x-content-type-options'), 'nosniff');
        assert.equal(getRes.headers.get('cross-origin-resource-policy'), 'cross-origin');
        const downloaded = Buffer.from(await getRes.arrayBuffer());
        assert.deepEqual(downloaded, VALID_PNG);
      }

      // 5. Valid JPEG & WEBP uploads succeed
      for (const [buf, mime, name] of [
        [VALID_JPEG, 'image/jpeg', 'pic.jpg'],
        [VALID_WEBP, 'image/webp', 'pic.webp'],
      ] as const) {
        const form = new FormData();
        form.append('file', new Blob([buf], { type: mime }), name);
        const res = await fetch(`${baseUrl}/api/v1/uploads/avatar`, {
          method: 'POST',
          headers: { Authorization: 'Bearer token-user-b' },
          body: form,
        });
        assert.equal(res.status, 201, `Valid ${mime} upload must return 201`);
        const json: any = await res.json();
        assert.ok(json.url.includes(`/avatars/${USER_B_ID}/`));
      }

      // 6. Path traversal on GET endpoint blocked with 404
      {
        const res = await fetch(`${baseUrl}/api/v1/uploads/avatars/${USER_A_ID}/..%2f..%2fpackage.json`);
        assert.equal(res.status, 404, 'Path traversal attempt on GET must return 404');
      }

      // 7. ProfilesService rejects base64 data: URL, syncs User.photoUrl, and persists across logout/login
      {
        const userStore: Record<string, any> = {
          [USER_A_ID]: {
            id: USER_A_ID,
            email: 'a@bractrac.test',
            displayName: 'PlayerA',
            photoUrl: null,
          },
        };
        const profileStore: Record<string, any> = {
          [USER_A_ID]: {
            id: 'pp-uuid-a',
            userId: USER_A_ID,
            displayName: 'PlayerA',
            avatar: null,
            country: null,
            state: null,
            city: null,
            bio: null,
            favoriteGames: [],
            preferredPlatforms: [],
            visibility: 'PUBLIC',
          },
        };
        const mockPrisma: any = {
          playerProfile: {
            findUnique: async ({ where }: any) => profileStore[where.userId] || null,
            update: async ({ where, data }: any) => {
              profileStore[where.userId] = { ...profileStore[where.userId], ...data };
              return profileStore[where.userId];
            },
          },
          user: {
            findUnique: async ({ where }: any) => userStore[where.id] || null,
            update: async ({ where, data }: any) => {
              userStore[where.id] = { ...userStore[where.id], ...data };
              return userStore[where.id];
            },
          },
        };
        const profilesService = new ProfilesService(mockPrisma);

        await assert.rejects(
          () =>
            profilesService.updatePlayerProfile(USER_A_ID, {
              avatar: 'data:image/png;base64,iVBORw0KGgo=',
            }),
          /Base64 data URIs are not permitted/,
        );

        const updated = await profilesService.updatePlayerProfile(USER_A_ID, {
          avatar: uploadedPngUrl,
        });
        assert.equal(updated.avatar, uploadedPngUrl);

        // Reload in a fresh query (simulating logout/login + /auth/me + /profile/player/me)
        const reloadedProfile = await mockPrisma.playerProfile.findUnique({
          where: { userId: USER_A_ID },
        });
        const reloadedUser = await mockPrisma.user.findUnique({
          where: { id: USER_A_ID },
        });
        assert.equal(reloadedProfile.avatar, uploadedPngUrl);
        assert.equal(reloadedUser.photoUrl, uploadedPngUrl, 'User.photoUrl must stay synced for logout/login');

        // Empty string clears both PlayerProfile.avatar and User.photoUrl to null
        const cleared = await profilesService.updatePlayerProfile(USER_A_ID, { avatar: '' });
        const clearedUser = await mockPrisma.user.findUnique({ where: { id: USER_A_ID } });
        assert.equal(cleared.avatar, null);
        assert.equal(clearedUser.photoUrl, null);
      }

      // 8. Production ephemeral guard & Firebase Storage driver resolution
      {
        process.env.NODE_ENV = 'production';
        delete process.env.UPLOADS_DIR;
        delete process.env.UPLOAD_STORAGE_DRIVER;
        delete process.env.FIREBASE_STORAGE_BUCKET;
        const prodService = new UploadsService();
        assert.throws(
          () => prodService.resolveStorageConfig(),
          /Avatar upload storage is not configured/,
        );

        // When Firebase Storage bucket + driver='firebase' + initialized app are present, resolves firebase cleanly
        const { getApps, initializeApp, deleteApp } = await import('firebase-admin/app');
        const createdTempApp =
          getApps().length === 0
            ? initializeApp({ projectId: 'bractrac-staging-test' })
            : null;
        try {
          process.env.UPLOAD_STORAGE_DRIVER = 'firebase';
          process.env.FIREBASE_STORAGE_BUCKET = 'bractrac-staging-test.firebasestorage.app';
          const resolved = prodService.resolveStorageConfig();
          assert.equal(resolved.driver, 'firebase');
          assert.equal(resolved.firebaseBucket, 'bractrac-staging-test.firebasestorage.app');
        } finally {
          if (createdTempApp) {
            await deleteApp(createdTempApp).catch(() => {});
          }
        }
      }

      // 9. AccountLinkingService respects CORS_ALLOWED_ORIGINS & requires production public URL for Steam
      {
        process.env.NODE_ENV = 'production';
        process.env.FRONTEND_URL = 'https://bractrac.pages.dev';
        process.env.CORS_ALLOWED_ORIGINS = 'https://preview.bractrac.pages.dev';
        delete process.env.BACKEND_PUBLIC_URL;
        delete process.env.APP_URL;
        delete process.env.STEAM_OPENID_RETURN_TO;

        const linkingService = new AccountLinkingService({} as any);
        assert.equal(
          linkingService.isProviderConfigured('STEAM'),
          false,
          'Steam must report unconfigured in production when BACKEND_PUBLIC_URL/APP_URL are unset',
        );
        const safeOrigin = (linkingService as any).resolveSafeWebOrigin(
          'https://preview.bractrac.pages.dev',
        );
        assert.equal(safeOrigin, 'https://preview.bractrac.pages.dev');

        await assert.rejects(
          async () =>
            (linkingService as any).resolveSafeWebOrigin('https://evil.example.com'),
          /not allowlisted/,
        );
      }

      // 10. Backend restart survival check: close app instance #1, start fresh instance #2 on same UPLOADS_DIR
      await app.close();
      {
        process.env.NODE_ENV = 'production';
        process.env.UPLOAD_STORAGE_DRIVER = 'local';
        process.env.UPLOADS_DIR = tempUploadRoot;
        process.env.BACKEND_PUBLIC_URL = baseUrl;

        const restartedApp = await NestFactory.create(TestUploadsAppModule, { logger: false });
        restartedApp.setGlobalPrefix('api');
        restartedApp.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
        restartedApp.useGlobalFilters(new HttpExceptionFilter());
        await restartedApp.listen(0, '127.0.0.1');
        try {
          const restartedAddr = restartedApp.getHttpServer().address() as { port: number };
          const restartedBase = `http://127.0.0.1:${restartedAddr.port}`;
          const pathSuffix = new URL(uploadedPngUrl).pathname;
          const afterRestartRes = await fetch(`${restartedBase}${pathSuffix}`);
          assert.equal(afterRestartRes.status, 200, 'Avatar must remain accessible after backend restart');
          const afterRestartBytes = Buffer.from(await afterRestartRes.arrayBuffer());
          assert.deepEqual(afterRestartBytes, VALID_PNG);
        } finally {
          await restartedApp.close();
        }
      }
    } catch (err) {
      await app.close().catch(() => {});
      throw err;
    }
  } finally {
    process.env = originalEnv;
    await fs.promises.rm(tempUploadRoot, { recursive: true, force: true });
  }

  console.log('PASS: Backend avatar upload, security, persistence, and OAuth origin allowlist tests passed.');
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
