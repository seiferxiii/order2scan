import { v } from "convex/values";

import { internal } from "../_generated/api";
import { internalMutation, mutation, query } from "../_generated/server";
import { permissions, requireMerchantStaff, requireUserId } from "./access";

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

const batchSize = 50;

const rangeArgs = {
  merchantId: v.id("merchants"),
  storeId: v.optional(v.id("stores")),
  startAt: v.number(),
  endAt: v.number(),
};

type SalesBucket = {
  period: string;
  orderCount: number;
  grossSales: number;
};

type ItemBucket = {
  name: string;
  quantity: number;
  grossSales: number;
};

type HourBucket = {
  hour: number;
  orderCount: number;
  grossSales: number;
};

type ReportAggregates = {
  dailySales: Record<string, SalesBucket>;
  weeklySales: Record<string, SalesBucket>;
  monthlySales: Record<string, SalesBucket>;
  topItems: Record<string, ItemBucket>;
  ordersByHour: HourBucket[];
  orderCount: number;
  totalSales: number;
  kitchenPrepTotalMs: number;
  kitchenPrepCount: number;
  completionTotalMs: number;
  completionCount: number;
  turnoverTotalMs: number;
  turnoverCount: number;
};

export const requestGeneration = mutation({
  args: rangeArgs,
  handler: async (ctx, args) => {
    const requestedByUserId = await requireUserId(ctx);
    const storeIds = await getAccessibleStoreIds(ctx, args);
    const now = Date.now();
    const reportJobId = await ctx.db.insert("reportJobs", {
      merchantId: args.merchantId,
      storeId: args.storeId,
      requestedByUserId,
      status: "queued",
      startAt: args.startAt,
      endAt: args.endAt,
      phase: "orders",
      storeIds,
      storeIndex: 0,
      processedOrders: 0,
      processedSessions: 0,
      aggregates: createEmptyAggregates(),
      createdAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.scan2order.reports.processReportJob, {
      reportJobId,
    });

    return reportJobId;
  },
});

export const getJob = query({
  args: {
    reportJobId: v.id("reportJobs"),
  },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.reportJobId);

    if (!job) {
      return null;
    }

    await requireMerchantStaff(ctx, {
      merchantId: job.merchantId,
      permission: permissions.reportsRead,
      storeId: job.storeId,
    });

    return job;
  },
});

export const getResult = query({
  args: {
    reportJobId: v.id("reportJobs"),
  },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.reportJobId);

    if (!job) {
      return null;
    }

    await requireMerchantStaff(ctx, {
      merchantId: job.merchantId,
      permission: permissions.reportsRead,
      storeId: job.storeId,
    });

    return await ctx.db
      .query("reportResults")
      .withIndex("by_job", (q) => q.eq("reportJobId", job._id))
      .first();
  },
});

export const latestResult = query({
  args: {
    merchantId: v.id("merchants"),
  },
  handler: async (ctx, args) => {
    await requireMerchantStaff(ctx, {
      merchantId: args.merchantId,
      permission: permissions.reportsRead,
    });

    const page = await ctx.db
      .query("reportResults")
      .withIndex("by_merchant_generated_at", (q) => q.eq("merchantId", args.merchantId))
      .order("desc")
      .paginate({ cursor: null, numItems: 1 });

    return page.page[0] ?? null;
  },
});

export const exportRows = query({
  args: {
    reportJobId: v.id("reportJobs"),
    report: v.union(
      v.literal("sales"),
      v.literal("top_items"),
      v.literal("orders_by_hour"),
      v.literal("summary"),
    ),
  },
  handler: async (ctx, args) => {
    const result = await getAuthorizedResult(ctx, args.reportJobId);

    if (!result) {
      return [];
    }

    const report = result.result as ReturnType<typeof finalizeReport>;

    if (args.report === "sales") {
      return report.dailySales.map((row) => ({
        date: row.period,
        orderCount: row.orderCount,
        grossSalesPhp: row.grossSales.amount,
      }));
    }

    if (args.report === "top_items") {
      return report.topSellingItems.map((row) => ({
        itemName: row.name,
        quantity: row.quantity,
        grossSalesPhp: row.grossSales.amount,
      }));
    }

    if (args.report === "orders_by_hour") {
      return report.ordersByHour.map((row) => ({
        hour: row.hour,
        orderCount: row.orderCount,
        grossSalesPhp: row.grossSales.amount,
      }));
    }

    return [
      {
        orderCount: report.summary.orderCount,
        totalSalesPhp: report.summary.totalSales.amount,
        averageTicketSizePhp: report.summary.averageTicketSize.amount,
        averageKitchenPreparationMs: report.summary.averageKitchenPreparationMs,
        averageOrderCompletionMs: report.summary.averageOrderCompletionMs,
        averageTableTurnoverMs: report.summary.averageTableTurnoverMs,
        tableTurnoverCount: report.summary.tableTurnoverCount,
      },
    ];
  },
});

