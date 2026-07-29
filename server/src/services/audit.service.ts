import { AuditEventType } from '../types/audit';
import { prisma } from '../utils/db';
import { logger } from '../utils/logger';

interface CreateAuditLogParams {
  userId?: string | null;
  eventType: AuditEventType;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  metadata?: Record<string, any>;
}

export class AuditService {
  static async log(params: CreateAuditLogParams): Promise<void> {
    try {
      await prisma.auditLog.create({
        data: {
          userId: params.userId || null,
          eventType: params.eventType,
          ip: params.ip || null,
          userAgent: params.userAgent || null,
          requestId: params.requestId || null,
          metadata: params.metadata ? JSON.stringify(params.metadata) : undefined,
        },
      });

      logger.info(
        {
          userId: params.userId,
          eventType: params.eventType,
          ip: params.ip,
          requestId: params.requestId,
        },
        `Audit Event: ${params.eventType}`
      );
    } catch (error) {
      logger.error({ error: (error as Error).message, eventType: params.eventType }, 'Failed to record audit log');
    }
  }

  static async getUserLogs(userId: string, limit: number = 50) {
    return prisma.auditLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        eventType: true,
        ip: true,
        userAgent: true,
        requestId: true,
        metadata: true,
        createdAt: true,
      },
    });
  }
}
