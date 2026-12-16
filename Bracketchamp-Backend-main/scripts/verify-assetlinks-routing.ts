import { NestFactory } from '@nestjs/core';
import { Module, ValidationPipe, VersioningType } from '@nestjs/common';
import { WellKnownController } from '../dist/modules/deep-link/well-known.controller';
import { DeepLinkService } from '../dist/modules/deep-link/deep-link.service';
import { PrismaService } from '../dist/database/prisma.service';
import { ConfigService } from '@nestjs/config';

class MockPrismaService {}
class MockConfigService {
  get() { return null; }
}

@Module({
  controllers: [WellKnownController],
  providers: [
    DeepLinkService,
    {
      provide: PrismaService,
      useClass: MockPrismaService,
    },
    {
      provide: ConfigService,
      useClass: MockConfigService,
    },
  ],
})
class TestDeepLinkAppModule {}

async function verifyRouting() {
  console.log('--- Verifying Route Mapping for WellKnownController ---');
  const app = await NestFactory.create(TestDeepLinkAppModule, {
    logger: ['error', 'warn', 'log'],
  });

  app.setGlobalPrefix('api', {
    exclude: ['.well-known/{*path}', 'apple-app-site-association'],
  });

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  const server = await app.listen(0);
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 3000;
  const baseUrl = `http://127.0.0.1:${port}`;

  console.log(`Test server running on ${baseUrl}`);

  const testUrls = [
    { url: `${baseUrl}/.well-known/assetlinks.json`, expectedStatus: 200, name: 'Root Android Digital Asset Links' },
    { url: `${baseUrl}/.well-known/apple-app-site-association`, expectedStatus: 200, name: 'Root Apple App Site Association' },
    { url: `${baseUrl}/apple-app-site-association`, expectedStatus: 200, name: 'Legacy Root Apple Association' },
    { url: `${baseUrl}/v1/.well-known/assetlinks.json`, expectedStatus: 404, name: 'V1 Android Asset Links (Should be 404 now)' },
  ];

  let allPassed = true;
  for (const item of testUrls) {
    const res = await fetch(item.url);
    const passed = res.status === item.expectedStatus;
    const bodyText = !passed ? await res.text() : '';
    console.log(`[${passed ? 'PASS' : 'FAIL'}] ${item.name} (${item.url.replace(baseUrl, '')}) -> Status ${res.status} (expected ${item.expectedStatus}) ${bodyText ? `Error: ${bodyText}` : ''}`);
    if (!passed) allPassed = false;
  }

  // Also verify HTTP response body:
  const assetLinksRes = await fetch(`${baseUrl}/.well-known/assetlinks.json`);
  const assetLinksJson = await assetLinksRes.json();
  console.log('\nPayload Validation:');
  console.log('Payload is Array:', Array.isArray(assetLinksJson) ? '✅ YES' : '❌ NO');
  console.log('Target package:', assetLinksJson[0]?.target?.package_name);
  console.log('Fingerprint present:', assetLinksJson[0]?.target?.sha256_cert_fingerprints?.length > 0 ? '✅ YES' : '❌ NO');

  await app.close();

  if (!allPassed) {
    console.error('\n❌ Route mapping verification failed!');
    process.exit(1);
  }

  console.log('\n✅ ALL DIGITAL ASSET LINKS AND UNIVERSAL LINKS ROUTES CORRECTLY BOUND TO ROOT PATHS!');
  process.exit(0);
}

verifyRouting().catch((err) => {
  console.error('Fatal error during routing verification:', err);
  process.exit(1);
});