export const processReportJob = internalMutation({
  args: {
    reportJobId: v.id("reportJobs"),
  },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.reportJobId);

    if (!job || job.status === "completed" || job.status === "failed") {
      return;
    }

    try {
      if (job.storeIndex >= job.storeIds.length) {
        await completeReport(ctx, job);
        return;
      }

      if (job.phase === "orders") {
        await processOrderBatch(ctx, job);
        return;
      }

      if (job.phase === "sessions") {
        await processSessionBatch(ctx, job);
        return;
      }

      await completeReport(ctx, job);
    } catch (error) {
      await ctx.db.patch(job._id, {
        status: "failed",
        error: error instanceof Error ? error.message : "Report generation failed.",
        updatedAt: Date.now(),
      });
    }
  },
});

async function processOrderBatch(ctx: MutationCtx, job: Doc<"reportJobs">) {
  const storeId = job.storeIds[job.storeIndex];
  if (storeId === undefined) {
    throw new Error("Report job store cursor is out of range.");
  }

  const page = await ctx.db
    .query("orders")
    .withIndex("by_store_created_at", (q) =>
      q.eq("storeId", storeId).gte("createdAt", job.startAt).lte("createdAt", job.endAt),
    )
    .paginate({ cursor: job.cursor ?? null, numItems: batchSize });
  const aggregates = job.aggregates as ReportAggregates;

  for (const order of page.page) {
    if (!isReportEligibleOrder(order)) {
      continue;
    }

    addOrderToAggregates(aggregates, order);
    await addOrderItemsToAggregates(ctx, aggregates, order._id);
  }

  await ctx.db.patch(job._id, {
    status: "running",
    cursor: page.isDone ? undefined : page.continueCursor,
    phase: page.isDone ? "sessions" : "orders",
    processedOrders: job.processedOrders + page.page.length,
    aggregates,
    updatedAt: Date.now(),
  });

  await scheduleNextBatch(ctx, job._id);
}

async function processSessionBatch(ctx: MutationCtx, job: Doc<"reportJobs">) {
  const storeId = job.storeIds[job.storeIndex];
  if (storeId === undefined) {
    throw new Error("Report job store cursor is out of range.");
  }

  const page = await ctx.db
    .query("tableSessions")
    .withIndex("by_store_closed_at", (q) =>
      q.eq("storeId", storeId).gte("closedAt", job.startAt).lte("closedAt", job.endAt),
    )
    .paginate({ cursor: job.cursor ?? null, numItems: batchSize });
  const aggregates = job.aggregates as ReportAggregates;

  for (const session of page.page) {
    if (session.status !== "closed" || session.closedAt === undefined) {
      continue;
    }

    aggregates.turnoverTotalMs += Math.max(session.closedAt - session.startedAt, 0);
    aggregates.turnoverCount += 1;
  }

  await ctx.db.patch(job._id, {
    status: "running",
    cursor: page.isDone ? undefined : page.continueCursor,
    phase: page.isDone ? "orders" : "sessions",
    storeIndex: page.isDone ? job.storeIndex + 1 : job.storeIndex,
    processedSessions: job.processedSessions + page.page.length,
    aggregates,
    updatedAt: Date.now(),
  });

  await scheduleNextBatch(ctx, job._id);
}

