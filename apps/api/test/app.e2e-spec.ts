import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { RedisService } from '../src/common/redis/redis.service';

describe('INFINOX Academy API (E2E Security Flows)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.ENABLE_SWAGGER = 'false';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(RedisService)
      .useValue({
        ping: async () => true,
        incrementWithWindow: async () => ({ count: 1, ttl: 60 }),
        onModuleDestroy: async () => undefined,
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('rejects unknown fields in DTOs (Mass Assignment protection)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .set('X-Client-Platform', 'mobile')
      .send({
        email: `mass-assign-${Date.now()}@example.com`,
        password: 'Str0ng!Passw0rd',
        fullName: 'Mass Assign Tester',
        roleCode: 'SUPER_ADMIN',
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('registers, refreshes with rotation, revokes chain on reuse, and blocks IDOR + RBAC', async () => {
    const emailA = `student-a-${Date.now()}@example.com`;
    const emailB = `student-b-${Date.now()}@example.com`;

    const regA = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .set('X-Client-Platform', 'mobile')
      .send({ email: emailA, password: 'Str0ng!Passw0rd', fullName: 'Student Alpha' });
    expect(regA.status).toBe(201);
    const tokenA = regA.body.accessToken as string;
    const refreshA1 = regA.body.refreshToken as string;
    const userAId = regA.body.user.id as string;

    const regB = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .set('X-Client-Platform', 'mobile')
      .send({ email: emailB, password: 'Str0ng!Passw0rd', fullName: 'Student Beta' });
    expect(regB.status).toBe(201);
    const userBId = regB.body.user.id as string;

    // 1. Anti-IDOR: Student A tries to mutate Student B profile -> 403
    const idorAttempt = await request(app.getHttpServer())
      .patch(`/api/v1/users/${userBId}/profile`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ fullName: 'Hacked Name' });
    expect(idorAttempt.status).toBe(403);
    expect(idorAttempt.body.code).toBe('IDOR_ACCESS_DENIED');

    // 2. RBAC: Student A tries to access admin RBAC endpoint -> 403
    const rbacAttempt = await request(app.getHttpServer())
      .get('/api/v1/admin/rbac/roles')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(rbacAttempt.status).toBe(403);
    expect(rbacAttempt.body.code).toBe('RBAC_FORBIDDEN');

    // 3. Refresh token rotation succeeds once
    const refresh1 = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Client-Platform', 'mobile')
      .send({ refreshToken: refreshA1 });
    expect(refresh1.status).toBe(200);
    const refreshA2 = refresh1.body.refreshToken as string;
    expect(refreshA2).not.toBe(refreshA1);

    // 4. Reusing old refresh token triggers Reuse Detection and revokes ENTIRE family
    const reuseAttempt = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Client-Platform', 'mobile')
      .send({ refreshToken: refreshA1 });
    expect(reuseAttempt.status).toBe(401);
    expect(reuseAttempt.body.code).toBe('AUTH_TOKEN_REUSE_DETECTED');

    // 5. Even the newer token in the compromised family is now revoked
    const revokedCheck = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Client-Platform', 'mobile')
      .send({ refreshToken: refreshA2 });
    expect(revokedCheck.status).toBe(401);

    // Cleanup test records
    await prisma.user.deleteMany({ where: { id: { in: [userAId, userBId] } } });
  });
});
