import {
    toCurrentProductionStatisticsResponse,
    toHistoricalStatisticsResponse,
} from './mappers/statistics.mapper.js';
import { StatisticsRepository } from './repository/statistics.repository.js';
import type {
    StatisticsDepartmentQuery,
    StatisticsQuery,
} from './types/requests/statistics.request.types.js';
import type {
    CurrentProductionStatisticsResponse,
    HistoricalStatisticsResponse,
} from './types/responses/statistics.response.types.js';

const statisticsRepository = new StatisticsRepository();

export class StatisticsService {
    async getHistoricalStatistics(
        query: StatisticsQuery,
    ): Promise<HistoricalStatisticsResponse> {
        const [orderItems, shortages] = await Promise.all([
            statisticsRepository.findHistoricalOrderItems(query),
            statisticsRepository.findHistoricalShortages(query),
        ]);

        return toHistoricalStatisticsResponse({ orderItems, shortages });
    }

    async getCurrentProductionStatistics(
        query: StatisticsDepartmentQuery,
    ): Promise<CurrentProductionStatisticsResponse> {
        const [orderItems, shortages] = await Promise.all([
            statisticsRepository.findCurrentOrderItems(query.department),
            statisticsRepository.findCurrentShortages(query.department),
        ]);

        return toCurrentProductionStatisticsResponse({ orderItems, shortages });
    }
}