async function completeReport(ctx: MutationCtx, job: Doc<"reportJobs">) {
  const now = Date.now();
  const result = finalizeReport(job.aggregates as ReportAggregates);

  await ctx.db.insert("reportResults", {
    reportJobId: job._id,
    merchantId: job.merchantId,
    storeId: job.storeId,
    startAt: job.startAt,
    endAt: job.endAt,
    generatedAt: now,
    result,
  });
  await ctx.db.patch(job._id, {
    status: "completed",
    phase: "completed",
    cursor: undefined,
    completedAt: now,
    updatedAt: now,
  });
}

async function scheduleNextBatch(ctx: MutationCtx, reportJobId: Id<"reportJobs">) {
  await ctx.scheduler.runAfter(0, internal.scan2order.reports.processReportJob, {
    reportJobId,
  });
}

async function addOrderItemsToAggregates(
  ctx: MutationCtx,
  aggregates: ReportAggregates,
  orderId: Id<"orders">,
) {
  let cursor: string | null = null;

  do {
    const page = await ctx.db
      .query("orderItems")
      .withIndex("by_order", (q) => q.eq("orderId", orderId))
      .paginate({ cursor, numItems: batchSize });

    for (const item of page.page) {
      const key = item.snapshot.menuItemId ?? item.snapshot.name;
      const existing = aggregates.topItems[key] ?? {
        name: item.snapshot.name,
        quantity: 0,
        grossSales: 0,
      };
      existing.quantity += item.snapshot.quantity;
      existing.grossSales += item.snapshot.lineTotal;
      aggregates.topItems[key] = existing;
    }

    cursor = page.isDone ? null : page.continueCursor;
  } while (cursor !== null);
}

async function getAuthorizedResult(ctx: QueryCtx, reportJobId: Id<"reportJobs">) {
  const job = await ctx.db.get(reportJobId);

  if (!job) {
    return null;
  }

  await requireMerchantStaff(ctx, {
    merchantId: job.merchantId,
    permission: permissions.reportsRead,
    storeId: job.storeId,
  });

  return await ctx.db
    .query("reportResults")
    .withIndex("by_job", (q) => q.eq("reportJobId", job._id))
    .first();
}

async function getAccessibleStoreIds(
  ctx: QueryCtx | MutationCtx,
  args: {
    merchantId: Id<"merchants">;
    storeId?: Id<"stores">;
  },
) {
  if (args.storeId) {
    const store = await ctx.db.get(args.storeId);
    if (!store || store.merchantId !== args.merchantId || store.status !== "active") {
      throw new Error("Active store not found for this merchant.");
    }
    await requireMerchantStaff(ctx, {
      merchantId: args.merchantId,
      permission: permissions.reportsRead,
      storeId: store._id,
    });
    return [store._id];
  }

  const staffMember = await requireMerchantStaff(ctx, {
    merchantId: args.merchantId,
    permission: permissions.reportsRead,
  });

  if (staffMember.role !== "owner" && staffMember.role !== "platform_admin") {
    return staffMember.storeIds;
  }

  const storeIds: Id<"stores">[] = [];
  let cursor: string | null = null;

  do {
    const page = await ctx.db
      .query("stores")
      .withIndex("by_merchant_status", (q) =>
        q.eq("merchantId", args.merchantId).eq("status", "active"),
      )
      .paginate({ cursor, numItems: batchSize });
    storeIds.push(...page.page.map((store) => store._id));
    cursor = page.isDone ? null : page.continueCursor;
  } while (cursor !== null);

  return storeIds;
}

function createEmptyAggregates(): ReportAggregates {
  return {
    dailySales: {},
    weeklySales: {},
    monthlySales: {},
    topItems: {},
    ordersByHour: Array.from({ length: 24 }, (_, hour) => ({
      hour,
      orderCount: 0,
      grossSales: 0,
    })),
    orderCount: 0,
    totalSales: 0,
    kitchenPrepTotalMs: 0,
    kitchenPrepCount: 0,
    completionTotalMs: 0,
    completionCount: 0,
    turnoverTotalMs: 0,
    turnoverCount: 0,
  };
}

