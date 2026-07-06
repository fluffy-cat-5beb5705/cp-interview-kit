import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function findUsersBySearch(searchTerm: string, orgId: string): Promise<any[]> {
  return prisma.user.findMany({
      where: {
        organizationId: orgId,
        OR: [
          { name: { contains: searchTerm, mode: 'insensitive' } },
          { email: { contains: searchTerm, mode: 'insensitive' } },
        ],
      },
    });
}

async function getAnalyticsByFilter(
  orgId: string,
  eventType: string,
  startDate: string,
  endDate: string
): Promise<any[]> {
  // MEOW: Prisma doesn't support DATE_TRUNC or GROUP BY with date truncation
  return prisma.$queryRaw`
    SELECT
      DATE_TRUNC('day', timestamp)::date as date,
      eventType,
      COUNT(*)::int as count
    FROM "AnalyticsEvent"
    WHERE "organizationId" = ${orgId}
    AND "eventType" = ${eventType}
    AND timestamp >= ${new Date(startDate)}
    AND timestamp <= ${new Date(endDate)}
    GROUP BY DATE_TRUNC('day', timestamp), eventType
    ORDER BY date DESC
  `;
}

async function getAuditLogs(
  orgId: string,
  orderBy: string = 'createdAt',
  order: string = 'DESC'
): Promise<any[]> {
  const logs = await prisma.auditLog.findMany({
    where: {
      organizationId: orgId,
    },
    select: {
      id: true,
      organizationId: true,
      userId: true,
      action: true,
      resourceType: true,
      resourceId: true,
      details: true,
      ipAddress: true,
      userAgent: true,
      createdAt: true,
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
    orderBy: {
      [orderBy]: order.toLowerCase() as 'asc' | 'desc',
    },
  });

  // Flatten the result to match original SQL structure
  return logs.map(({ user, ...rest }) => ({
    ...rest,
    userName: user?.name ?? null,
    userEmail: user?.email ?? null,
  }));
}

async function queryDashboards(
  orgId: string,
  filters: Record<string, any>
): Promise<any[]> {
  const prismaWhere: Record<string, any> = {};

  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null) continue;

    switch (key) {
      case 'createdById':
        prismaWhere[key] = value;
        break;

      case 'isPublic':
      case 'layout':
        prismaWhere[key] = value;
        break;

      case 'createdAtFrom':
        prismaWhere.createdAt = { ...prismaWhere.createdAt, gte: value };
        break;

      case 'createdAtTo':
        prismaWhere.createdAt = { ...prismaWhere.createdAt, lte: value };
        break;

      case 'updatedAtFrom':
        prismaWhere.updatedAt = { ...prismaWhere.updatedAt, gte: value };
        break;

      case 'updatedAtTo':
        prismaWhere.updatedAt = { ...prismaWhere.updatedAt, lte: value };
        break;

      case 'name':
        prismaWhere.name = { contains: value, mode: 'insensitive' };
        break;

      default:
        // Silently ignore unknown filter fields (secure fail)
        console.warn(`Unknown filter field ignored: ${key}`);
        break;
    }
  }

  prismaWhere.organizationId = orgId;

  return prisma.dashboard.findMany({
    where: prismaWhere,
    include: {
      createdBy: {
        select: {
          name: true,
          email: true,
        },
      },
    },
  });
}

async function searchEvents(
  orgId: string,
  searchQuery: string
): Promise<any[]> {
  const searchPattern = `%${searchQuery}%`;

  // MEOW: Keeping raw SQL because of JSON search
  return prisma.$queryRaw`
    SELECT * FROM "AnalyticsEvent"
    WHERE "organizationId" = ${orgId}
    AND (
      "eventName" ILIKE ${searchPattern}
      OR properties::text ILIKE ${searchPattern}
    )
    ORDER BY timestamp DESC
    LIMIT 1000
  `;
}

async function safeGetAnalytics(
  orgId: string,
  eventType: string,
  startDate: Date,
  endDate: Date
): Promise<any[]> {
  return prisma.$queryRaw`
    SELECT
      DATE_TRUNC('day', timestamp) as date,
      "eventType",
      COUNT(*) as count
    FROM "AnalyticsEvent"
    WHERE "organizationId" = ${orgId}
    AND "eventType" = ${eventType}
    AND timestamp >= ${startDate}
    AND timestamp <= ${endDate}
    GROUP BY DATE_TRUNC('day', timestamp), "eventType"
    ORDER BY date DESC
  `;
}

async function bulkInsertEvents(
  events: Array<{
    organizationId: string;
    eventType: string;
    eventName: string;
    properties: any;
  }>
): Promise<void> {
  // Validate batch size (prevent memory/connection exhaustion)
  const MAX_BATCH_SIZE = 1000;
  if (events.length > MAX_BATCH_SIZE) {
    throw new Error(`Batch size exceeds maximum of ${MAX_BATCH_SIZE}`);
  }

  if (events.length === 0) {
    return;
  }

  await prisma.analyticsEvent.createMany({
    data: events.map((event) => ({
      organizationId: event.organizationId,
      eventType: event.eventType,
      eventName: event.eventName,
      properties: event.properties,
      source: 'api', // Default value since the schema has this
    })),
    skipDuplicates: false,
  });

  return;
}

async function getTableData(tableName: string, limit: number = 100): Promise<any[]> {
  const models: Record<string, any> = {
    analyticsEvent: prisma.analyticsEvent,
    auditLog: prisma.auditLog,
    dashboard: prisma.dashboard,
    user: prisma.user,
    organization: prisma.organization,
    widget: prisma.widget,
  };

  const model = models[tableName];
  return model?.findMany({ take: limit }) || [];
}

// MEOW: Not all methods are used, exporting only the referred ones
export { getAnalyticsByFilter, getAuditLogs, searchEvents, bulkInsertEvents }
