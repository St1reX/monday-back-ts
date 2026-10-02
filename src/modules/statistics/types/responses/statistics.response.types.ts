export type StatisticsCompanyResponse = {
    name: string;
    orderCount: number;
    totalQty: number;
};

export type StatisticsProductResponse = {
    sku: string;
    model: string;
    totalQty: number;
    orderCount: number;
};

export type MonthlyStatisticsResponse = {
    month: string;
    orderCount: number;
    productQty: number;
};

export type WeeklyCompletedProductsResponse = {
    week: string;
    label: string;
    wholesaleQty: number;
    shortagesQty: number;
    totalQty: number;
};

export type ProductionTrendResponse = {
    month: string;
    newOrders: number;
    completedOrders: number;
};

export type HistoricalStatisticsResponse = {
    totalOrders: number;
    totalProducts: number;
    avgCompletionDays: number;
    topCompaniesByOrders: StatisticsCompanyResponse[];
    topCompaniesByQty: StatisticsCompanyResponse[];
    topProducts: StatisticsProductResponse[];
    monthlyData: MonthlyStatisticsResponse[];
    weeklyCompletedProducts: WeeklyCompletedProductsResponse[];
    trendData: ProductionTrendResponse[];
};

export type CurrentProductionStatisticsResponse = {
    activeOrders: number;
    activeShortages: number;
    totalQty: number;
    completedQty: number;
    completedTodayQty: number;
    remainingQty: number;
    nearestDeadline: {
        date: string;
        orderName: string | null;
    } | null;
    workerRanking: Array<{
        userId: number;
        username: string;
        completedQty: number;
        completedItems: number;
        share: number;
    }>;
};

export type DailyPerformanceStatisticsResponse = {
    wholesale: {
        completedItems: number;
        completedQty: number;
        cutItems: number;
        cutQty: number;
        activeWorkers: number;
        workerCompletion: Array<{
            userId: number;
            username: string;
            completedItems: number;
        }>;
    };
    shortages: {
        completedItems: number;
        completedQty: number;
        cutItems: number;
        cutQty: number;
    };
    productionRate: {
        qtyPerMinute: number;
        completedQty: number;
        elapsedMinutes: number;
    } | null;
};