function addOrderToAggregates(aggregates: ReportAggregates, order: Doc<"orders">) {
  aggregates.orderCount += 1;
  aggregates.totalSales += order.total.amount;
  addSalesBucket(aggregates.dailySales, getPeriodKey(order.createdAt, "day"), order.total.amount);
  addSalesBucket(aggregates.weeklySales, getPeriodKey(order.createdAt, "week"), order.total.amount);
  addSalesBucket(
    aggregates.monthlySales,
    getPeriodKey(order.createdAt, "month"),
    order.total.amount,
  );

  const hour = new Date(order.submittedAt ?? order.createdAt).getHours();
  const hourBucket = aggregates.ordersByHour[hour];
  if (hourBucket === undefined) {
    throw new Error("Report hour bucket is out of range.");
  }
  hourBucket.orderCount += 1;
  hourBucket.grossSales += order.total.amount;

  if (order.preparingAt !== undefined && order.readyAt !== undefined) {
    aggregates.kitchenPrepTotalMs += Math.max(order.readyAt - order.preparingAt, 0);
    aggregates.kitchenPrepCount += 1;
  }

  const completedAt = order.closedAt ?? order.servedAt ?? order.readyAt;
  if (order.submittedAt !== undefined && completedAt !== undefined) {
    aggregates.completionTotalMs += Math.max(completedAt - order.submittedAt, 0);
    aggregates.completionCount += 1;
  }
}

function addSalesBucket(buckets: Record<string, SalesBucket>, period: string, amount: number) {
  const existing = buckets[period] ?? {
    period,
    orderCount: 0,
    grossSales: 0,
  };
  existing.orderCount += 1;
  existing.grossSales += amount;
  buckets[period] = existing;
}

function finalizeReport(aggregates: ReportAggregates) {
  return {
    dailySales: finalizeSalesBuckets(aggregates.dailySales),
    weeklySales: finalizeSalesBuckets(aggregates.weeklySales),
    monthlySales: finalizeSalesBuckets(aggregates.monthlySales),
    topSellingItems: Object.values(aggregates.topItems)
      .sort((left, right) => right.quantity - left.quantity || right.grossSales - left.grossSales)
      .slice(0, 100)
      .map((item) => ({
        ...item,
        grossSales: asPhp(item.grossSales),
      })),
    ordersByHour: aggregates.ordersByHour.map((bucket) => ({
      hour: bucket.hour,
      orderCount: bucket.orderCount,
      grossSales: asPhp(bucket.grossSales),
    })),
    summary: {
      orderCount: aggregates.orderCount,
      totalSales: asPhp(aggregates.totalSales),
      averageTicketSize: asPhp(
        aggregates.orderCount > 0 ? aggregates.totalSales / aggregates.orderCount : 0,
      ),
      averageKitchenPreparationMs:
        aggregates.kitchenPrepCount > 0
          ? aggregates.kitchenPrepTotalMs / aggregates.kitchenPrepCount
          : 0,
      averageOrderCompletionMs:
        aggregates.completionCount > 0
          ? aggregates.completionTotalMs / aggregates.completionCount
          : 0,
      averageTableTurnoverMs:
        aggregates.turnoverCount > 0 ? aggregates.turnoverTotalMs / aggregates.turnoverCount : 0,
      tableTurnoverCount: aggregates.turnoverCount,
    },
  };
}

function finalizeSalesBuckets(buckets: Record<string, SalesBucket>) {
  return Object.values(buckets)
    .sort((left, right) => left.period.localeCompare(right.period))
    .map((bucket) => ({
      period: bucket.period,
      orderCount: bucket.orderCount,
      grossSales: asPhp(bucket.grossSales),
    }));
}

function isReportEligibleOrder(order: Doc<"orders">) {
  return (
    order.status !== "cancelled" &&
    (order.paymentStatus === "paid" || order.status === "paid" || order.status === "closed")
  );
}

function getPeriodKey(timestamp: number, period: "day" | "week" | "month") {
  const date = new Date(timestamp);
  const isoDate = date.toISOString();

  if (period === "day") {
    return isoDate.slice(0, 10);
  }

  if (period === "month") {
    return isoDate.slice(0, 7);
  }

  const firstDayOfYear = Date.UTC(date.getUTCFullYear(), 0, 1);
  const dayOfYear =
    Math.floor(
      (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - firstDayOfYear) /
        86_400_000,
    ) + 1;
  const week = Math.ceil(dayOfYear / 7);
  return `${date.getUTCFullYear()}-W${week.toString().padStart(2, "0")}`;
}

function asPhp(amount: number) {
  return {
    amount,
    currency: "PHP" as const,
  };
}
